-- =============================================================================
-- 23 — Workshop integrity
--   1. One workshop per account (unique services.user_id).
--   2. Reviews: the workshop owner may only write the reply; nobody reviews
--      their own workshop; reviews only for active workshops.
--   3. Photo count limited by the workshop's plan (plans.limits.max_images).
--   4. purchase_plan charges only for an approved (active) workshop.
-- Applied by the owner to production. Rollback at the end.
-- =============================================================================

-- 1. One workshop per account --------------------------------------------------
create unique index if not exists services_user_id_key
  on public.services (user_id) where user_id is not null;

-- 2. Reviews guard --------------------------------------------------------------
create or replace function public.reviews_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from public.services s where s.id = new.service_id and s.user_id = auth.uid()) then
      raise exception 'OWN_WORKSHOP' using errcode = '42501';
    end if;
    if not exists (select 1 from public.services s where s.id = new.service_id and s.status = 'active') then
      raise exception 'WORKSHOP_NOT_ACTIVE' using errcode = 'P0001';
    end if;
    new.reply      := null;
    new.created_at := now();
    return new;
  end if;

  -- UPDATE: only the owner's reply may change. Column grants already allow
  -- client UPDATE on reply only; this keeps that true if grants change.
  if new.service_id is distinct from old.service_id
     or new.user_id is distinct from old.user_id
     or new.rating  is distinct from old.rating
     or new.content is distinct from old.content
     or new.created_at is distinct from old.created_at then
    raise exception 'ONLY_REPLY_EDITABLE' using errcode = '42501';
  end if;
  if new.reply is not null then
    new.reply := nullif(btrim(new.reply), '');
    if length(new.reply) > 1000 then
      raise exception 'REPLY_TOO_LONG' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_reviews_guard on public.reviews;
create trigger trg_reviews_guard
  before insert or update on public.reviews
  for each row execute function public.reviews_guard();

-- 3. Photo limit from the workshop's plan (plans.limits.max_images) -------------
-- Active, unexpired subscription first; otherwise the free plan; otherwise 1.
create or replace function public.service_max_images(p_service_id uuid)
returns integer language sql stable security definer
set search_path = public, pg_temp as $$
  select coalesce(
    (select (p.limits->>'max_images')::int
       from public.subscriptions s join public.plans p on p.id = s.plan_id
      where s.target_type = 'workshop' and s.target_id = p_service_id
        and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
      order by s.ends_at desc nulls last limit 1),
    (select (limits->>'max_images')::int from public.plans where code = 'ws_free'),
    1)
$$;
revoke all on function public.service_max_images(uuid) from public, anon;
grant execute on function public.service_max_images(uuid) to authenticated;

create or replace function public.service_images_limit()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
declare v_max integer;
begin
  if public.is_client_write() and not public.is_admin() then
    v_max := public.service_max_images(new.service_id);
    if (select count(*) from public.service_images where service_id = new.service_id) >= v_max then
      raise exception 'MAX_IMAGES:%', v_max using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_service_images_limit on public.service_images;
create trigger trg_service_images_limit
  before insert on public.service_images
  for each row execute function public.service_images_limit();

-- 4. purchase_plan: same as before, plus the workshop must be active --------------
create or replace function public.purchase_plan(p_plan_id uuid, p_target_type text, p_target_id uuid)
returns jsonb language plpgsql security definer
set search_path to 'public', 'pg_temp' as $function$
declare
  v_plan public.plans%rowtype;
  v_balance numeric;
  v_current public.subscriptions%rowtype;
  v_start timestamptz := now();
  v_sub_id uuid;
  v_ends timestamptz;
  v_status text;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;

  select * into v_plan from public.plans where id = p_plan_id and is_active;
  if not found then raise exception 'PLAN_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_plan.audience <> p_target_type then raise exception 'PLAN_TARGET_MISMATCH' using errcode = 'P0001'; end if;

  if p_target_type = 'workshop' then
    select status into v_status from public.services where id = p_target_id and user_id = auth.uid() for update;
    if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
    if v_status is distinct from 'active' then
      raise exception 'WORKSHOP_NOT_ACTIVE' using errcode = 'P0001';
    end if;
  else
    raise exception 'TARGET_NOT_SUPPORTED_YET' using errcode = 'P0001'; -- dealer / rental_office: Phase 3
  end if;

  -- lock wallet and charge
  select wallet_balance into v_balance from public.users where id = auth.uid() for update;
  if v_plan.price_usd > 0 then
    if v_balance < v_plan.price_usd then
      raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001',
        detail = json_build_object('shortfall', v_plan.price_usd - v_balance)::text;
    end if;
    update public.users set wallet_balance = wallet_balance - v_plan.price_usd
     where id = auth.uid() returning wallet_balance into v_balance;
    insert into public.wallet_transactions (user_id, amount, type, method, ref)
    values (auth.uid(), v_plan.price_usd, 'debit', 'wallet', format('plan:%s', v_plan.code));
  end if;

  -- renewing the same plan extends it; switching plans replaces the old one
  select * into v_current from public.subscriptions
   where target_type = p_target_type and target_id = p_target_id and status = 'active'
   order by ends_at desc nulls last limit 1 for update;
  if found then
    if v_current.plan_id = p_plan_id and v_current.ends_at > now() then
      v_start := v_current.ends_at;
    end if;
    update public.subscriptions set status = 'expired'
     where target_type = p_target_type and target_id = p_target_id and status = 'active';
  end if;

  v_ends := v_start + make_interval(days => v_plan.duration_days);
  insert into public.subscriptions (user_id, plan_id, target_type, target_id, starts_at, ends_at)
  values (auth.uid(), p_plan_id, p_target_type, p_target_id, now(), v_ends)
  returning id into v_sub_id;

  -- legacy column kept for reads until P1-05 finishes the migration
  update public.services
     set subscription_tier = case v_plan.code when 'ws_featured' then 'premium' when 'ws_gold' then 'حصري' else 'free' end
   where id = p_target_id;

  return jsonb_build_object('balance', v_balance, 'subscription_id', v_sub_id, 'ends_at', v_ends);
end $function$;

-- Rollback:
--   drop index if exists public.services_user_id_key;
--   drop trigger if exists trg_reviews_guard on public.reviews; drop function if exists public.reviews_guard();
--   drop trigger if exists trg_service_images_limit on public.service_images; drop function if exists public.service_images_limit();
--   drop function if exists public.service_max_images(uuid);
--   purchase_plan: re-run its definition from 15_wallet_rpcs.sql.
