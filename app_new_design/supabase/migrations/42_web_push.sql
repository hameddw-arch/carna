-- 42_web_push.sql — P2-08 completion: Web Push (notifications reach a closed browser/phone)
--
-- A signed-in user who allows notifications saves their browser's push subscription
-- (save_push_subscription). Every new row in public.notifications for a user with an
-- active subscription goes into push_queue. The carna-api Worker claims the queue every
-- minute (push_claim_batch), signs with the VAPID key, encrypts the payload and sends it
-- to each browser's push service, then reports dead subscriptions (push_report).
--
-- The Worker has no service_role key: the two dispatch functions take a key whose
-- SHA-256 is below. The key itself is only a Worker secret (PUSH_DISPATCH_KEY). The hash
-- of a random 256-bit key reveals nothing, so it can live in this public repo.
-- To rotate: new key in the Worker, then
--   update private_push_dispatch set key_sha256 = '<sha256 hex of the new key>';
--
-- Rollback (keeps the data):
--   drop trigger if exists trg_notifications_push on public.notifications;
--   drop function if exists public.enqueue_push();
--   drop function if exists public.push_claim_batch(text);
--   drop function if exists public.push_report(text, uuid[], uuid[]);
--   drop function if exists public.save_push_subscription(text, text, text);
--   drop function if exists public.remove_push_subscription(text);

begin;

-- 1. Tables -------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique
    check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,30}$'),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  -- Set when the push service answers 404/410 or the user turns push off.
  disabled_at timestamptz
);
create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id) where disabled_at is null;

create table if not exists public.push_queue (
  notification_id uuid primary key references public.notifications(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists push_queue_pending_idx
  on public.push_queue (created_at) where claimed_at is null;

-- Not in the API: only SECURITY DEFINER functions read it.
create table if not exists public.private_push_dispatch (
  id boolean primary key default true check (id),
  key_sha256 text not null check (key_sha256 ~ '^[0-9a-f]{64}$')
);
insert into public.private_push_dispatch (id, key_sha256)
values (true, '90592248736d4d1d2831d5ac53c6b922ec28ef863274a68f6ffef1998314166d')
on conflict (id) do nothing;

alter table public.push_subscriptions enable row level security;
alter table public.push_queue enable row level security;
alter table public.private_push_dispatch enable row level security;

-- Explicit grants (production has no default privileges, see migration 41).
revoke all on public.push_subscriptions from public, anon, authenticated;
revoke all on public.push_queue from public, anon, authenticated;
revoke all on public.private_push_dispatch from public, anon, authenticated;
grant select on public.push_subscriptions to authenticated;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

-- 2. Subscribe / unsubscribe (the signed-in user's own browser) ----------------------
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.push_subscriptions
       where user_id = v_uid and disabled_at is null and endpoint <> p_endpoint) >= 10 then
    raise exception 'too many devices';
  end if;
  -- The same browser may now belong to another account: it moves to this one.
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = v_uid, p256dh = excluded.p256dh, auth = excluded.auth,
        disabled_at = null, created_at = now();
end $$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.push_subscriptions set disabled_at = now()
   where endpoint = p_endpoint and user_id = auth.uid() and disabled_at is null;
end $$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- 3. Queue every notification of a subscribed user ---------------------------------
create or replace function public.enqueue_push()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.push_subscriptions
              where user_id = new.user_id and disabled_at is null) then
    insert into public.push_queue (notification_id, user_id) values (new.id, new.user_id)
    on conflict do nothing;
  end if;
  return new;
exception when others then
  -- Never block a notification because of push.
  raise warning 'enqueue_push failed for notification %: %', new.id, sqlerrm;
  return new;
end $$;
revoke all on function public.enqueue_push() from public, anon, authenticated;

drop trigger if exists trg_notifications_push on public.notifications;
create trigger trg_notifications_push
  after insert on public.notifications
  for each row execute function public.enqueue_push();

-- 4. Dispatch (the Worker, with PUSH_DISPATCH_KEY) -----------------------------------
create or replace function public.push_dispatch_key_ok(p_key text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_key, '') <> ''
     and exists (select 1 from public.private_push_dispatch
                  where key_sha256 = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
$$;
revoke all on function public.push_dispatch_key_ok(text) from public, anon, authenticated;

-- Claims up to 100 queued notifications (newer than a day) and returns one item per
-- active subscription: where to send, the browser's keys, and what to show.
create or replace function public.push_claim_batch(p_key text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_items jsonb;
begin
  if not public.push_dispatch_key_ok(p_key) then raise exception 'forbidden'; end if;

  with claimed as (
    update public.push_queue q set claimed_at = now()
     where q.notification_id in (
       select notification_id from public.push_queue
        where claimed_at is null and created_at > now() - interval '1 day'
        order by created_at
        limit 100
        for update skip locked)
    returning q.notification_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'subscriptionId', s.id,
           'endpoint', s.endpoint,
           'p256dh', s.p256dh,
           'auth', s.auth,
           'notificationId', n.id,
           'type', n.type,
           'body', left(coalesce(n.payload->>'text', 'لديك إشعار جديد من كارنا'), 300),
           'url', case n.type
             when 'message' then case when n.payload ? 'chatId'
               then '/messages?chat=' || (n.payload->>'chatId') else '/messages' end
             when 'listing_approved' then case when n.payload ? 'listingId'
               then '/listing/' || (n.payload->>'listingId') else '/dashboard' end
             when 'package_activated' then case when n.payload ? 'listingId'
               then '/listing/' || (n.payload->>'listingId') else '/dashboard' end
             when 'saved_search' then case when n.payload ? 'listingId'
               then '/listing/' || (n.payload->>'listingId') else '/favorites#saved-searches' end
             when 'workshop_approved' then case when n.payload ? 'serviceId'
               then '/services/' || (n.payload->>'serviceId') else '/services' end
             else '/dashboard' end
         )), '[]'::jsonb)
    into v_items
    from claimed c
    join public.notifications n on n.id = c.notification_id
    join public.push_subscriptions s on s.user_id = n.user_id and s.disabled_at is null;

  return v_items;
end $$;

-- sent: subscriptions that accepted a push; gone: ones the push service no longer knows.
create or replace function public.push_report(p_key text, p_sent uuid[], p_gone uuid[])
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.push_dispatch_key_ok(p_key) then raise exception 'forbidden'; end if;
  update public.push_subscriptions set last_sent_at = now()
   where id = any(coalesce(p_sent, '{}'));
  update public.push_subscriptions set disabled_at = now()
   where id = any(coalesce(p_gone, '{}')) and disabled_at is null;
end $$;

-- The Worker calls these with the publishable (anon) key; the dispatch key is the gate.
revoke all on function public.push_claim_batch(text) from public;
revoke all on function public.push_report(text, uuid[], uuid[]) from public;
grant execute on function public.push_claim_batch(text) to anon, authenticated;
grant execute on function public.push_report(text, uuid[], uuid[]) to anon, authenticated;

commit;
