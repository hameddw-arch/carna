-- =============================================================================
-- 14_security_baseline.sql — P0-01
-- Closes the holes listed in AUDIT.md §1 and restores the broken grants (§2).
-- Additive only: no table or row is dropped. Must be deployed together with
-- 15_wallet_rpcs.sql, 16_listing_views.sql and the matching frontend build
-- (see CHANGELOG-carna-v2.md). Rollback notes at the end of the file.
--
-- Design:
--   * public.is_admin() — single source of truth for admin checks.
--   * Column protection is done by BEFORE triggers that run as SECURITY INVOKER
--     and only act when current_user is anon/authenticated, i.e. on direct
--     client writes. Server functions (SECURITY DEFINER, owner postgres) pass
--     through untouched, so RPCs like purchase_plan can change protected columns.
--   * Users' private columns (phone, wallet_balance, is_admin) are readable only
--     by the owner/admin; everyone else reads public.public_profiles.
--
-- Manual step for the owner (not SQL): Supabase Dashboard → Authentication →
-- enable "Leaked Password Protection".
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 0. Helpers and new columns
-- -----------------------------------------------------------------------------
alter table public.users add column if not exists is_banned boolean not null default false;
alter table public.users add column if not exists deactivated_at timestamptz;
alter table public.services add column if not exists reviews_count integer not null default 0;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select coalesce((select u.is_admin from public.users u where u.id = auth.uid()), false)
$$;

-- true when the caller is signed in, not banned and not deactivated
create or replace function public.is_active_user()
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and not u.is_banned and u.deactivated_at is null
  )
$$;

-- true when the statement comes straight from a client role (not from a server function)
create or replace function public.is_client_write()
returns boolean language sql stable
set search_path = public, pg_temp as $$
  select current_user in ('anon', 'authenticated')
$$;

-- -----------------------------------------------------------------------------
-- 1. Strip dangerous table privileges everywhere
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 2. users
-- -----------------------------------------------------------------------------
revoke all on public.users from anon, authenticated;
grant select on public.users to authenticated;
grant update (name, avatar_url) on public.users to authenticated;

drop policy if exists users_insert_own on public.users;
drop policy if exists users_read_own on public.users;
drop policy if exists "anon can insert user" on public.users;
drop policy if exists "anon can read user" on public.users;
drop policy if exists "Public profiles are viewable by everyone." on public.users;
drop policy if exists "Users can update own profile." on public.users;

create policy users_select_own_or_admin on public.users
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy users_update_own on public.users
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Public view: no phone, no wallet, no flags. Runs with the owner's rights on purpose.
create or replace view public.public_profiles as
  select id, name, avatar_url, rating, rating_count, created_at
  from public.users
  where deactivated_at is null and not is_banned;
-- Supabase default privileges grant ALL on new views to anon/authenticated; a simple
-- view is auto-updatable and runs as owner, so strip everything but SELECT.
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

-- Phone of a listing's seller, honouring hide_phone. Owner/admin always see it.
create or replace function public.get_listing_contact(p_listing_id uuid)
returns text language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_phone text; v_hide boolean; v_owner uuid; v_status text;
begin
  select u.phone, coalesce(l.hide_phone, false), l.user_id, l.status
    into v_phone, v_hide, v_owner, v_status
  from public.listings l join public.users u on u.id = l.user_id
  where l.id = p_listing_id;

  if not found then return null; end if;
  if auth.uid() = v_owner or public.is_admin() then return v_phone; end if;
  if v_status <> 'active' or v_hide then return null; end if;
  return v_phone;
end $$;

-- Soft-deactivate own account: hides profile, withdraws active/pending listings.
create or replace function public.deactivate_my_account()
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  update public.users set deactivated_at = now(), verified = false where id = auth.uid();
  update public.listings set status = 'expired'
   where user_id = auth.uid() and status in ('active', 'pending');
end $$;

