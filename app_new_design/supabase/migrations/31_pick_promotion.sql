-- =============================================================================
-- 31: pick_promotion — ad slots (Phase 2, P2-02)
--
-- One public read for every ad slot. It returns only what the slot shows
-- (no user_id, no price), and only live campaigns:
--   status = 'active' and starts_at <= now() < ends_at.
--
-- placement -> promotion type
--   results_native      -> native               (listing_id, the listing must be active)
--   home_banner         -> home_banner          (creative_url or headline_ar)
--   car_detail_targeted -> targeted_banner      (creative_url or headline_ar)
--   workshops_top       -> targeted_banner      (creative_url or headline_ar)
--   inspection_flow     -> inspection_priority  (service_id, the workshop must be active)
--
-- Targeting (promotions.targeting):
--   pages        non-empty -> the placement must be in it.
--   governorates / makes   -> if either list is non-empty, the page's
--                             governorate OR make must match one of them
--                             («يطابق الماركة أو المحافظة»). Both empty: everywhere.
--   inspection_priority with no governorates uses the workshop's own city.
-- Among eligible campaigns the pick is uniformly random (order by random()).
-- link_url is returned only when it is https:// or a site path (/...).
--
-- Rollback: drop function public.pick_promotion(text, text, text, integer);
-- =============================================================================
begin;

create or replace function public.pick_promotion(
  p_placement   text,
  p_governorate text default null,
  p_make        text default null,
  p_limit       integer default 1
)
returns table (
  promotion_id  uuid,
  type          text,
  headline_ar   text,
  creative_url  text,
  link_url      text,
  listing_id    uuid,
  service_id    uuid,
  service_name  text,
  service_city  text,
  service_logo  text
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
         s.name, s.city, s.logo_url
    from live l
    left join public.listings ls on ls.id = l.listing_id
    left join public.services s  on s.id  = l.service_id
   where (cardinality(l.pages) = 0 or p_placement = any(l.pages))
     and case l.type
           when 'native' then ls.status = 'active'
           when 'inspection_priority' then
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
