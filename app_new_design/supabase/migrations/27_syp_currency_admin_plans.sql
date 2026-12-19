-- =============================================================================
-- 27: All money in new Syrian pounds (SYP) + admin sets plan prices
--
-- Decision 2026-12-19: every amount on the platform (wallet, top-ups, plans,
-- car prices) is in new SYP. There is no USD choice any more.
--   1. One-time conversion of the remaining USD amounts (test data) to SYP.
--      Factor = system_settings.new_syp_per_usd when set, otherwise 100
--      (placeholder). Every old value is copied to syp_conversion_backup
--      first, so nothing is lost and the rollback can restore it.
--      Skipped when plans.price_syp already exists (runs only once).
--   2. plans.price_syp is the price. plans.price_usd stays, unused, so the
--      old frontend keeps working until the new one is deployed.
--   3. listings.price_currency and wallet_transactions.currency: SYP only.
--   4. Wallet top-up limits in SYP (settings wallet_min_topup_syp,
--      wallet_max_topup_syp; placeholders, editable in the admin settings tab).
--   5. purchase_plan / request_wallet_topup / approve_wallet_topup use SYP.
--   6. admin_revenue_syp() (admin_revenue_usd() stays for the old frontend).
--   7. admin_update_plan(): admin-only RPC to set a plan's price and duration.
--
-- Deploy order: apply this together with the frontend that reads price_syp
-- (the old form still sends price_currency 'USD', which is now refused).
-- =============================================================================

begin;

-- 1. Backup table (not exposed to the API) ------------------------------------
create table if not exists public.syp_conversion_backup (
  table_name   text not null,
  row_id       uuid not null,
  column_name  text not null,
  old_value    numeric not null,
  old_currency text not null,
  factor       numeric not null,
  converted_at timestamptz not null default now(),
  primary key (table_name, row_id, column_name)
);
alter table public.syp_conversion_backup enable row level security;
revoke all on public.syp_conversion_backup from public, anon, authenticated;