create or replace function public.admin_set_user_admin(p_user_id uuid, p_value boolean)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_user_id = auth.uid() and not p_value then
    raise exception 'cannot remove your own admin role' using errcode = '42501';
  end if;
  update public.users set is_admin = p_value where id = p_user_id;
end $$;

create or replace function public.admin_set_user_banned(p_user_id uuid, p_value boolean)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot ban yourself' using errcode = '42501'; end if;
  update public.users set is_banned = p_value where id = p_user_id;
  if p_value then
    update public.listings set status = 'expired'
     where user_id = p_user_id and status in ('active', 'pending');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. listings (+ images, tags)
-- -----------------------------------------------------------------------------
revoke all on public.listings from anon, authenticated;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;

drop policy if exists listings_public_read on public.listings;
drop policy if exists listings_insert on public.listings;
drop policy if exists listings_update_own on public.listings;

create policy listings_select on public.listings
  for select to anon, authenticated
  using (status = 'active' or user_id = auth.uid() or public.is_admin());
create policy listings_insert_own on public.listings
  for insert to authenticated
  with check (public.is_admin() or (user_id = auth.uid() and status = 'pending' and public.is_active_user()));
create policy listings_update_own_or_admin on public.listings
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy listings_delete_own_or_admin on public.listings
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create or replace function public.listings_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status        := 'pending';
    new.views         := 0;
    new.view_count    := 0;
    new.reject_reason := null;
    new.created_at    := now();
    return new;
  end if;

  -- UPDATE by a non-admin owner
  if new.status is distinct from old.status and new.status in ('active', 'rejected') then
    raise exception 'only admins can set status to %', new.status using errcode = '42501';
  end if;
  new.user_id       := old.user_id;
  new.views         := old.views;
  new.view_count    := old.view_count;
  new.reject_reason := old.reject_reason;
  new.created_at    := old.created_at;
  return new;
end $$;

drop trigger if exists trg_listings_guard on public.listings;
create trigger trg_listings_guard before insert or update on public.listings
  for each row execute function public.listings_guard();

revoke all on public.listing_images, public.listing_tags from anon, authenticated;
grant select on public.listing_images, public.listing_tags to anon, authenticated;
grant insert, update, delete on public.listing_images, public.listing_tags to authenticated;

drop policy if exists images_public_read on public.listing_images;
drop policy if exists images_insert on public.listing_images;
drop policy if exists tags_public_read on public.listing_tags;
drop policy if exists tags_insert on public.listing_tags;

-- read follows the listing's own visibility (RLS on listings applies inside the subquery)
create policy listing_images_select on public.listing_images for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));
create policy listing_images_write on public.listing_images for all to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and (l.user_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and (l.user_id = auth.uid() or public.is_admin())));

create policy listing_tags_select on public.listing_tags for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));
create policy listing_tags_write on public.listing_tags for all to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and (l.user_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and (l.user_id = auth.uid() or public.is_admin())));

-- -----------------------------------------------------------------------------
-- 4. services (+ images, categories)
-- -----------------------------------------------------------------------------
revoke all on public.services from anon, authenticated;
grant select on public.services to anon, authenticated;
grant insert, update, delete on public.services to authenticated;

drop policy if exists services_public_read on public.services;
drop policy if exists "user insert service" on public.services;

create policy services_select on public.services for select to anon, authenticated
  using (status = 'active' or user_id = auth.uid() or public.is_admin());
create policy services_insert_own on public.services for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
create policy services_update_own_or_admin on public.services for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy services_delete_own_or_admin on public.services for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create or replace function public.services_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status            := 'pending';
    new.verified          := false;
    new.inspection        := false;
    new.subscription_tier := 'free';
    new.rating            := 0;
    new.reviews_count     := 0;
    new.inspections_count := 0;
    new.views_count       := 0;
    new.whatsapp_clicks   := 0;
    new.shares_count      := 0;
    new.created_at        := now();
    return new;
  end if;

  if new.status is distinct from old.status and new.status in ('active', 'rejected') then
    raise exception 'only admins can set status to %', new.status using errcode = '42501';
  end if;
  new.user_id           := old.user_id;
  new.verified          := old.verified;
  new.inspection        := old.inspection;
  new.subscription_tier := old.subscription_tier;
  new.rating            := old.rating;
  new.reviews_count     := old.reviews_count;
  new.inspections_count := old.inspections_count;
  new.views_count       := old.views_count;
  new.whatsapp_clicks   := old.whatsapp_clicks;
  new.shares_count      := old.shares_count;
  new.created_at        := old.created_at;
  return new;
