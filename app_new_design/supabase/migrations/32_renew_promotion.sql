-- =============================================================================
-- 32: renew a campaign from the advertiser dashboard (P2-04)
--
-- renew_promotion(p_promotion_id) charges the wallet the CURRENT admin price
-- of the campaign's type (SYP) and adds one more period:
--   * still running (active or paused, ends_at in the future): ends_at += duration;
--   * ended: a new row copying the campaign's content and targeting, from now.
--     Content was already approved for that row, so the copy goes live at once.
-- Never renewable: bump (one-shot; buy it again from «روّج إعلانك»), rejected
-- or pending_review campaigns, inactive or free prices, and listing campaigns
-- whose listing is no longer active. Owner only; money logic stays here.
--
-- Rollback (manual):
--   drop function if exists public.renew_promotion(uuid);
-- =============================================================================
begin;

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

  if v_promo.type in ('urgent', 'pinned', 'native') and not exists (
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
    insert into public.promotions (user_id, type, listing_id, service_id, rental_office_id, creative_url,
                                   headline_ar, link_url, targeting, starts_at, ends_at, status, price_syp,
                                   reviewed_by, reviewed_at)
    values (auth.uid(), v_promo.type, v_promo.listing_id, v_promo.service_id, v_promo.rental_office_id,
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
