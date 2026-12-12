-- =============================================================================
-- 16_listing_views.sql — P0-04
-- Single source of truth for listing views: listings.views.
-- view_count is kept (no data removed) but no longer used by the app.
-- =============================================================================

begin;

update public.listings
   set views = greatest(coalesce(views, 0), coalesce(view_count, 0))
 where coalesce(view_count, 0) > coalesce(views, 0);

create or replace function public.increment_listing_views(lid uuid)
returns void language sql security definer
set search_path = public, pg_temp as $$
  update public.listings set views = coalesce(views, 0) + 1
   where id = lid and status = 'active';
$$;

revoke execute on function public.increment_listing_views(uuid) from public;
grant execute on function public.increment_listing_views(uuid) to anon, authenticated;

commit;

-- ROLLBACK (manual): restore the previous body (no search_path, no status filter):
--   create or replace function public.increment_listing_views(lid uuid) returns void
--   language sql security definer as $$ update listings set views = coalesce(views,0)+1 where id = lid; $$;
-- The views backfill is not reverted (view_count still holds the old values).