end $$;

drop trigger if exists trg_services_guard on public.services;
create trigger trg_services_guard before insert or update on public.services
  for each row execute function public.services_guard();

revoke all on public.service_images from anon, authenticated;
grant select on public.service_images to anon, authenticated;
grant insert, update, delete on public.service_images to authenticated;

revoke all on public.service_categories from anon, authenticated;
grant select on public.service_categories to anon, authenticated;
drop policy if exists service_categories_public_read on public.service_categories;
create policy service_categories_public_read on public.service_categories
  for select to anon, authenticated using (true);

-- -----------------------------------------------------------------------------
-- 5. Money tables: no direct client writes (RPCs in 15_wallet_rpcs.sql)
-- -----------------------------------------------------------------------------
revoke all on public.featured_listings from anon, authenticated;
grant select on public.featured_listings to anon, authenticated;
drop policy if exists "owner insert featured" on public.featured_listings;
drop policy if exists featured_public_read on public.featured_listings; -- duplicate of "public read featured"

revoke all on public.wallet_transactions from anon, authenticated;
grant select on public.wallet_transactions to authenticated;
drop policy if exists "owner insert transactions" on public.wallet_transactions;
drop policy if exists "owner read transactions" on public.wallet_transactions;
create policy wallet_tx_select_own_or_admin on public.wallet_transactions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke all on public.ad_packages, public.site_ads from anon, authenticated;
grant select on public.ad_packages, public.site_ads to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. otp_codes — unused (Supabase Auth handles OTP). Lock it, keep the data.
-- -----------------------------------------------------------------------------
revoke all on public.otp_codes from anon, authenticated;
drop policy if exists otp_insert on public.otp_codes;
drop policy if exists otp_read on public.otp_codes;
drop policy if exists otp_update on public.otp_codes;
drop policy if exists "anon can insert otp" on public.otp_codes;
drop policy if exists "anon can read otp" on public.otp_codes;
drop policy if exists "anon can update otp" on public.otp_codes;
drop policy if exists "No access for anon users" on public.otp_codes;

-- -----------------------------------------------------------------------------
-- 7. notifications — own rows only; may notify the other side of a shared chat
-- -----------------------------------------------------------------------------
revoke all on public.notifications from anon, authenticated;
grant select, insert on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists "anon all notifications" on public.notifications;

