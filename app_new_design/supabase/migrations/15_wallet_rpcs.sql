-- =============================================================================
-- 15_wallet_rpcs.sql — P0-02
-- All money operations move to the server. Depends on 14_security_baseline.sql.
--
-- Decisions (DECISIONS.md):
--   * Wallet unit = USD, numeric(12,2) — matches plans.price_usd (P1-05) and the
--     USD-denominated top-up minimum in the wallet spec. The conversion is only
--     allowed while every balance is 0 (guard below), so no value is reinterpreted.
--   * plans / subscriptions are created here with the P1-05 schema because
--     purchase_plan must read prices from the database. P1-05 builds the UI on top.
--   * purchase_promotion is Phase 2.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 0. Guard: refuse to change units if any real balance exists
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.users where coalesce(wallet_balance, 0) <> 0)
     or exists (select 1 from public.wallet_transactions) then
    raise exception 'wallet data exists: convert units manually before applying 15_wallet_rpcs.sql';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 1. Wallet columns and constraints
-- -----------------------------------------------------------------------------
alter table public.users alter column wallet_balance type numeric(12,2) using coalesce(wallet_balance, 0)::numeric;
alter table public.users alter column wallet_balance set default 0;
alter table public.users alter column wallet_balance set not null;
alter table public.users add constraint users_wallet_balance_nonnegative check (wallet_balance >= 0);

alter table public.wallet_transactions alter column amount type numeric(12,2);
alter table public.wallet_transactions drop constraint if exists wallet_transactions_type_check;
alter table public.wallet_transactions add constraint wallet_transactions_type_check
  check (type in ('pending', 'credit', 'debit', 'rejected'));
alter table public.wallet_transactions alter column type set not null;
alter table public.wallet_transactions add constraint wallet_transactions_amount_positive check (amount > 0);
alter table public.wallet_transactions add column if not exists reject_reason text;
alter table public.wallet_transactions add column if not exists reviewed_by uuid references public.users(id) on delete set null;
alter table public.wallet_transactions add column if not exists reviewed_at timestamptz;

