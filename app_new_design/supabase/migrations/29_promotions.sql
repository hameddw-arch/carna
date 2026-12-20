-- =============================================================================
-- 29: Paid promotions — data layer (Phase 2, P2-01)
--
-- Decision 2026-12-20: a new `promotions` table replaces `ad_packages` and
-- `featured_listings` (both legacy, unused by the frontend; featured_listings
-- is empty). The old tables stay as they are (no data deletion), only marked
-- deprecated. All money is in new SYP (migration 27), so prices are price_syp,
-- set by the admin; the starting values are placeholders (spec's USD price
-- divided by 100, the same factor migration 27 used for plans).
--
--   1. listings.bumped_at (server-owned) + listings.sort_at, a generated column
--      = coalesce(bumped_at, created_at), so the default order puts bumped
--      listings back on top. listings_guard pins bumped_at for client writes.
--   2. promotion_prices: one row per promotion type, price_syp + duration_days,
--      readable by everyone, changed only through admin_update_promotion_price().
--   3. promotions: one row per purchase. Clients can read their own rows;
--      every write goes through SECURITY DEFINER functions.
--   4. ad_events + ad_stats_daily (a security_invoker view, no cron needed).
--      Events are written only through log_ad_event().
--   5. purchase_promotion(): pays from the wallet for a listing promotion
--      (bump | urgent | pinned). Banner types come with their own review flow.
--   6. listing_promotion_flags(): public read of which active listings carry an
--      active «urgent» / «pinned» promotion (for the cards).
--
-- No existing data changes. Safe to apply before the frontend.
-- =============================================================================
begin;

-- 1. listings: bump support ----------------------------------------------------
alter table public.listings add column if not exists bumped_at timestamptz;
alter table public.listings add column if not exists sort_at timestamptz
  generated always as (coalesce(bumped_at, created_at)) stored;
create index if not exists listings_active_sort_at_idx
  on public.listings (sort_at desc) where status = 'active';

-- Same guard as migration 28, plus bumped_at pinned and sort_at left out of the
-- "content changed" check (generated columns are null inside BEFORE triggers).
create or replace function public.listings_guard()
returns trigger
language plpgsql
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
    new.inspected_at         := null;
    new.bumped_at            := null;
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
  new.inspected_at         := old.inspected_at;
  new.bumped_at            := old.bumped_at;

  -- An edited active listing goes back to review (migration 28).
  if old.status = 'active' and new.status = 'active'
     and (to_jsonb(new) - array['status', 'views', 'view_count', 'sort_at'])
         is distinct from (to_jsonb(old) - array['status', 'views', 'view_count', 'sort_at']) then
    new.status := 'pending';
  end if;
  return new;
end $$;

-- 2. Prices -------------------------------------------------------------------
create table if not exists public.promotion_prices (
  type           text primary key check (type in ('bump', 'urgent', 'pinned', 'native', 'home_banner',
                                                  'targeted_banner', 'inspection_priority', 'seasonal_featured')),
  name_ar        text not null,
  description_ar text,
  price_syp      numeric not null check (price_syp >= 0 and price_syp = round(price_syp)),
  duration_days  integer not null check (duration_days between 0 and 365), -- 0 = one-off (bump)
  is_active      boolean not null default true,
  sort_order     integer not null default 0,
  updated_at     timestamptz not null default now()
);
alter table public.promotion_prices enable row level security;
drop policy if exists promotion_prices_read on public.promotion_prices;
create policy promotion_prices_read on public.promotion_prices for select to anon, authenticated using (true);
grant select on public.promotion_prices to anon, authenticated;

insert into public.promotion_prices (type, name_ar, description_ar, price_syp, duration_days, is_active, sort_order) values
  ('bump',                'رفع للأعلى',       'يعود إعلانك إلى أول النتائج كأنه نُشر الآن',          100,   0,  true,  10),
  ('urgent',              'شارة مستعجل',      'شارة «مستعجل» على إعلانك لمدة 7 أيام',               200,   7,  true,  20),
  ('pinned',              'تثبيت مميز',       'إعلانك مثبّت في أعلى النتائج لمدة 7 أيام',            300,   7,  true,  30),
  ('home_banner',         'بانر الرئيسية',    'بانر في الصفحة الرئيسية لمدة 30 يوماً',              10000, 30, true,  40),
  ('targeted_banner',     'بانر موجّه',       'بانر في صفحات السيارات حسب الماركة أو المحافظة',      3000,  30, true,  50),
  ('native',              'إعلان ضمن النتائج', 'بطاقة «ممول» داخل نتائج البحث',                      0,     30, false, 60),
  ('inspection_priority', 'أولوية الفحص',     'ورشتك أولاً في «اطلب فحص السيارة» بمحافظتك',          0,     30, false, 70),
  ('seasonal_featured',   'ظهور موسمي',       'ظهور مميز في المواسم',                                0,     30, false, 80)
on conflict (type) do nothing;

