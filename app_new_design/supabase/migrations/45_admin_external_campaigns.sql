-- =============================================================================
-- 45: banner campaigns for external advertisers, created by the admin
--
-- A car wash or a parts shop agrees with the team on price and period, pays
-- offline (as with wallet top-ups), and the admin publishes its banner from
-- the panel. Nothing is charged to any wallet here.
--
--   1. promotions gains advertiser_name, advertiser_phone and created_by_admin.
--      user_id stays NOT NULL: it holds the admin who created the campaign.
--   2. admin_create_campaign(...)      admin only; inserts an active banner
--      (home_banner or targeted_banner), already reviewed by that admin.
--   3. admin_set_campaign_status(...)  admin only; pause, resume or end a
--      campaign the admin created. User-paid campaigns are not touched here,
--      because pausing them would need a refund rule.
--   4. admin_campaign_stats(ids)       admin only; impressions and clicks per
--      campaign, counted on the server.
--
-- pick_promotion() and log_ad_event() are unchanged: these rows are ordinary
-- active banners for them. No existing data changes.
--
-- Rollback:
--   drop function if exists public.admin_campaign_stats(uuid[]);
--   drop function if exists public.admin_set_campaign_status(uuid, text);
--   drop function if exists public.admin_create_campaign(text, text, text, text, text[], text[], text[], timestamptz, integer, numeric, text, text);
--   alter table public.promotions drop constraint if exists promotions_advertiser_name_check;
--   alter table public.promotions drop constraint if exists promotions_advertiser_phone_check;
--   alter table public.promotions drop column if exists created_by_admin;
--   alter table public.promotions drop column if exists advertiser_phone;
--   alter table public.promotions drop column if exists advertiser_name;
-- =============================================================================
begin;

-- 1. Columns ---------------------------------------------------------------------
alter table public.promotions
  add column if not exists advertiser_name  text,
  add column if not exists advertiser_phone text,
  add column if not exists created_by_admin boolean not null default false;

alter table public.promotions drop constraint if exists promotions_advertiser_name_check;
alter table public.promotions add constraint promotions_advertiser_name_check
  check (advertiser_name is null or char_length(advertiser_name) between 2 and 80);
alter table public.promotions drop constraint if exists promotions_advertiser_phone_check;
alter table public.promotions add constraint promotions_advertiser_phone_check
  check (advertiser_phone is null or advertiser_phone ~ '^\+?[0-9]{7,15}$');

