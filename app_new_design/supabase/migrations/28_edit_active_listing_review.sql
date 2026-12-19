-- =============================================================================
-- 28: Editing an active listing sends it back to review
--
-- Decision 2026-12-20 (owner): when the owner of an active listing changes it,
-- it goes back to 'pending' and leaves the site until an admin approves it
-- again.
--   1. listings_guard: on UPDATE by a non-admin client, an active listing whose
--      content changed becomes 'pending'. "Content" is every column except
--      status, views and view_count (the guard already pins the other
--      server-owned columns to their old values). Saving with nothing changed,
--      marking as sold, and view counters do not trigger it.
--   2. listing_images: a new trigger does the same when a non-admin client
--      adds, changes or removes a photo of an active listing.
-- Admins and server-side writes (SECURITY DEFINER functions) are not affected.
-- No data changes; safe to apply before or after the frontend.
-- =============================================================================
begin;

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

  -- An edited active listing goes back to review (migration 28).
  if old.status = 'active' and new.status = 'active'
     and (to_jsonb(new) - array['status', 'views', 'view_count'])
         is distinct from (to_jsonb(old) - array['status', 'views', 'view_count']) then
    new.status := 'pending';
  end if;
  return new;
end $$;

-- Photos: a change by the owner sends an active listing back to review.
-- Not SECURITY DEFINER: is_client_write() reads current_user, which would be
-- the function owner there. The photo write already passed
-- listing_images_write (listing owner or admin), and the owner may update
-- their own listing (listings_update_own_or_admin), so this update passes RLS.
create or replace function public.listing_images_review()
returns trigger
language plpgsql
set search_path = public, pg_temp as $$
begin
  if public.is_client_write() and not public.is_admin() then
    update public.listings
       set status = 'pending'
     where id in (new.listing_id, old.listing_id)
       and status = 'active';
  end if;
  return null;
end $$;

revoke execute on function public.listing_images_review() from public, anon, authenticated;

drop trigger if exists trg_listing_images_review on public.listing_images;
create trigger trg_listing_images_review
  after insert or update or delete on public.listing_images
  for each row execute function public.listing_images_review();

commit;

-- =============================================================================
-- Rollback (manual):
--   begin;
--   drop trigger if exists trg_listing_images_review on public.listing_images;
--   drop function if exists public.listing_images_review();
--   -- re-run the listings_guard definition from migration 24
--   commit;
-- Listings already sent back to 'pending' stay pending; an admin approves them.
-- =============================================================================