-- -----------------------------------------------------------------------------
-- 2. plans (P1-05 schema) + seed
-- -----------------------------------------------------------------------------
create table if not exists public.plans (
  id             uuid primary key default gen_random_uuid(),
  audience       text not null check (audience in ('workshop', 'dealer', 'rental_office')),
  code           text not null unique,
  name_ar        text not null,
  price_usd      numeric(10,2) not null check (price_usd >= 0),
  duration_days  integer not null default 30 check (duration_days > 0),
  features       jsonb not null default '[]'::jsonb,
  limits         jsonb not null default '{}'::jsonb,
  is_highlighted boolean not null default false,
  sort_order     integer not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

insert into public.plans (audience, code, name_ar, price_usd, features, limits, is_highlighted, sort_order) values
  ('workshop', 'ws_free', 'مجانية', 0,
   '[{"text":"صفحة ورشة","included":true},{"text":"صورة واحدة","included":true},{"text":"أولوية في البحث","included":false},{"text":"إحصائيات","included":false}]',
   '{"max_images":1}', false, 10),
  ('workshop', 'ws_featured', 'مميزة', 10,
   '[{"text":"ظهور أعلى","included":true},{"text":"10 صور","included":true},{"text":"إحصائيات الزيارات والواتساب","included":true},{"text":"شارة «مميزة»","included":true}]',
   '{"max_images":10}', true, 20),
  ('workshop', 'ws_gold', 'ذهبية', 25,
   '[{"text":"كل ما سبق","included":true},{"text":"أولوية في «اطلب فحص السيارة»","included":true},{"text":"ظهور في الرئيسية","included":true}]',
   '{"max_images":20}', false, 30),
  ('dealer', 'dl_basic', 'معرض أساسي', 15,
   '[{"text":"حتى 15 سيارة","included":true},{"text":"صفحة معرض","included":true},{"text":"إحصائيات","included":true}]',
   '{"max_listings":15}', false, 10),
  ('dealer', 'dl_pro', 'معرض احترافي', 40,
   '[{"text":"سيارات غير محدودة","included":true},{"text":"3 تثبيتات شهرياً","included":true}]',
   '{"max_listings":null,"featured_slots":3}', true, 20),
  ('rental_office', 'ro_free', 'مكتب مجاني', 0,
   '[{"text":"حتى 3 سيارات","included":true}]', '{"max_listings":3}', false, 10),
  ('rental_office', 'ro_basic', 'مكتب أساسي', 15,
   '[{"text":"حتى 15 سيارة","included":true},{"text":"إحصائيات","included":true}]', '{"max_listings":15}', true, 20),
  ('rental_office', 'ro_pro', 'مكتب احترافي', 35,
   '[{"text":"غير محدود","included":true},{"text":"ظهور موسمي مميز","included":true}]', '{"max_listings":null}', false, 30)
on conflict (code) do nothing;

alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
grant select on public.plans to anon, authenticated;
create policy plans_public_read on public.plans for select to anon, authenticated
  using (is_active or public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. subscriptions (P1-05 schema). Written only by purchase_plan.
-- -----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  plan_id     uuid not null references public.plans(id),
  target_type text not null check (target_type in ('workshop', 'dealer', 'rental_office')),
  target_id   uuid not null,
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  status      text not null default 'active' check (status in ('active', 'expired', 'cancelled')),
  created_at  timestamptz not null default now()
);
create index if not exists subscriptions_target_idx on public.subscriptions (target_type, target_id, status);

-- Backfill legacy tiers (P1-05 mapping). ends_at null = legacy, no expiry.
insert into public.subscriptions (user_id, plan_id, target_type, target_id, starts_at, ends_at)
select s.user_id, p.id, 'workshop', s.id, coalesce(s.created_at, now()), null
  from public.services s
  join public.plans p on p.code = case s.subscription_tier when 'premium' then 'ws_featured' when 'حصري' then 'ws_gold' end
 where s.user_id is not null
   and s.subscription_tier in ('premium', 'حصري')
   and not exists (select 1 from public.subscriptions x where x.target_type = 'workshop' and x.target_id = s.id);

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
create policy subscriptions_select_own_or_admin on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- -----------------------------------------------------------------------------
-- 4. RPCs
-- -----------------------------------------------------------------------------

-- Placeholder setting (site under construction): minimum top-up in USD.
insert into public.system_settings (key, value, description)
values ('wallet_min_topup_usd', '5'::jsonb, 'الحد الأدنى لطلب شحن المحفظة بالدولار')
on conflict (key) do nothing;

create or replace function public.request_wallet_topup(p_amount numeric, p_method text, p_ref text default null)
returns uuid language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_min numeric := coalesce((select (value #>> '{}')::numeric from public.system_settings where key = 'wallet_min_topup_usd'), 5);
  v_id uuid;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_amount is null or p_amount < v_min or p_amount > 10000 then
    raise exception 'AMOUNT_OUT_OF_RANGE' using errcode = 'P0001', detail = format('min %s, max 10000', v_min);
  end if;
  if coalesce(length(trim(p_method)), 0) = 0 or length(p_method) > 40 then
    raise exception 'INVALID_METHOD' using errcode = 'P0001';
  end if;
  if (select count(*) from public.wallet_transactions where user_id = auth.uid() and type = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

  insert into public.wallet_transactions (user_id, amount, type, method, ref)
  values (auth.uid(), round(p_amount, 2), 'pending', trim(p_method), left(p_ref, 200))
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
          jsonb_build_object('text', format('تم شحن محفظتك بمبلغ %s$', v_tx.amount), 'tx_id', p_tx_id));
  return v_balance;
end $$;

create or replace function public.reject_wallet_topup(p_tx_id uuid, p_reason text)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_tx public.wallet_transactions%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  select * into v_tx from public.wallet_transactions where id = p_tx_id for update;
  if not found then raise exception 'TX_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_tx.type <> 'pending' then raise exception 'TX_NOT_PENDING' using errcode = 'P0001'; end if;

  update public.wallet_transactions
     set type = 'rejected', reject_reason = left(p_reason, 500), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_tx_id;

  insert into public.notifications (user_id, type, payload)
  values (v_tx.user_id, 'wallet_topup_rejected',
          jsonb_build_object('text', 'تم رفض طلب شحن المحفظة', 'reason', p_reason, 'tx_id', p_tx_id));
end $$;

create or replace function public.purchase_plan(p_plan_id uuid, p_target_type text, p_target_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_plan public.plans%rowtype;
  v_balance numeric;
  v_current public.subscriptions%rowtype;
  v_start timestamptz := now();
  v_sub_id uuid;
  v_ends timestamptz;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;

  select * into v_plan from public.plans where id = p_plan_id and is_active;
  if not found then raise exception 'PLAN_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_plan.audience <> p_target_type then raise exception 'PLAN_TARGET_MISMATCH' using errcode = 'P0001'; end if;

  if p_target_type = 'workshop' then
    perform 1 from public.services where id = p_target_id and user_id = auth.uid() for update;
    if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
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
end $$;

revoke execute on function
  public.request_wallet_topup(numeric, text, text), public.approve_wallet_topup(uuid),
  public.reject_wallet_topup(uuid, text), public.purchase_plan(uuid, text, uuid)
  from public, anon;
grant execute on function
  public.request_wallet_topup(numeric, text, text), public.approve_wallet_topup(uuid),
  public.reject_wallet_topup(uuid, text), public.purchase_plan(uuid, text, uuid)
  to authenticated;

commit;

-- =============================================================================
-- ROLLBACK (manual):
--   drop function public.purchase_plan(uuid, text, uuid), public.reject_wallet_topup(uuid, text),
--     public.approve_wallet_topup(uuid), public.request_wallet_topup(numeric, text, text);
--   Keep plans/subscriptions and the new wallet columns (additive). To restore the
--   old type check only if no 'pending'/'rejected' rows exist:
--   alter table public.wallet_transactions drop constraint wallet_transactions_type_check,
--     add constraint wallet_transactions_type_check check (type in ('credit','debit'));
-- =============================================================================