create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_insert on public.notifications
  for insert to authenticated
  with check (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.chats c
      where (c.buyer_id = auth.uid() and c.seller_id = notifications.user_id)
         or (c.seller_id = auth.uid() and c.buyer_id = notifications.user_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 8. Restore grants for features that are currently broken (AUDIT §2)
-- -----------------------------------------------------------------------------
revoke all on public.chats from anon, authenticated;
grant select, insert on public.chats to authenticated;

revoke all on public.messages from anon, authenticated;
grant select, insert on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant insert, delete on public.reviews to authenticated;
grant update (reply) on public.reviews to authenticated;
drop policy if exists reviews_admin_delete on public.reviews;
create policy reviews_admin_delete on public.reviews
  for delete to authenticated using (public.is_admin());

revoke all on public.workshop_reviews from anon, authenticated;
grant select on public.workshop_reviews to anon, authenticated;
grant insert on public.workshop_reviews to authenticated;

revoke all on public.admin_logs from anon, authenticated;
grant select, insert on public.admin_logs to authenticated;

revoke all on public.system_settings from anon, authenticated;
grant select on public.system_settings to anon, authenticated;
grant insert, update, delete on public.system_settings to authenticated; -- admin-only via policy

revoke all on public.governorates from anon, authenticated;
grant select on public.governorates to anon, authenticated;
grant insert, update, delete on public.governorates to authenticated;   -- admin-only via policy

revoke all on public.legal_agreements from anon, authenticated;
grant select, insert on public.legal_agreements to authenticated;
drop policy if exists legal_insert on public.legal_agreements;
create policy legal_insert_own on public.legal_agreements
  for insert to authenticated with check (user_id = auth.uid());
create policy legal_select_own on public.legal_agreements
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke all on public.favorites from anon, authenticated;
grant select, insert, delete on public.favorites to authenticated;

-- -----------------------------------------------------------------------------
-- 9. Functions: fixed search_path, fix the rating trigger, tighten EXECUTE
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_message()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  update public.chats set updated_at = now() where id = new.chat_id;
  return new;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  insert into public.users (id, phone, verified, wallet_balance, is_admin)
  values (new.id, new.phone, true, 0, false);
  return new;
end $$;

create or replace function public.increment_service_stat(row_id uuid, col_name text)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if col_name = 'views_count' then
    update public.services set views_count = views_count + 1 where id = row_id;
  elsif col_name = 'whatsapp_clicks' then
    update public.services set whatsapp_clicks = whatsapp_clicks + 1 where id = row_id;
  elsif col_name = 'shares_count' then
    update public.services set shares_count = shares_count + 1 where id = row_id;
  end if;
end $$;

-- Was writing services.reviews_count (missing) and always reading from reviews,
-- so every review insert failed. Now reads from the table that fired it.
create or replace function public.update_service_rating()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_service uuid := case when tg_op = 'DELETE' then old.service_id else new.service_id end;
  v_avg numeric;
  v_count integer;
begin
  if tg_table_name = 'workshop_reviews' then
    select coalesce(round(avg(rating)::numeric, 1), 0), count(*) into v_avg, v_count
    from public.workshop_reviews where service_id = v_service;
  else
    select coalesce(round(avg(rating)::numeric, 1), 0), count(*) into v_avg, v_count
    from public.reviews where service_id = v_service;
  end if;
  update public.services set rating = v_avg, reviews_count = v_count where id = v_service;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- increment_listing_views is redefined in 16_listing_views.sql.

revoke execute on function
  public.handle_new_message(), public.handle_new_user(), public.update_service_rating(),
  public.listings_guard(), public.services_guard(), public.rls_auto_enable()
  from public, anon, authenticated;

revoke execute on function
  public.deactivate_my_account(), public.admin_set_user_admin(uuid, boolean),
  public.admin_set_user_banned(uuid, boolean)
  from public, anon;
grant execute on function
  public.deactivate_my_account(), public.admin_set_user_admin(uuid, boolean),
  public.admin_set_user_banned(uuid, boolean)
  to authenticated;

grant execute on function
  public.is_admin(), public.is_active_user(), public.is_client_write(),
  public.get_listing_contact(uuid), public.increment_service_stat(uuid, text)
  to anon, authenticated;

commit;

-- =============================================================================
-- ROLLBACK (manual, only if the frontend is rolled back too):
--   * Restore policies/grants from docs/live-schema.sql (sections "Policies"
--     and "Grants") for the affected tables.
--   * drop trigger trg_listings_guard on public.listings;
--     drop trigger trg_services_guard on public.services;
--   * drop view public.public_profiles;
--   * drop function public.get_listing_contact(uuid), public.deactivate_my_account(),
--     public.admin_set_user_admin(uuid, boolean), public.admin_set_user_banned(uuid, boolean),
--     public.listings_guard(), public.services_guard();
--   * Keep the new columns (users.is_banned, users.deactivated_at,
--     services.reviews_count): they are additive and harmless.
--   Note: rolling back re-opens every hole in AUDIT.md §1.
-- =============================================================================