-- 2. Create ---------------------------------------------------------------------------
create or replace function public.admin_create_campaign(
  p_type             text,
  p_creative_url     text,
  p_headline         text,
  p_link_url         text,
  p_pages            text[],
  p_governorates     text[],
  p_makes            text[],
  p_starts_at        timestamptz,
  p_days             integer,
  p_price_syp        numeric,
  p_advertiser_name  text,
  p_advertiser_phone text
)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_creative text := nullif(trim(coalesce(p_creative_url, '')), '');
  v_headline text := nullif(trim(coalesce(p_headline, '')), '');
  v_link     text := nullif(trim(coalesce(p_link_url, '')), '');
  v_name     text := nullif(trim(coalesce(p_advertiser_name, '')), '');
  v_phone    text := nullif(regexp_replace(coalesce(p_advertiser_phone, ''), '[\s-]', '', 'g'), '');
  v_pages    text[] := coalesce(p_pages, '{}');
  v_govs     text[] := coalesce(p_governorates, '{}');
  v_makes    text[] := coalesce(p_makes, '{}');
  v_start    timestamptz := coalesce(p_starts_at, now());
  v_allowed  text[];
  v_target   jsonb := '{}'::jsonb;
  v_id       uuid;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  if p_type not in ('home_banner', 'targeted_banner') then
    raise exception 'INVALID_TYPE' using errcode = 'P0001';
  end if;
  if v_creative is not null and (v_creative !~ '^https://[^\s<>"'']+$' or length(v_creative) > 500) then
    raise exception 'INVALID_CREATIVE' using errcode = 'P0001';
  end if;
  if v_headline is not null and char_length(v_headline) > 120 then
    raise exception 'INVALID_HEADLINE' using errcode = 'P0001';
  end if;
  if v_creative is null and v_headline is null then
    raise exception 'EMPTY_CAMPAIGN' using errcode = 'P0001';
  end if;
  if v_link is not null and (v_link !~ '^(https://[^\s<>"'']+|/[^/\s][^\s]*)$' or length(v_link) > 500) then
    raise exception 'INVALID_LINK' using errcode = 'P0001';
  end if;

  v_allowed := case p_type when 'home_banner' then array['home_banner', 'rent_home_banner']
                           else array['car_detail_targeted', 'workshops_top'] end;
  if not (v_pages <@ v_allowed) then
    raise exception 'INVALID_PAGES' using errcode = 'P0001';
  end if;
  if cardinality(v_govs) > 20 or exists (select 1 from unnest(v_govs) g where char_length(trim(g)) not between 1 and 40) then
    raise exception 'INVALID_GOVERNORATES' using errcode = 'P0001';
  end if;
  if cardinality(v_makes) > 20 or exists (select 1 from unnest(v_makes) m where char_length(trim(m)) not between 1 and 40) then
    raise exception 'INVALID_MAKES' using errcode = 'P0001';
  end if;

  if v_start < now() - interval '1 day' or v_start > now() + interval '90 days' then
    raise exception 'INVALID_START' using errcode = 'P0001';
  end if;
  if p_days is null or p_days not between 1 and 365 then
    raise exception 'INVALID_DAYS' using errcode = 'P0001';
  end if;
  if p_price_syp is null or p_price_syp < 0 or p_price_syp <> round(p_price_syp) or p_price_syp > 1000000000000 then
    raise exception 'INVALID_PRICE' using errcode = 'P0001';
  end if;
  if v_name is null or char_length(v_name) not between 2 and 80 then
    raise exception 'INVALID_ADVERTISER' using errcode = 'P0001';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9]{7,15}$' then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
  end if;

  if cardinality(v_pages) > 0 then v_target := v_target || jsonb_build_object('pages', to_jsonb(v_pages)); end if;
  if cardinality(v_govs)  > 0 then
    v_target := v_target || jsonb_build_object('governorates', to_jsonb(array(select trim(g) from unnest(v_govs) g)));
  end if;
  if cardinality(v_makes) > 0 then
    v_target := v_target || jsonb_build_object('makes', to_jsonb(array(select trim(m) from unnest(v_makes) m)));
  end if;

  insert into public.promotions (user_id, type, creative_url, headline_ar, link_url, targeting,
                                 starts_at, ends_at, status, price_syp, reviewed_by, reviewed_at,
                                 advertiser_name, advertiser_phone, created_by_admin)
  values (auth.uid(), p_type, v_creative, v_headline, v_link, v_target,
          v_start, v_start + make_interval(days => p_days), 'active', p_price_syp, auth.uid(), now(),
          v_name, v_phone, true)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.admin_create_campaign(text, text, text, text, text[], text[], text[], timestamptz, integer, numeric, text, text) from public, anon;
grant execute on function public.admin_create_campaign(text, text, text, text, text[], text[], text[], timestamptz, integer, numeric, text, text) to authenticated;

-- 3. Pause / resume / end -------------------------------------------------------------
create or replace function public.admin_set_campaign_status(p_id uuid, p_status text)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_row public.promotions%rowtype;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status not in ('active', 'paused', 'ended') then
    raise exception 'INVALID_STATUS' using errcode = 'P0001';
  end if;

  select * into v_row from public.promotions where id = p_id for update;
  if not found or not v_row.created_by_admin or v_row.status not in ('active', 'paused') then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_status = 'active' and v_row.ends_at <= now() then
    raise exception 'EXPIRED' using errcode = 'P0001';
  end if;

  update public.promotions
     set status  = p_status,
         ends_at = case when p_status = 'ended' then least(ends_at, now()) else ends_at end
   where id = p_id
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'ends_at', v_row.ends_at);
end $$;
revoke execute on function public.admin_set_campaign_status(uuid, text) from public, anon;
grant execute on function public.admin_set_campaign_status(uuid, text) to authenticated;

-- 4. Stats ----------------------------------------------------------------------------
create or replace function public.admin_campaign_stats(p_ids uuid[])
returns table (promotion_id uuid, impressions bigint, clicks bigint)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 200 then raise exception 'TOO_MANY' using errcode = 'P0001'; end if;
  return query
    select e.promotion_id,
           count(*) filter (where e.event = 'impression'),
           count(*) filter (where e.event = 'click')
      from public.ad_events e
     where e.promotion_id = any(p_ids)
     group by e.promotion_id;
end $$;
revoke execute on function public.admin_campaign_stats(uuid[]) from public, anon;
grant execute on function public.admin_campaign_stats(uuid[]) to authenticated;

commit;
