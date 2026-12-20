-- =============================================================================
-- 40: rental ad placements (Phase 3, P3-04)
--
--   1. promotions.rental_car_id (new, FK to rental_cars) for a sponsored rental
--      car inside /rent results, and a foreign key on the existing
--      promotions.rental_office_id (added empty in migration 29 for Phase 3).
--   2. pick_promotion() gains four placements and returns rental fields:
--        rent_results_native -> native            (rental_car_id: active car of an approved office)
--        rent_home_banner    -> home_banner       (creative_url or headline_ar; only when
--                                                  targeting.pages lists 'rent_home_banner')
--        rent_featured       -> seasonal_featured (rental_office_id: approved office) on /rent
--        expats_featured     -> seasonal_featured (rental_office_id: approved office) on /rent/expats
--      The existing placements behave exactly as before: results_native still
--      needs an active listing, so a rental «native» row never shows in /browse.
--      Targeting is unchanged: targeting.pages limits a campaign to some
--      placements; governorates match the page's governorate filter.
--      The return type changes, so the function is dropped and created again
--      inside this transaction, with the same grants.
--
-- Campaigns are still created by the team (no browser purchase for these
-- types); seasonal_featured stays disabled in promotion_prices until the admin
-- sets a price. No existing data changes.
--
-- Rollback:
--   drop function if exists public.pick_promotion(text, text, text, integer);
--   -- then re-run supabase/migrations/31_pick_promotion.sql
--   alter table public.promotions drop constraint if exists promotions_rental_office_id_fkey;
--   alter table public.promotions drop column if exists rental_car_id;
-- =============================================================================
begin;

-- 1. Columns ---------------------------------------------------------------------
alter table public.promotions
  add column if not exists rental_car_id uuid references public.rental_cars(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'promotions_rental_office_id_fkey') then
    alter table public.promotions
      add constraint promotions_rental_office_id_fkey
      foreign key (rental_office_id) references public.rental_offices(id) on delete set null;
  end if;
end $$;

create index if not exists promotions_rental_car_idx on public.promotions (rental_car_id) where rental_car_id is not null;
create index if not exists promotions_rental_office_idx on public.promotions (rental_office_id) where rental_office_id is not null;

-- 2. pick_promotion ------------------------------------------------------------------
drop function if exists public.pick_promotion(text, text, text, integer);

create function public.pick_promotion(
  p_placement   text,
  p_governorate text default null,
  p_make        text default null,
  p_limit       integer default 1
)
returns table (
  promotion_id       uuid,
  type               text,
  headline_ar        text,
  creative_url       text,
  link_url           text,
  listing_id         uuid,
  service_id         uuid,
  service_name       text,
  service_city       text,
  service_logo       text,
  rental_car_id      uuid,
  office_id          uuid,
  office_name        text,
  office_slug        text,
  office_governorate text,
  office_logo        text,
  office_verified    boolean
)
language sql stable security definer
set search_path = public, pg_temp as $$
  with t as (
    select case p_placement
             when 'results_native'      then 'native'
             when 'home_banner'         then 'home_banner'
             when 'car_detail_targeted' then 'targeted_banner'
             when 'workshops_top'       then 'targeted_banner'
             when 'inspection_flow'     then 'inspection_priority'
             when 'rent_results_native' then 'native'
             when 'rent_home_banner'    then 'home_banner'
             when 'rent_featured'       then 'seasonal_featured'
             when 'expats_featured'     then 'seasonal_featured'
           end as ptype
  ),
  live as (
    select p.*,
           coalesce(array(select jsonb_array_elements_text(
             case when jsonb_typeof(p.targeting->'governorates') = 'array' then p.targeting->'governorates' else '[]'::jsonb end)), '{}') as govs,
           coalesce(array(select jsonb_array_elements_text(
             case when jsonb_typeof(p.targeting->'makes') = 'array' then p.targeting->'makes' else '[]'::jsonb end)), '{}') as makes,
           coalesce(array(select jsonb_array_elements_text(
             case when jsonb_typeof(p.targeting->'pages') = 'array' then p.targeting->'pages' else '[]'::jsonb end)), '{}') as pages
      from public.promotions p, t
     where p.type = t.ptype
       and p.status = 'active'
       and p.starts_at <= now() and p.ends_at > now()
  )
  select l.id, l.type,
         l.headline_ar,
         l.creative_url,
         case when l.link_url ~ '^(https://|/[^/])' then l.link_url end,
         l.listing_id,
         l.service_id,
         s.name, s.city, s.logo_url,
         rc.id,
         o.id, o.name, o.slug, o.governorate, o.logo_url, o.verified
    from live l
    left join public.listings ls     on ls.id = l.listing_id
    left join public.services s      on s.id  = l.service_id
    left join public.rental_cars rc  on rc.id = l.rental_car_id
    left join public.rental_offices o on o.id = coalesce(rc.office_id, l.rental_office_id)
   -- rent_home_banner is opt-in: a home banner without pages stays on the home page.
   where ((cardinality(l.pages) = 0 and p_placement <> 'rent_home_banner') or p_placement = any(l.pages))
     and case
           when p_placement = 'rent_results_native' then
             coalesce(rc.is_active, false) and o.status = 'approved'
           when p_placement in ('rent_featured', 'expats_featured') then
             l.rental_office_id is not null and o.status = 'approved'
           when l.type = 'native' then ls.status = 'active'
           when l.type = 'inspection_priority' then
             s.status = 'active'
             and p_governorate is not null
             and (case when cardinality(l.govs) > 0 then p_governorate = any(l.govs)
                       else s.city = p_governorate end)
           else (l.creative_url is not null or l.headline_ar is not null)
         end
     and (l.type = 'inspection_priority'
          or (cardinality(l.govs) = 0 and cardinality(l.makes) = 0)
          or (p_governorate is not null and p_governorate = any(l.govs))
          or (p_make is not null and p_make = any(l.makes)))
   order by random()
   limit greatest(1, least(coalesce(p_limit, 1), 4));
$$;

revoke execute on function public.pick_promotion(text, text, text, integer) from public;
grant execute on function public.pick_promotion(text, text, text, integer) to anon, authenticated;

commit;
