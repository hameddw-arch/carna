-- =============================================================================
-- 43: rental offices buy their own campaigns from the dashboard
--
--   1. purchase_rental_promotion(p_type, p_rental_car_id):
--        native            -> «سيارة ممولة» in /rent results; p_rental_car_id is an
--                             active car of the caller's office.
--        seasonal_featured -> «مكتب مميز» on /rent and /rent/expats; the caller's
--                             own office (p_rental_car_id is ignored).
--      The caller's office must be approved. The price is the admin's current
--      price in promotion_prices (active, > 0, with a duration), charged in SYP
--      from the wallet under a row lock. No new content is uploaded (the car and
--      office pages are already public and approved), so the campaign is live at
--      once, like «مستعجل» and «مميز». Buying again while one runs extends it.
--      Targeting stays empty: the campaign shows in every governorate.
--   2. renew_promotion() learns rental campaigns: a rental «native» checks its
--      car (active, approved office) instead of a listing, «seasonal_featured»
--      checks its office, and a renewed copy keeps rental_car_id.
--
-- Money and eligibility are checked here only. No existing data changes.
--
-- Rollback:
--   drop function if exists public.purchase_rental_promotion(text, uuid);
--   -- then re-run supabase/migrations/32_renew_promotion.sql
-- =============================================================================
begin;

-- 1. Buying a rental campaign -------------------------------------------------------
create or replace function public.purchase_rental_promotion(p_type text, p_rental_car_id uuid default null)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_price   public.promotion_prices%rowtype;
  v_office  public.rental_offices%rowtype;
  v_car_id  uuid;
  v_balance numeric;
  v_current public.promotions%rowtype;
  v_id      uuid;
  v_ends    timestamptz;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_type not in ('native', 'seasonal_featured') then
    raise exception 'TYPE_NOT_SUPPORTED' using errcode = 'P0001';
  end if;

  select * into v_price from public.promotion_prices
   where type = p_type and is_active and price_syp > 0 and duration_days > 0;
  if not found then raise exception 'PRICE_NOT_FOUND' using errcode = 'P0002'; end if;

  select * into v_office from public.rental_offices where owner_user_id = auth.uid() for update;
  if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
  if v_office.status is distinct from 'approved' then
    raise exception 'OFFICE_NOT_APPROVED' using errcode = 'P0001';
  end if;

  if p_type = 'native' then
    select id into v_car_id from public.rental_cars
     where id = p_rental_car_id and office_id = v_office.id for update;
    if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
    if not exists (select 1 from public.rental_cars where id = v_car_id and is_active) then
      raise exception 'CAR_NOT_ACTIVE' using errcode = 'P0001';
    end if;
  end if;

  -- lock wallet and charge (SYP)
  select wallet_balance into v_balance from public.users where id = auth.uid() for update;
  if v_balance < v_price.price_syp then
    raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001',
      detail = json_build_object('shortfall', v_price.price_syp - v_balance)::text;
  end if;
  update public.users set wallet_balance = wallet_balance - v_price.price_syp
   where id = auth.uid() returning wallet_balance into v_balance;
  insert into public.wallet_transactions (user_id, amount, type, method, ref, currency)
  values (auth.uid(), v_price.price_syp, 'debit', 'wallet',
          format('promotion:%s:%s', p_type, coalesce(v_car_id, v_office.id)), 'SYP');

  -- Buying again while one is running extends it.
  select * into v_current from public.promotions
   where user_id = auth.uid() and type = p_type and status = 'active' and ends_at > now()
     and case when p_type = 'native' then rental_car_id = v_car_id
              else rental_office_id = v_office.id and rental_car_id is null end
   order by ends_at desc limit 1 for update;
  if found then
    v_ends := v_current.ends_at + make_interval(days => v_price.duration_days);
    update public.promotions set ends_at = v_ends, price_syp = price_syp + v_price.price_syp
     where id = v_current.id;
    v_id := v_current.id;
  else
    insert into public.promotions (user_id, type, rental_car_id, rental_office_id, starts_at, ends_at, status, price_syp)
    values (auth.uid(), p_type, v_car_id, case when p_type = 'seasonal_featured' then v_office.id end,
            now(), now() + make_interval(days => v_price.duration_days), 'active', v_price.price_syp)
    returning id, ends_at into v_id, v_ends;
  end if;

  return jsonb_build_object('balance', v_balance, 'promotion_id', v_id, 'ends_at', v_ends);
