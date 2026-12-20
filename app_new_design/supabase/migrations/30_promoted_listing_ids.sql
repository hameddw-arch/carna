-- =============================================================================
-- 30_promoted_listing_ids.sql  (P2-03, decision 2026-12-20)
--
-- 1. live_promoted_listing_ids(type, limit): the active listings that carry a
--    live «urgent» or «pinned» promotion, newest promotion first. Anonymous
--    visitors cannot read `promotions` (RLS: owner or admin), so the home page
--    «سيارات... على السريع» section and the pinned-first browse block use this.
--    Returns ids only; the listing rows are read through the normal RLS path.
-- 2. The «مستعجل» badge used to come from the «عاجل» tag. Any active listing
--    that still carries that tag gets a free 7-day «urgent» promotion
--    (price_syp = 0), once. The tag rows are kept (no data deletion).
--    On 2026-12-20 neither staging nor production had such a listing, so this
--    is a no-op there; it is here for any that appear before this is applied.
--
-- Requires migration 29. Safe to apply before the frontend.
--
-- Rollback:
--   drop function if exists public.live_promoted_listing_ids(text, integer);
--   -- converted rows, if any, can be found with:
--   --   select * from public.promotions where type = 'urgent' and price_syp = 0
--   --     and headline_ar = 'tag:عاجل';
-- =============================================================================
begin;

create or replace function public.live_promoted_listing_ids(p_type text, p_limit integer default 50)
returns setof uuid
language sql stable security definer
set search_path = public, pg_temp as $$
  select p.listing_id
    from public.promotions p
    join public.listings l on l.id = p.listing_id and l.status = 'active'
   where p.type = p_type
     and p_type in ('urgent', 'pinned')
     and p.status = 'active' and p.starts_at <= now() and p.ends_at > now()
   group by p.listing_id
   order by max(p.starts_at) desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.live_promoted_listing_ids(text, integer) from public;
grant execute on function public.live_promoted_listing_ids(text, integer) to anon, authenticated;

-- 2. «عاجل» tag -> free 7-day urgent promotion (once per listing).
insert into public.promotions (user_id, type, listing_id, headline_ar, starts_at, ends_at, status, price_syp)
select l.user_id, 'urgent', l.id, 'tag:عاجل', now(), now() + interval '7 days', 'active', 0
  from public.listings l
 where l.status = 'active'
   and exists (select 1 from public.listing_tags t where t.listing_id = l.id and t.tag in ('عاجل', '#عاجل'))
   and not exists (select 1 from public.promotions p where p.listing_id = l.id and p.type = 'urgent');

commit;