-- 2. One-time conversion ------------------------------------------------------
do $$
declare
  v_factor numeric := coalesce(
    (select nullif(value #>> '{}', '')::numeric from public.system_settings where key = 'new_syp_per_usd'),
    100);
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'plans' and column_name = 'price_syp') then
    return;
  end if;
  if v_factor is null or v_factor <= 0 then v_factor := 100; end if;

  -- plans
  alter table public.plans add column price_syp numeric(14,0);
  update public.plans set price_syp = round(price_usd * v_factor);
  alter table public.plans alter column price_syp set not null;
  alter table public.plans add constraint plans_price_syp_check check (price_syp >= 0);
  alter table public.plans alter column price_usd set default 0;

  -- listings still priced in USD
  insert into public.syp_conversion_backup (table_name, row_id, column_name, old_value, old_currency, factor)
  select 'listings', id, 'price', price, 'USD', v_factor from public.listings where price_currency = 'USD';
  update public.listings set price = round(price * v_factor), price_currency = 'SYP' where price_currency = 'USD';

  -- wallet transactions recorded in USD
  insert into public.syp_conversion_backup (table_name, row_id, column_name, old_value, old_currency, factor)
  select 'wallet_transactions', id, 'amount', amount, 'USD', v_factor from public.wallet_transactions where currency = 'USD';
  update public.wallet_transactions set amount = round(amount * v_factor), currency = 'SYP' where currency = 'USD';

  -- wallet balances (they were USD)
  insert into public.syp_conversion_backup (table_name, row_id, column_name, old_value, old_currency, factor)
  select 'users', id, 'wallet_balance', wallet_balance, 'USD', v_factor from public.users where wallet_balance <> 0;
  update public.users set wallet_balance = round(wallet_balance * v_factor) where wallet_balance <> 0;
end $$;

-- 3. SYP only -------------------------------------------------------------------
alter table public.listings alter column price_currency set default 'SYP';
alter table public.listings drop constraint if exists listings_price_currency_check;
alter table public.listings add constraint listings_price_currency_check check (price_currency = 'SYP');

alter table public.wallet_transactions alter column currency set default 'SYP';
alter table public.wallet_transactions drop constraint if exists wallet_transactions_currency_check;
alter table public.wallet_transactions add constraint wallet_transactions_currency_check check (currency = 'SYP');

-- 4. Top-up limits in SYP (placeholders) ----------------------------------------
insert into public.system_settings (key, value, description) values
  ('wallet_min_topup_syp', '500'::jsonb, 'الحد الأدنى لطلب شحن المحفظة بالليرة السورية الجديدة'),
  ('wallet_max_topup_syp', '10000000'::jsonb, 'الحد الأعلى لطلب شحن المحفظة بالليرة السورية الجديدة')
on conflict (key) do nothing;

-- 5. RPCs -----------------------------------------------------------------------
create or replace function public.request_wallet_topup(p_amount numeric, p_method text, p_ref text default null)
returns uuid language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_min numeric := coalesce((select (value #>> '{}')::numeric from public.system_settings where key = 'wallet_min_topup_syp'), 500);
  v_max numeric := coalesce((select (value #>> '{}')::numeric from public.system_settings where key = 'wallet_max_topup_syp'), 10000000);
  v_id uuid;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_amount is null or p_amount < v_min or p_amount > v_max or p_amount <> round(p_amount) then
    raise exception 'AMOUNT_OUT_OF_RANGE' using errcode = 'P0001', detail = format('min %s, max %s', v_min, v_max);
  end if;
  if coalesce(length(trim(p_method)), 0) = 0 or length(p_method) > 40 then
    raise exception 'INVALID_METHOD' using errcode = 'P0001';
  end if;
  if (select count(*) from public.wallet_transactions where user_id = auth.uid() and type = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

  insert into public.wallet_transactions (user_id, amount, type, method, ref, currency)
  values (auth.uid(), p_amount, 'pending', trim(p_method), left(p_ref, 200), 'SYP')
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.approve_wallet_topup(p_tx_id uuid)
returns numeric language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_tx public.wallet_transactions%rowtype;
  v_balance numeric;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  select * into v_tx from public.wallet_transactions where id = p_tx_id for update;
  if not found then raise exception 'TX_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_tx.type <> 'pending' then raise exception 'TX_NOT_PENDING' using errcode = 'P0001'; end if;

  perform 1 from public.users where id = v_tx.user_id for update;
  update public.users set wallet_balance = wallet_balance + v_tx.amount
   where id = v_tx.user_id returning wallet_balance into v_balance;

  update public.wallet_transactions
     set type = 'credit', reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_tx_id;

  insert into public.notifications (user_id, type, payload)
  values (v_tx.user_id, 'wallet_topup_approved',
          jsonb_build_object('text', format('تم شحن محفظتك بمبلغ %s ل.س', to_char(v_tx.amount, 'FM999,999,999,990')), 'tx_id', p_tx_id));
  return v_balance;
end $$;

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
  update public.services
     set subscription_tier = case v_plan.code when 'ws_featured' then 'premium' when 'ws_gold' then 'حصري' else 'free' end
   where id = p_target_id;

  return jsonb_build_object('balance', v_balance, 'subscription_id', v_sub_id, 'ends_at', v_ends);
end $function$;

-- 6. Revenue in SYP --------------------------------------------------------------
create or replace function public.admin_revenue_syp()
returns numeric
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((select sum(amount) from public.wallet_transactions where type = 'debit'), 0);
end;
$$;
revoke execute on function public.admin_revenue_syp() from public, anon;
grant execute on function public.admin_revenue_syp() to authenticated;

-- 7. Admin sets a plan's price and duration ----------------------------------------
create or replace function public.admin_update_plan(p_plan_id uuid, p_price_syp numeric, p_duration_days integer)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_plan public.plans%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_price_syp is null or p_price_syp < 0 or p_price_syp > 1000000000 or p_price_syp <> round(p_price_syp) then
    raise exception 'INVALID_PRICE' using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 3650 then
    raise exception 'INVALID_DURATION' using errcode = 'P0001';
  end if;

  update public.plans set price_syp = p_price_syp, duration_days = p_duration_days
   where id = p_plan_id
  returning * into v_plan;
  if not found then raise exception 'PLAN_NOT_FOUND' using errcode = 'P0002'; end if;

  return jsonb_build_object('id', v_plan.id, 'code', v_plan.code,
                            'price_syp', v_plan.price_syp, 'duration_days', v_plan.duration_days);
end $$;
revoke execute on function public.admin_update_plan(uuid, numeric, integer) from public, anon;
grant execute on function public.admin_update_plan(uuid, numeric, integer) to authenticated;

commit;

-- =============================================================================
-- Rollback (manual):
--   begin;
--   drop function if exists public.admin_update_plan(uuid, numeric, integer);
--   drop function if exists public.admin_revenue_syp();
--   -- re-run request_wallet_topup / approve_wallet_topup from 15_wallet_rpcs.sql
--   -- and purchase_plan from 23_workshop_integrity.sql
--   delete from public.system_settings where key in ('wallet_min_topup_syp', 'wallet_max_topup_syp');
--   alter table public.wallet_transactions drop constraint if exists wallet_transactions_currency_check;
--   alter table public.wallet_transactions add constraint wallet_transactions_currency_check check (currency in ('USD', 'SYP'));
--   alter table public.wallet_transactions alter column currency set default 'USD';
--   alter table public.listings drop constraint if exists listings_price_currency_check;
--   alter table public.listings add constraint listings_price_currency_check check (price_currency in ('USD', 'SYP'));
--   alter table public.listings alter column price_currency set default 'USD';
--   -- restore converted values (SYP activity after this migration stays as it is)
--   update public.listings l set price = b.old_value, price_currency = 'USD'
--     from public.syp_conversion_backup b where b.table_name = 'listings' and b.row_id = l.id;
--   update public.wallet_transactions t set amount = b.old_value, currency = 'USD'
--     from public.syp_conversion_backup b where b.table_name = 'wallet_transactions' and b.row_id = t.id;
--   update public.users u set wallet_balance = b.old_value
--     from public.syp_conversion_backup b where b.table_name = 'users' and b.row_id = u.id;
--   alter table public.plans alter column price_usd drop default;
--   alter table public.plans drop constraint if exists plans_price_syp_check;
--   alter table public.plans drop column if exists price_syp;
--   drop table if exists public.syp_conversion_backup;
--   commit;
-- =============================================================================