-- 3. Promotions -----------------------------------------------------------------
create table if not exists public.promotions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.users(id),
  type             text not null references public.promotion_prices(type),
  listing_id       uuid references public.listings(id) on delete set null,
  service_id       uuid references public.services(id) on delete set null,
  rental_office_id uuid, -- Phase 3
  creative_url     text,
  headline_ar      text check (headline_ar is null or length(headline_ar) <= 120),
  link_url         text check (link_url is null or length(link_url) <= 500),
  targeting        jsonb not null default '{}'::jsonb, -- {governorates:[], makes:[], pages:[]}
  starts_at        timestamptz not null default now(),
  ends_at          timestamptz not null,
  status           text not null default 'pending_review'
                     check (status in ('active', 'paused', 'ended', 'rejected', 'pending_review')),
  price_syp        numeric not null check (price_syp >= 0),
  reject_reason    text,
  reviewed_by      uuid references public.users(id),
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists promotions_user_idx on public.promotions (user_id, created_at desc);
create index if not exists promotions_listing_idx on public.promotions (listing_id) where listing_id is not null;
create index if not exists promotions_live_idx on public.promotions (type, ends_at) where status = 'active';

alter table public.promotions enable row level security;
drop policy if exists promotions_read_own_or_admin on public.promotions;
create policy promotions_read_own_or_admin on public.promotions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
grant select on public.promotions to authenticated;

comment on table public.ad_packages is 'Deprecated (migration 29): replaced by promotion_prices. Kept, not read.';
comment on table public.featured_listings is 'Deprecated (migration 29): replaced by promotions. Kept, not read.';

-- 4. Events and daily stats -------------------------------------------------------
create table if not exists public.ad_events (
  id           bigint generated always as identity primary key,
  promotion_id uuid not null references public.promotions(id),
  event        text not null check (event in ('impression', 'click', 'call', 'whatsapp')),
  page         text check (page is null or length(page) <= 60),
  governorate  text check (governorate is null or length(governorate) <= 60),
  created_at   timestamptz not null default now()
);
create index if not exists ad_events_promotion_idx on public.ad_events (promotion_id, created_at);

alter table public.ad_events enable row level security;
drop policy if exists ad_events_read_owner_or_admin on public.ad_events;
create policy ad_events_read_owner_or_admin on public.ad_events for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.promotions p where p.id = ad_events.promotion_id and p.user_id = auth.uid()));
grant select on public.ad_events to authenticated;

create or replace view public.ad_stats_daily with (security_invoker = true) as
  select promotion_id,
         (created_at at time zone 'Asia/Damascus')::date as day,
         count(*) filter (where event = 'impression') as impressions,
         count(*) filter (where event = 'click')      as clicks,
         count(*) filter (where event = 'call')       as calls,
         count(*) filter (where event = 'whatsapp')   as whatsapp
    from public.ad_events
   group by 1, 2;
revoke all on public.ad_stats_daily from public, anon;
grant select on public.ad_stats_daily to authenticated;

create or replace function public.log_ad_event(p_promotion_id uuid, p_event text,
                                               p_page text default null, p_governorate text default null)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if p_event not in ('impression', 'click', 'call', 'whatsapp') then
    raise exception 'INVALID_EVENT' using errcode = 'P0001';
  end if;
  -- Only live promotions count; anything else is ignored silently.
  if not exists (select 1 from public.promotions
                  where id = p_promotion_id and status = 'active'
                    and starts_at <= now() and ends_at > now()) then
    return;
  end if;
  insert into public.ad_events (promotion_id, event, page, governorate)
  values (p_promotion_id, p_event, left(p_page, 60), left(p_governorate, 60));
end $$;
revoke execute on function public.log_ad_event(uuid, text, text, text) from public;
grant execute on function public.log_ad_event(uuid, text, text, text) to anon, authenticated;

