-- 41_rental_table_grants.sql
-- Fix for 37: explicit table privileges for the rental tables.
--
-- 37 relied on Supabase's default privileges (ALL on new tables to anon and
-- authenticated) and only revoked what clients must not do. Staging has those
-- defaults; production does not, so on production anon and authenticated had no
-- privilege at all on the rental tables: /rent showed "permission denied for
-- table rental_cars" and no office could register.
--
-- Here every rental table gets exactly what its RLS policies need, the same on
-- both databases: first revoke all from anon/authenticated, then grant. RLS
-- (37) still decides which rows. No data is changed.
--
-- Rollback (back to "no client access", the production state before this file):
--   revoke all on public.rental_offices, public.rental_office_licenses, public.rental_cars,
--     public.rental_car_images, public.rental_office_services, public.rental_requests,
--     public.rental_reviews from anon, authenticated;

begin;

revoke all on public.rental_offices, public.rental_office_licenses, public.rental_cars,
  public.rental_car_images, public.rental_office_services, public.rental_requests,
  public.rental_reviews from anon, authenticated;

-- Offices: visitors read approved ones (policy); the owner creates and edits.
grant select on public.rental_offices to anon, authenticated;
grant insert, update on public.rental_offices to authenticated;

-- Licence: owner and admin only, never visitors.
grant select, insert, update on public.rental_office_licenses to authenticated;

-- Cars: no delete, a car is paused with is_active.
grant select on public.rental_cars to anon, authenticated;
grant insert, update on public.rental_cars to authenticated;

-- Images and services: the owner may remove them (37).
grant select on public.rental_car_images to anon, authenticated;
grant insert, update, delete on public.rental_car_images to authenticated;
grant select on public.rental_office_services to anon, authenticated;
grant insert, update, delete on public.rental_office_services to authenticated;

-- Requests: read only; written by create_rental_request / set_rental_request_status (39).
grant select on public.rental_requests to authenticated;

-- Reviews: public read, insert by the customer after completion (guard in 37).
grant select on public.rental_reviews to anon, authenticated;
grant insert on public.rental_reviews to authenticated;

commit;
