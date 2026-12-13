-- =============================================================================
-- 24: Listing currency + Syrian market fields + body type / condition + price check
-- Batch A: P1-02, P1-09, P1-03 (columns), P1-08 (price-check RPC)
--
-- IMPORTANT: review docs/price-migration-review.md BEFORE applying on production.
-- Step 1 converts every existing listing price from old SYP to new SYP (/100) and
-- runs only once (it is skipped if price_legacy_old_syp already exists).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. P1-02 listing price currency (one-time conversion of existing rows)
-- -----------------------------------------------------------------------------
do $$
declare
  v_first_run boolean;
begin
  v_first_run := not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'listings' and column_name = 'price_legacy_old_syp'
  );

  alter table public.listings alter column price type bigint;
  alter table public.listings add column if not exists price_currency text not null default 'USD';
  alter table public.listings add column if not exists price_legacy_old_syp bigint;
  alter table public.listings add column if not exists price_needs_review boolean not null default false;

  if v_first_run then
    -- every row that existed before this migration was entered in old SYP
    update public.listings
       set price_legacy_old_syp = price,
           price_currency       = 'SYP',
           price                = round(price / 100.0)::bigint;

    -- flag prices far from the median of the same make (or of all listings
    -- when the make has fewer than 3 listings)
    with global_median as (
      select percentile_cont(0.5) within group (order by price) as m from public.listings
    ), make_median as (
      select make, count(*) as n, percentile_cont(0.5) within group (order by price) as m
      from public.listings group by make
    )
    update public.listings l
       set price_needs_review = true
      from global_median g, make_median mm
     where mm.make is not distinct from l.make
       and (case when mm.n >= 3 then mm.m else g.m end) > 0
       and (l.price < 0.3 * (case when mm.n >= 3 then mm.m else g.m end)
         or l.price > 3.0 * (case when mm.n >= 3 then mm.m else g.m end));
  end if;
end $$;

alter table public.listings drop constraint if exists listings_price_currency_check;
alter table public.listings add constraint listings_price_currency_check
  check (price_currency in ('USD', 'SYP'));

create index if not exists idx_listings_price on public.listings (price_currency, price);
create index if not exists idx_listings_needs_review on public.listings (price_needs_review) where price_needs_review;

-- -----------------------------------------------------------------------------
-- 2. P1-02 wallet currency (USD is the platform's internal currency)
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'wallet_transactions' and column_name = 'currency'
  ) then
    alter table public.wallet_transactions add column currency text not null default 'USD';
    -- rows before this migration (production has none) are old-SYP amounts
    update public.wallet_transactions set amount = round(amount / 100.0, 2), currency = 'SYP';
  end if;
end $$;

alter table public.wallet_transactions drop constraint if exists wallet_transactions_currency_check;
alter table public.wallet_transactions add constraint wallet_transactions_currency_check
  check (currency in ('USD', 'SYP'));

-- -----------------------------------------------------------------------------
-- 3. P1-02 exchange rate setting (null = not set, no "≈" line is shown)
-- -----------------------------------------------------------------------------
insert into public.system_settings (key, value, description)
values ('new_syp_per_usd', 'null'::jsonb, 'سعر صرف الدولار بالليرة السورية الجديدة (فارغ = لا يُعرض السعر المقابل)')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 4. P1-09 Syrian market fields (all optional)
-- -----------------------------------------------------------------------------
alter table public.listings add column if not exists customs_status   text;
alter table public.listings add column if not exists plate_type       text;
alter table public.listings add column if not exists plate_governorate text;
alter table public.listings add column if not exists paint_status     text;
alter table public.listings add column if not exists painted_parts    text[];
alter table public.listings add column if not exists owners_count     smallint;
alter table public.listings add column if not exists accident_history text;
alter table public.listings add column if not exists is_negotiable    boolean not null default false;
alter table public.listings add column if not exists accepts_swap     boolean not null default false;

alter table public.listings drop constraint if exists listings_customs_status_check;
alter table public.listings add constraint listings_customs_status_check
  check (customs_status is null or customs_status in ('cleared', 'not_cleared', 'temporary'));
alter table public.listings drop constraint if exists listings_plate_type_check;
alter table public.listings add constraint listings_plate_type_check
  check (plate_type is null or plate_type in ('private', 'public', 'none'));
alter table public.listings drop constraint if exists listings_paint_status_check;
alter table public.listings add constraint listings_paint_status_check
  check (paint_status is null or paint_status in ('original', 'partial', 'full'));
alter table public.listings drop constraint if exists listings_accident_history_check;
alter table public.listings add constraint listings_accident_history_check
  check (accident_history is null or accident_history in ('none', 'minor', 'major'));
