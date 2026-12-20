-- 34_admin_panel.sql — P2-06: admin panel actions that must stay on the server
--
-- 1. services.verified_note / verified_at / verified_by: who granted or revoked
--    the verified badge, when, and why. services_guard keeps them admin-only.
-- 2. admin_set_service_verified(id, value, note): grant or revoke the badge,
--    record the note and notify the owner. (There are no dealer or rental office
--    entities yet: only services can be verified.)
-- 3. admin_review_promotion(id, approve, reason): a campaign waiting for review
--    becomes active (its paid period starts at approval if that is later) or
--    rejected with a reason, and the price paid goes back to the wallet with a
--    'credit' row ref promotion:refund:<id>. The owner is notified.
-- 4. admin_daily_listings(days): new listings per day (Damascus dates, zero days
--    included). admin_revenue_monthly(months): confirmed revenue per month in
--    SYP = wallet debits minus promotion refunds.
--
-- Rollback:
--   drop function if exists public.admin_revenue_monthly(int);
--   drop function if exists public.admin_daily_listings(int);
--   drop function if exists public.admin_review_promotion(uuid, boolean, text);
--   drop function if exists public.admin_set_service_verified(uuid, boolean, text);
--   -- re-run services_guard() from the previous definition (without the verified_* lines)
--   alter table public.services drop constraint if exists services_verified_note_check;
--   alter table public.services drop column if exists verified_by,
--     drop column if exists verified_at, drop column if exists verified_note;

alter table public.services add column if not exists verified_note text;
alter table public.services add column if not exists verified_at timestamptz;
-- No foreign key on purpose: a second services→users key would make the existing
-- PostgREST embeds services → users(...) ambiguous and break them.
alter table public.services add column if not exists verified_by uuid;
alter table public.services drop constraint if exists services_verified_note_check;
alter table public.services add constraint services_verified_note_check
  check (verified_note is null or length(verified_note) <= 300);

create or replace function public.services_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status            := 'pending';
    new.verified          := false;
    new.verified_note     := null;
    new.verified_at       := null;
    new.verified_by       := null;
    new.inspection        := false;
    new.subscription_tier := 'free';
    new.rating            := 0;
    new.reviews_count     := 0;
    new.inspections_count := 0;
    new.views_count       := 0;
    new.whatsapp_clicks   := 0;
    new.shares_count      := 0;
    new.created_at        := now();
    return new;
  end if;
  if new.status is distinct from old.status and new.status in ('active', 'rejected') then
    raise exception 'only admins can set status to %', new.status using errcode = '42501';
  end if;
  new.user_id           := old.user_id;
  new.verified          := old.verified;
  new.verified_note     := old.verified_note;
  new.verified_at       := old.verified_at;
  new.verified_by       := old.verified_by;
  new.inspection        := old.inspection;
  new.subscription_tier := old.subscription_tier;
  new.rating            := old.rating;
  new.reviews_count     := old.reviews_count;
  new.inspections_count := old.inspections_count;
  new.views_count       := old.views_count;
  new.whatsapp_clicks   := old.whatsapp_clicks;
  new.shares_count      := old.shares_count;
  new.created_at        := old.created_at;
  return new;
end $$;

-- 2. Verification ---------------------------------------------------------------
create or replace function public.admin_set_service_verified(p_id uuid, p_value boolean, p_note text default null)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_svc  public.services%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_value is null then raise exception 'INVALID_VALUE' using errcode = 'P0001'; end if;
  if v_note is not null and length(v_note) > 300 then raise exception 'NOTE_TOO_LONG' using errcode = 'P0001'; end if;

  update public.services
     set verified = p_value, verified_note = v_note, verified_at = now(), verified_by = auth.uid()
   where id = p_id
  returning * into v_svc;
  if not found then raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0002'; end if;

  if v_svc.user_id is not null then
    insert into public.notifications (user_id, type, payload)
    values (v_svc.user_id, case when p_value then 'service_verified' else 'service_unverified' end,
            jsonb_build_object(
              'text', case when p_value then format('تم توثيق «%s» في كرنا', v_svc.name)
                           else format('أُزيل التوثيق عن «%s»', v_svc.name) end
                      || coalesce(': ' || v_note, ''),
              'service_id', p_id));
  end if;
  return jsonb_build_object('id', v_svc.id, 'verified', v_svc.verified, 'verified_note', v_svc.verified_note,
                            'verified_at', v_svc.verified_at);
end $$;

