-- 36_saved_searches.sql — P2-08: «أعلمني بالسيارات الجديدة»
--
-- A signed-in user saves the /browse filters. When a listing becomes active (approved,
-- or re-approved after an edit) every matching saved search of another user gets an
-- in-app notification; PushNotifier turns that row into a browser notification while
-- a CARNA tab is open. At most 3 such notifications per user per Damascus day, and a
-- listing is announced to a saved search only once (saved_search_hits).
--
-- Rollback (keeps the data):
--   drop trigger if exists trg_listings_saved_search on public.listings;
--   drop function if exists public.notify_saved_searches();
--   drop function if exists public.saved_search_matches(jsonb, public.listings);
--   drop function if exists public.save_search(jsonb, text);
--   drop function if exists public.set_saved_search_active(uuid, boolean);

begin;

-- 1. Tables -------------------------------------------------------------------------
create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  label text not null check (char_length(label) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_notified_at timestamptz
);
create index if not exists saved_searches_active_idx on public.saved_searches (active) where active;
create index if not exists saved_searches_user_idx on public.saved_searches (user_id, created_at desc);

create table if not exists public.saved_search_hits (
  saved_search_id uuid not null references public.saved_searches(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  notified boolean not null,
  created_at timestamptz not null default now(),
  primary key (saved_search_id, listing_id)
);

alter table public.saved_searches enable row level security;
alter table public.saved_search_hits enable row level security;
revoke all on public.saved_searches from anon, authenticated;
revoke all on public.saved_search_hits from anon, authenticated;
grant select on public.saved_searches to authenticated;

drop policy if exists saved_searches_own_select on public.saved_searches;
create policy saved_searches_own_select on public.saved_searches
  for select to authenticated using (user_id = auth.uid());

-- 2. Save / switch off ---------------------------------------------------------------
-- Only known filter keys with values of the right shape are kept, so the matcher never
-- sees anything it does not understand.
create or replace function public.save_search(p_filters jsonb, p_label text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean jsonb := '{}'::jsonb;
  v_key text;
  v_val jsonb;
  v_label text := btrim(coalesce(p_label, ''));
  v_id uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if p_filters is null or jsonb_typeof(p_filters) <> 'object' then
    raise exception 'INVALID_FILTERS' using errcode = '22023';
  end if;

  for v_key, v_val in select key, value from jsonb_each(p_filters) loop
    if v_key in ('q','city','make','model','fuel','transmission','bodyType','condition','customsStatus','sellerType','tag')
       and jsonb_typeof(v_val) = 'string' and char_length(btrim(v_val #>> '{}')) between 1 and 60 then
      v_clean := v_clean || jsonb_build_object(v_key, btrim(v_val #>> '{}'));
    elsif v_key in ('yearFrom','yearTo','priceFrom','priceTo','kmMax')
       and jsonb_typeof(v_val) = 'number' and (v_val #>> '{}')::numeric > 0
       and (v_val #>> '{}')::numeric < 1e15 then
      v_clean := v_clean || jsonb_build_object(v_key, floor((v_val #>> '{}')::numeric)::bigint);
    end if;
  end loop;

  if v_clean = '{}'::jsonb then raise exception 'EMPTY_FILTERS' using errcode = '22023'; end if;
  if char_length(v_label) not between 1 and 120 then v_label := left(coalesce(nullif(v_label, ''), 'بحث محفوظ'), 120); end if;

  -- The same filters saved again switch the existing alert back on instead of duplicating it.
  select id into v_id from public.saved_searches where user_id = v_uid and filters = v_clean limit 1;
  if v_id is not null then
    update public.saved_searches set active = true, label = v_label where id = v_id;
    return v_id;
  end if;

  if (select count(*) from public.saved_searches where user_id = v_uid and active) >= 10 then
    raise exception 'TOO_MANY' using errcode = 'P0001';
  end if;

  insert into public.saved_searches (user_id, filters, label) values (v_uid, v_clean, v_label)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.set_saved_search_active(p_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if p_active and (select count(*) from public.saved_searches where user_id = auth.uid() and active and id <> p_id) >= 10 then
    raise exception 'TOO_MANY' using errcode = 'P0001';
  end if;
  update public.saved_searches set active = coalesce(p_active, false)
   where id = p_id and user_id = auth.uid();
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.save_search(jsonb, text) from public, anon;
revoke all on function public.set_saved_search_active(uuid, boolean) from public, anon;
grant execute on function public.save_search(jsonb, text) to authenticated;
grant execute on function public.set_saved_search_active(uuid, boolean) to authenticated;

-- 3. Matching (mirrors buildListingsQuery in src/lib/queries/listings.ts) -----------
create or replace function public.saved_search_matches(f jsonb, l public.listings)
returns boolean
language sql stable set search_path = public
as $$
  select
    (f->>'q' is null or (
       l.title ilike '%' || (f->>'q') || '%' or l.make ilike '%' || (f->>'q') || '%'
       or l.model ilike '%' || (f->>'q') || '%' or l.city ilike '%' || (f->>'q') || '%'))
    and (f->>'city' is null or l.city = f->>'city')
    and (f->>'make' is null or l.make = f->>'make')
    and (f->>'model' is null or l.model = f->>'model')
    and (f->>'yearFrom' is null or l.year >= (f->>'yearFrom')::int)
    and (f->>'yearTo' is null or l.year <= (f->>'yearTo')::int)
    and (f->>'priceFrom' is null or l.price >= (f->>'priceFrom')::bigint)
    and (f->>'priceTo' is null or l.price <= (f->>'priceTo')::bigint)
    and (f->>'kmMax' is null or l.km <= (f->>'kmMax')::bigint)
    and (f->>'fuel' is null or l.fuel = f->>'fuel')
    and (f->>'transmission' is null or l.transmission = f->>'transmission')
    and (f->>'bodyType' is null or l.body_type = f->>'bodyType')
    and (f->>'condition' is null or l.condition = f->>'condition')
    and (f->>'customsStatus' is null or l.customs_status = f->>'customsStatus')
    and (f->>'sellerType' is null or l.seller_type = f->>'sellerType')
    and (f->>'tag' is null or exists (
       select 1 from public.listing_tags t where t.listing_id = l.id and t.tag = f->>'tag'))
$$;
revoke all on function public.saved_search_matches(jsonb, public.listings) from public, anon, authenticated;

-- 4. Trigger: a listing becomes active ------------------------------------------------
create or replace function public.notify_saved_searches()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  s record;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Damascus') at time zone 'Asia/Damascus';
  v_sent int;
  v_notify boolean;
  v_title text;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  v_title := coalesce(nullif(btrim(concat_ws(' ', new.make, new.model, new.year::text)), ''), new.title, 'سيارة');

  begin
    for s in
      select ss.id, ss.user_id, ss.label
        from public.saved_searches ss
        join public.users u on u.id = ss.user_id
       where ss.active
         and ss.user_id is distinct from new.user_id
         and coalesce(u.is_banned, false) = false
         and not exists (select 1 from public.saved_search_hits h
                          where h.saved_search_id = ss.id and h.listing_id = new.id)
         and public.saved_search_matches(ss.filters, new)
       order by ss.created_at
    loop
      -- One notification per user per listing, even if several of their searches match.
      if exists (select 1 from public.saved_search_hits h join public.saved_searches o on o.id = h.saved_search_id
                  where o.user_id = s.user_id and h.listing_id = new.id and h.notified) then
        v_notify := false;
      else
        select count(*) into v_sent from public.notifications
         where user_id = s.user_id and type = 'saved_search' and created_at >= v_day_start;
        v_notify := v_sent < 3;
      end if;

      insert into public.saved_search_hits (saved_search_id, listing_id, notified)
      values (s.id, new.id, v_notify) on conflict do nothing;

      if v_notify then
        insert into public.notifications (user_id, type, payload)
        values (s.user_id, 'saved_search', jsonb_build_object(
          'text', format('سيارة جديدة تطابق بحثك «%s»: %s', s.label, v_title),
          'listingId', new.id, 'savedSearchId', s.id));
        update public.saved_searches set last_notified_at = now() where id = s.id;
      end if;
    end loop;
  exception when others then
    -- Never block approving a listing because of an alert.
    raise warning 'notify_saved_searches failed for listing %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.notify_saved_searches() from public, anon, authenticated;

drop trigger if exists trg_listings_saved_search on public.listings;
create trigger trg_listings_saved_search
  after insert or update of status on public.listings
  for each row execute function public.notify_saved_searches();

commit;
