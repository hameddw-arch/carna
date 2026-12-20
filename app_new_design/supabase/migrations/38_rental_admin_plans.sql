-- 38_rental_admin_plans.sql — P3-02: rental offices — admin review, verification, plans
--
--   purchase_plan                     buys an office plan (audience rental_office) for an
--                                     APPROVED office the caller owns. Workshops unchanged.
--   admin_review_rental_office        approve / reject (stays pending, with a reason the
--                                     owner sees) / suspend; notifies the owner.
--   admin_set_rental_office_verified  the «موثّق» badge; notifies the owner.
--   rental_offices_guard              an owner who edits a rejected (pending) office
--                                     resubmits it: the reason is cleared.
--   rental_office_licenses_guard      the key must be the caller's own private upload
--                                     (licenses/<uid>/... from the Worker).
--
-- Rollback:
--   drop trigger if exists trg_rental_office_licenses_guard on public.rental_office_licenses;
--   drop function if exists public.rental_office_licenses_guard(),
--     public.admin_review_rental_office(uuid, text, text),
--     public.admin_set_rental_office_verified(uuid, boolean);
--   then re-run purchase_plan from 27_syp_currency_admin_plans.sql and
--   rental_offices_guard from 37_rentals.sql.

begin;

-- 1. purchase_plan: rental offices -------------------------------------------------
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
  elsif p_target_type = 'rental_office' then
    select status into v_status from public.rental_offices where id = p_target_id and owner_user_id = auth.uid() for update;
    if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
    if v_status is distinct from 'approved' then
      raise exception 'OFFICE_NOT_APPROVED' using errcode = 'P0001';
    end if;
  else
    raise exception 'TARGET_NOT_SUPPORTED_YET' using errcode = 'P0001'; -- dealer: later
  end if;

  -- lock wallet and charge (SYP)
  select wallet_balance into v_balance from public.users where id = auth.uid() for update;
  if v_plan.price_syp > 0 then
    if v_balance < v_plan.price_syp then
      raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001',
        detail = json_build_object('shortfall', v_plan.price_syp - v_balance)::text;
    end if;
    update public.users set wallet_balance = wallet_balance - v_plan.price_syp
     where id = auth.uid() returning wallet_balance into v_balance;
    insert into public.wallet_transactions (user_id, amount, type, method, ref, currency)
    values (auth.uid(), v_plan.price_syp, 'debit', 'wallet', format('plan:%s', v_plan.code), 'SYP');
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
  if p_target_type = 'workshop' then
    update public.services
       set subscription_tier = case v_plan.code when 'ws_featured' then 'premium' when 'ws_gold' then 'حصري' else 'free' end
     where id = p_target_id;
  end if;

  return jsonb_build_object('balance', v_balance, 'subscription_id', v_sub_id, 'ends_at', v_ends);
end $function$;

-- 2. Owner edits of a rejected office resubmit it -------------------------------------
create or replace function public.rental_offices_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.owner_user_id := auth.uid();
    new.status        := 'pending';
    new.verified      := false;
    new.reject_reason := null;
    new.created_at    := now();
    return new;
  end if;
  new.owner_user_id := old.owner_user_id;
  new.status        := old.status;
  new.verified      := old.verified;
  -- A pending office with a reason was rejected: the owner's edit sends it back for review.
  new.reject_reason := case when old.status = 'pending' then null else old.reject_reason end;
  new.created_at    := old.created_at;
  return new;
end $$;

-- 3. The licence key must be the caller's own private upload -------------------------
create or replace function public.rental_office_licenses_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if public.is_client_write() and not public.is_admin() then
    if new.license_image_key !~ ('^licenses/' || auth.uid()::text || '/\d{4}/\d{2}/[0-9a-f-]{36}\.(jpg|png|webp)$') then
      raise exception 'INVALID_LICENSE_KEY' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' then
      new.office_id := old.office_id;
    end if;
    new.uploaded_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_rental_office_licenses_guard on public.rental_office_licenses;
create trigger trg_rental_office_licenses_guard before insert or update on public.rental_office_licenses
  for each row execute function public.rental_office_licenses_guard();

-- 4. Admin review ------------------------------------------------------------------
create or replace function public.admin_review_rental_office(p_id uuid, p_action text, p_reason text default null)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_office public.rental_offices%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_action not in ('approve', 'reject', 'suspend') then raise exception 'INVALID_ACTION' using errcode = 'P0001'; end if;
  if v_reason is not null and length(v_reason) > 300 then raise exception 'REASON_TOO_LONG' using errcode = 'P0001'; end if;
  if p_action = 'reject' and v_reason is null then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;

  update public.rental_offices
     set status = case p_action when 'approve' then 'approved' when 'reject' then 'pending' else 'suspended' end,
         reject_reason = case when p_action = 'approve' then null else v_reason end
   where id = p_id
  returning * into v_office;
  if not found then raise exception 'OFFICE_NOT_FOUND' using errcode = 'P0002'; end if;

  insert into public.notifications (user_id, type, payload)
  values (v_office.owner_user_id, 'rental_office_' || p_action,
          jsonb_build_object(
            'text', case p_action
                      when 'approve' then format('تمت الموافقة على مكتب «%s» وظهر في صفحة التأجير', v_office.name)
                      when 'reject'  then format('طلب مكتب «%s» يحتاج تعديلاً', v_office.name)
                      else format('أُوقف ظهور مكتب «%s»', v_office.name) end
                    || coalesce(': ' || v_reason, ''),
            'office_id', p_id, 'link', '/rent/dashboard'));

  return jsonb_build_object('id', v_office.id, 'status', v_office.status, 'reject_reason', v_office.reject_reason);
end $$;

create or replace function public.admin_set_rental_office_verified(p_id uuid, p_value boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_office public.rental_offices%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_value is null then raise exception 'INVALID_VALUE' using errcode = 'P0001'; end if;
  update public.rental_offices set verified = p_value where id = p_id returning * into v_office;
  if not found then raise exception 'OFFICE_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.notifications (user_id, type, payload)
  values (v_office.owner_user_id, case when p_value then 'rental_office_verified' else 'rental_office_unverified' end,
          jsonb_build_object('text', case when p_value then format('تم توثيق مكتب «%s» في كرنا', v_office.name)
                                          else format('أُزيل التوثيق عن مكتب «%s»', v_office.name) end,
                             'office_id', p_id, 'link', '/rent/dashboard'));
  return jsonb_build_object('id', v_office.id, 'verified', v_office.verified);
end $$;

revoke all on function public.admin_review_rental_office(uuid, text, text) from public, anon;
revoke all on function public.admin_set_rental_office_verified(uuid, boolean) from public, anon;
grant execute on function public.admin_review_rental_office(uuid, text, text) to authenticated;
grant execute on function public.admin_set_rental_office_verified(uuid, boolean) to authenticated;

commit;