-- 3. Campaign review -----------------------------------------------------------
create or replace function public.admin_review_promotion(p_id uuid, p_approve boolean, p_reason text default null)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_promo  public.promotions%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_dur    interval;
  v_start  timestamptz;
  v_refund numeric := 0;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_approve is null then raise exception 'INVALID_VALUE' using errcode = 'P0001'; end if;

  select * into v_promo from public.promotions where id = p_id for update;
  if not found then raise exception 'PROMOTION_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_promo.status <> 'pending_review' then raise exception 'NOT_PENDING' using errcode = 'P0001'; end if;

  if p_approve then
    -- The advertiser paid for a period: it starts when the campaign goes live.
    v_dur   := v_promo.ends_at - v_promo.starts_at;
    v_start := greatest(v_promo.starts_at, now());
    update public.promotions
       set status = 'active', starts_at = v_start, ends_at = v_start + v_dur,
           reject_reason = null, reviewed_by = auth.uid(), reviewed_at = now()
     where id = p_id;
    insert into public.notifications (user_id, type, payload)
    values (v_promo.user_id, 'promotion_approved',
            jsonb_build_object('text', 'تمت الموافقة على حملتك الإعلانية وبدأ عرضها', 'promotion_id', p_id));
  else
    if v_reason is null or length(v_reason) < 3 or length(v_reason) > 300 then
      raise exception 'REASON_REQUIRED' using errcode = 'P0001';
    end if;
    update public.promotions
       set status = 'rejected', reject_reason = v_reason, reviewed_by = auth.uid(), reviewed_at = now()
     where id = p_id;
    if v_promo.price_syp > 0 and not exists (
         select 1 from public.wallet_transactions where ref = format('promotion:refund:%s', p_id)) then
      v_refund := v_promo.price_syp;
      perform 1 from public.users where id = v_promo.user_id for update;
      update public.users set wallet_balance = wallet_balance + v_refund where id = v_promo.user_id;
      insert into public.wallet_transactions (user_id, amount, type, method, ref, currency, reviewed_by, reviewed_at)
      values (v_promo.user_id, v_refund, 'credit', 'wallet', format('promotion:refund:%s', p_id), 'SYP',
              auth.uid(), now());
    end if;
    insert into public.notifications (user_id, type, payload)
    values (v_promo.user_id, 'promotion_rejected',
            jsonb_build_object('text', 'رُفضت حملتك الإعلانية: ' || v_reason
                                       || case when v_refund > 0
                                               then format(' — أُعيد %s ل.س إلى محفظتك', to_char(v_refund, 'FM999,999,999,990'))
                                               else '' end,
                               'promotion_id', p_id));
  end if;
  return jsonb_build_object('id', p_id, 'status', case when p_approve then 'active' else 'rejected' end,
                            'refunded_syp', v_refund);
end $$;

-- 4. Stats -----------------------------------------------------------------------
create or replace function public.admin_daily_listings(p_days int default 30)
returns table (day date, listings bigint) language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    with days as (
      select generate_series((now() at time zone 'Asia/Damascus')::date - (v_days - 1),
                             (now() at time zone 'Asia/Damascus')::date, interval '1 day')::date as d)
    select days.d, count(l.id)
      from days
      left join public.listings l on (l.created_at at time zone 'Asia/Damascus')::date = days.d
     group by days.d
     order by days.d;
end $$;

create or replace function public.admin_revenue_monthly(p_months int default 12)
returns table (month date, revenue_syp numeric) language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare
  v_months int := least(greatest(coalesce(p_months, 12), 1), 60);
  v_first  date := (date_trunc('month', now() at time zone 'Asia/Damascus'))::date;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    with months as (
      select generate_series(v_first - make_interval(months => v_months - 1), v_first, interval '1 month')::date as m)
    select months.m,
           coalesce(sum(case when t.type = 'debit' then t.amount else -t.amount end), 0)
      from months
      left join public.wallet_transactions t
        on date_trunc('month', t.created_at at time zone 'Asia/Damascus')::date = months.m
       and (t.type = 'debit' or (t.type = 'credit' and t.ref like 'promotion:refund:%'))
     group by months.m
     order by months.m;
end $$;

revoke all on function public.admin_set_service_verified(uuid, boolean, text) from public, anon;
revoke all on function public.admin_review_promotion(uuid, boolean, text) from public, anon;
revoke all on function public.admin_daily_listings(int) from public, anon;
revoke all on function public.admin_revenue_monthly(int) from public, anon;
grant execute on function public.admin_set_service_verified(uuid, boolean, text) to authenticated;
grant execute on function public.admin_review_promotion(uuid, boolean, text) to authenticated;
grant execute on function public.admin_daily_listings(int) to authenticated;
grant execute on function public.admin_revenue_monthly(int) to authenticated;