alter table public.listings drop constraint if exists listings_owners_count_check;
alter table public.listings add constraint listings_owners_count_check
  check (owners_count is null or owners_count between 0 and 50);
alter table public.listings drop constraint if exists listings_plate_governorate_len;
alter table public.listings add constraint listings_plate_governorate_len
  check (plate_governorate is null or char_length(plate_governorate) <= 60);

-- -----------------------------------------------------------------------------
-- 5. P1-03 body type + condition (all optional)
-- -----------------------------------------------------------------------------
alter table public.listings add column if not exists body_type text;
alter table public.listings add column if not exists condition text;

alter table public.listings drop constraint if exists listings_body_type_check;
alter table public.listings add constraint listings_body_type_check
  check (body_type is null or body_type in ('sedan', 'suv', 'pickup', 'van', 'hatchback', 'coupe'));
alter table public.listings drop constraint if exists listings_condition_check;
alter table public.listings add constraint listings_condition_check
  check (condition is null or condition in ('new', 'used'));

-- -----------------------------------------------------------------------------
-- 6. listings_guard: only admins set or clear the price review flag
--    and the legacy price (rest unchanged from migration 14)
-- -----------------------------------------------------------------------------
create or replace function public.listings_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status               := 'pending';
    new.views                := 0;
    new.view_count           := 0;
    new.reject_reason        := null;
    new.created_at           := now();
    new.price_needs_review   := false;
    new.price_legacy_old_syp := null;
    return new;
  end if;

  -- UPDATE by a non-admin owner
  if new.status is distinct from old.status and new.status in ('active', 'rejected') then
    raise exception 'only admins can set status to %', new.status using errcode = '42501';
  end if;
  new.user_id              := old.user_id;
  new.views                := old.views;
  new.view_count           := old.view_count;
  new.reject_reason        := old.reject_reason;
  new.created_at           := old.created_at;
  new.price_needs_review   := old.price_needs_review;
  new.price_legacy_old_syp := old.price_legacy_old_syp;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 7. P1-08 non-blocking price check for the add/edit listing form.
--    Compares with active listings of the same make + model (year ±2) in the
--    same currency. Returns only a verdict, never individual prices.
--    'insufficient' = fewer than 5 listings to compare.
-- -----------------------------------------------------------------------------
create or replace function public.check_listing_price(
  p_make text, p_model text, p_year int, p_price bigint, p_currency text
) returns text
language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare
  v_n   int;
  v_avg numeric;
begin
  if p_price is null or p_price <= 0 or p_make is null or p_model is null or p_year is null then
    return 'insufficient';
  end if;

  select count(*), avg(price) into v_n, v_avg
    from public.listings
   where status = 'active'
     and not price_needs_review
     and price_currency = p_currency
     and lower(make) = lower(trim(p_make))
     and lower(model) = lower(trim(p_model))
     and year between p_year - 2 and p_year + 2;

  if v_n < 5 or v_avg is null or v_avg <= 0 then
    return 'insufficient';
  end if;
  if p_price < 0.4 * v_avg or p_price > 2.5 * v_avg then
    return 'far';
  end if;
  return 'ok';
end $$;

revoke execute on function public.check_listing_price(text, text, int, bigint, text) from public;
grant execute on function public.check_listing_price(text, text, int, bigint, text) to authenticated;

commit;

-- =============================================================================
-- Rollback (manual; restores old-SYP prices from the legacy column):
--   begin;
--   drop function if exists public.check_listing_price(text, text, int, bigint, text);
--   -- re-run the listings_guard definition from migration 14
--   update public.listings set price = price_legacy_old_syp where price_legacy_old_syp is not null;
--   update public.wallet_transactions set amount = amount * 100 where currency = 'SYP';
--   alter table public.wallet_transactions drop column if exists currency;
--   delete from public.system_settings where key = 'new_syp_per_usd';
--   drop index if exists idx_listings_price, idx_listings_needs_review;
--   alter table public.listings
--     drop column if exists price_currency, drop column if exists price_legacy_old_syp,
--     drop column if exists price_needs_review, drop column if exists customs_status,
--     drop column if exists plate_type, drop column if exists plate_governorate,
--     drop column if exists paint_status, drop column if exists painted_parts,
--     drop column if exists owners_count, drop column if exists accident_history,
--     drop column if exists is_negotiable, drop column if exists accepts_swap,
--     drop column if exists body_type, drop column if exists condition;
--   alter table public.listings alter column price type integer;
--   commit;
-- Note: the rollback drops the market fields data entered after this migration.
-- =============================================================================