-- 5. Buying a listing promotion ------------------------------------------------------
create or replace function public.purchase_promotion(p_type text, p_listing_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_price   public.promotion_prices%rowtype;
  v_listing public.listings%rowtype;
  v_balance numeric;
  v_current public.promotions%rowtype;
  v_id      uuid;
  v_ends    timestamptz;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_type not in ('bump', 'urgent', 'pinned') then
    raise exception 'TYPE_NOT_SUPPORTED' using errcode = 'P0001';
  end if;

  select * into v_price from public.promotion_prices where type = p_type and is_active;
  if not found then raise exception 'PRICE_NOT_FOUND' using errcode = 'P0002'; end if;

  select * into v_listing from public.listings where id = p_listing_id and user_id = auth.uid() for update;
  if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
  if v_listing.status is distinct from 'active' then
    raise exception 'LISTING_NOT_ACTIVE' using errcode = 'P0001';
  end if;
  -- A second bump within a day would only waste money.
  if p_type = 'bump' and v_listing.bumped_at > now() - interval '24 hours' then
    raise exception 'BUMP_TOO_SOON' using errcode = 'P0001',
      detail = json_build_object('next_at', v_listing.bumped_at + interval '24 hours')::text;
  end if;

  -- lock wallet and charge (SYP)
  select wallet_balance into v_balance from public.users where id = auth.uid() for update;
  if v_price.price_syp > 0 then
    if v_balance < v_price.price_syp then
      raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001',
        detail = json_build_object('shortfall', v_price.price_syp - v_balance)::text;
    end if;
    update public.users set wallet_balance = wallet_balance - v_price.price_syp
     where id = auth.uid() returning wallet_balance into v_balance;
    insert into public.wallet_transactions (user_id, amount, type, method, ref, currency)
    values (auth.uid(), v_price.price_syp, 'debit', 'wallet', format('promotion:%s:%s', p_type, p_listing_id), 'SYP');
  end if;

  if p_type = 'bump' then
    update public.listings set bumped_at = now() where id = p_listing_id;
    insert into public.promotions (user_id, type, listing_id, starts_at, ends_at, status, price_syp)
    values (auth.uid(), 'bump', p_listing_id, now(), now(), 'ended', v_price.price_syp)
    returning id, ends_at into v_id, v_ends;
  else
    -- Buying again while one is running extends it.
    select * into v_current from public.promotions
     where listing_id = p_listing_id and type = p_type and status = 'active' and ends_at > now()
     order by ends_at desc limit 1 for update;
    if found then
      v_ends := v_current.ends_at + make_interval(days => v_price.duration_days);
      update public.promotions set ends_at = v_ends, price_syp = price_syp + v_price.price_syp
       where id = v_current.id;
      v_id := v_current.id;
    else
      insert into public.promotions (user_id, type, listing_id, starts_at, ends_at, status, price_syp)
      values (auth.uid(), p_type, p_listing_id, now(), now() + make_interval(days => v_price.duration_days),
              'active', v_price.price_syp)
      returning id, ends_at into v_id, v_ends;
    end if;
  end if;

  return jsonb_build_object('balance', v_balance, 'promotion_id', v_id, 'ends_at', v_ends);
end $$;
revoke execute on function public.purchase_promotion(text, uuid) from public, anon;
grant execute on function public.purchase_promotion(text, uuid) to authenticated;

-- 6. Public badges ---------------------------------------------------------------------
create or replace function public.listing_promotion_flags(p_ids uuid[])
returns table (listing_id uuid, urgent boolean, pinned boolean)
language sql stable security definer
set search_path = public, pg_temp as $$
  select p.listing_id,
         bool_or(p.type = 'urgent') as urgent,
         bool_or(p.type = 'pinned') as pinned
    from public.promotions p
    join public.listings l on l.id = p.listing_id and l.status = 'active'
   where p.listing_id = any (p_ids[1:200])
     and p.type in ('urgent', 'pinned')
     and p.status = 'active' and p.starts_at <= now() and p.ends_at > now()
   group by p.listing_id
$$;
revoke execute on function public.listing_promotion_flags(uuid[]) from public;
grant execute on function public.listing_promotion_flags(uuid[]) to anon, authenticated;

-- 7. Admin sets promotion prices ----------------------------------------------------------
create or replace function public.admin_update_promotion_price(p_type text, p_price_syp numeric,
                                                               p_duration_days integer, p_is_active boolean)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_row public.promotion_prices%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_price_syp is null or p_price_syp < 0 or p_price_syp > 1000000000 or p_price_syp <> round(p_price_syp) then
    raise exception 'INVALID_PRICE' using errcode = 'P0001';
  end if;
  if p_duration_days is null or p_duration_days < 0 or p_duration_days > 365
     or (p_type = 'bump') <> (p_duration_days = 0) then
    raise exception 'INVALID_DURATION' using errcode = 'P0001';
  end if;

  update public.promotion_prices
     set price_syp = p_price_syp, duration_days = p_duration_days,
         is_active = coalesce(p_is_active, is_active), updated_at = now()
   where type = p_type
  returning * into v_row;
  if not found then raise exception 'TYPE_NOT_FOUND' using errcode = 'P0002'; end if;
  return to_jsonb(v_row);
end $$;
revoke execute on function public.admin_update_promotion_price(text, numeric, integer, boolean) from public, anon;
grant execute on function public.admin_update_promotion_price(text, numeric, integer, boolean) to authenticated;

commit;

-- =============================================================================
-- Rollback (manual):
--   begin;
--   drop function if exists public.admin_update_promotion_price(text, numeric, integer, boolean);
--   drop function if exists public.listing_promotion_flags(uuid[]);
--   drop function if exists public.purchase_promotion(text, uuid);
--   drop function if exists public.log_ad_event(uuid, text, text, text);
--   drop view if exists public.ad_stats_daily;
--   drop table if exists public.ad_events;      -- only while it holds no real data
--   drop table if exists public.promotions;     -- only while it holds no real data
--   drop table if exists public.promotion_prices;
--   comment on table public.ad_packages is null;
--   comment on table public.featured_listings is null;
--   -- re-run listings_guard from 28_edit_active_listing_review.sql, then:
--   drop index if exists public.listings_active_sort_at_idx;
--   alter table public.listings drop column if exists sort_at;
--   alter table public.listings drop column if exists bumped_at;
--   commit;
--   Money already charged by purchase_promotion stays in wallet_transactions.
-- =============================================================================