end $$;
revoke execute on function public.purchase_rental_promotion(text, uuid) from public, anon;
grant execute on function public.purchase_rental_promotion(text, uuid) to authenticated;

-- 2. Renewal knows rental campaigns ---------------------------------------------------
create or replace function public.renew_promotion(p_promotion_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_promo   public.promotions%rowtype;
  v_price   public.promotion_prices%rowtype;
  v_balance numeric;
  v_id      uuid;
  v_ends    timestamptz;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;

  select * into v_promo from public.promotions
   where id = p_promotion_id and user_id = auth.uid() for update;
  if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
  if v_promo.type = 'bump' then raise exception 'TYPE_NOT_SUPPORTED' using errcode = 'P0001'; end if;
  if v_promo.status in ('rejected', 'pending_review') then
    raise exception 'NOT_RENEWABLE' using errcode = 'P0001';
  end if;

  select * into v_price from public.promotion_prices
   where type = v_promo.type and is_active and price_syp > 0 and duration_days > 0;
  if not found then raise exception 'PRICE_NOT_FOUND' using errcode = 'P0002'; end if;

  if v_promo.rental_car_id is not null then
    if not exists (select 1 from public.rental_cars c join public.rental_offices o on o.id = c.office_id
                    where c.id = v_promo.rental_car_id and c.is_active and o.status = 'approved') then
      raise exception 'CAR_NOT_ACTIVE' using errcode = 'P0001';
    end if;
  elsif v_promo.type = 'seasonal_featured' and v_promo.rental_office_id is not null then
    if not exists (select 1 from public.rental_offices where id = v_promo.rental_office_id and status = 'approved') then
      raise exception 'OFFICE_NOT_APPROVED' using errcode = 'P0001';
    end if;
  elsif v_promo.type in ('urgent', 'pinned', 'native') and not exists (
       select 1 from public.listings where id = v_promo.listing_id and status = 'active') then
    raise exception 'LISTING_NOT_ACTIVE' using errcode = 'P0001';
  end if;
  if v_promo.type = 'inspection_priority' and not exists (
       select 1 from public.services where id = v_promo.service_id and status = 'active') then
    raise exception 'SERVICE_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  select wallet_balance into v_balance from public.users where id = auth.uid() for update;
  if v_balance < v_price.price_syp then
    raise exception 'INSUFFICIENT_FUNDS' using errcode = 'P0001',
      detail = json_build_object('shortfall', v_price.price_syp - v_balance)::text;
  end if;
  update public.users set wallet_balance = wallet_balance - v_price.price_syp
   where id = auth.uid() returning wallet_balance into v_balance;
  insert into public.wallet_transactions (user_id, amount, type, method, ref, currency)
  values (auth.uid(), v_price.price_syp, 'debit', 'wallet', format('promotion:renew:%s', v_promo.id), 'SYP');

  if v_promo.status in ('active', 'paused') and v_promo.ends_at > now() then
    v_ends := v_promo.ends_at + make_interval(days => v_price.duration_days);
    update public.promotions set ends_at = v_ends, price_syp = price_syp + v_price.price_syp
     where id = v_promo.id;
    v_id := v_promo.id;
  else
    insert into public.promotions (user_id, type, listing_id, service_id, rental_office_id, rental_car_id, creative_url,
                                   headline_ar, link_url, targeting, starts_at, ends_at, status, price_syp,
                                   reviewed_by, reviewed_at)
    values (auth.uid(), v_promo.type, v_promo.listing_id, v_promo.service_id, v_promo.rental_office_id, v_promo.rental_car_id,
            v_promo.creative_url, v_promo.headline_ar, v_promo.link_url, v_promo.targeting,
            now(), now() + make_interval(days => v_price.duration_days), 'active', v_price.price_syp,
            v_promo.reviewed_by, v_promo.reviewed_at)
    returning id, ends_at into v_id, v_ends;
  end if;

  return jsonb_build_object('balance', v_balance, 'promotion_id', v_id, 'ends_at', v_ends);
end $$;
revoke execute on function public.renew_promotion(uuid) from public, anon;
grant execute on function public.renew_promotion(uuid) to authenticated;

commit;
