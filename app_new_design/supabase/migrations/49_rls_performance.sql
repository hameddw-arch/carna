-- 49: faster row-level security, with the same access rules.
-- 1. auth.uid(), is_admin() and is_active_user() are wrapped in (select ...), so
--    Postgres runs them once per query instead of once per row.
-- 2. Six tables had a "for all" write policy next to a SELECT policy, so every
--    read checked both. The write policy is now one policy each for insert, update
--    and delete. Their SELECT policies already cover owners and admins.
-- No table data, grant or function changes.
--
-- Rollback:
--   begin;
--   set local lock_timeout = '5s';
--   alter policy ad_events_read_owner_or_admin on public.ad_events
--     using (public.is_admin() or exists (select 1 from public.promotions p where p.id = ad_events.promotion_id and p.user_id = auth.uid()));
--   alter policy ad_inquiries_admin_select on public.ad_inquiries
--     using (public.is_admin());
--   alter policy admin_broadcasts_admin_select on public.admin_broadcasts
--     using (public.is_admin());
--   alter policy "Admins can insert logs" on public.admin_logs
--     with check (exists (select 1 from public.users where users.id = auth.uid() and users.is_admin = true));
--   alter policy "Admins can view all logs" on public.admin_logs
--     using (exists (select 1 from public.users where users.id = auth.uid() and users.is_admin = true));
--   alter policy "Users can view their own chats" on public.chats
--     using (auth.uid() = buyer_id or auth.uid() = seller_id);
--   alter policy "Users can delete own favorites" on public.favorites
--     using (auth.uid() = user_id);
--   alter policy "Users can insert own favorites" on public.favorites
--     with check (auth.uid() = user_id);
--   alter policy "Users can view own favorites" on public.favorites
--     using (auth.uid() = user_id);
--   alter policy filter_events_admin_select on public.filter_events
--     using (public.is_admin());
--   alter policy legal_insert_own on public.legal_agreements
--     with check (user_id = auth.uid());
--   alter policy legal_select_own on public.legal_agreements
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy listing_reports_select on public.listing_reports
--     using (reporter_id = auth.uid() or public.is_admin());
--   alter policy listings_delete_own_or_admin on public.listings
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy listings_insert_own on public.listings
--     with check (public.is_admin() or (user_id = auth.uid() and status = 'pending' and public.is_active_user()));
--   alter policy listings_select on public.listings
--     using (status = 'active' or user_id = auth.uid() or public.is_admin());
--   alter policy listings_update_own_or_admin on public.listings
--     using (user_id = auth.uid() or public.is_admin())
--     with check (user_id = auth.uid() or public.is_admin());
--   alter policy "Users can insert messages in their chats" on public.messages
--     with check (auth.uid() = sender_id and exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())));
--   alter policy "Users can update messages in their chats" on public.messages
--     using (exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())));
--   alter policy "Users can view messages in their chats" on public.messages
--     using (exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())));
--   alter policy notifications_insert on public.notifications
--     with check (user_id = auth.uid() or public.is_admin());
--   alter policy notifications_select_own on public.notifications
--     using (user_id = auth.uid());
--   alter policy notifications_update_own on public.notifications
--     using (user_id = auth.uid())
--     with check (user_id = auth.uid());
--   alter policy page_view_events_admin_select on public.page_view_events
--     using (public.is_admin());
--   alter policy plans_public_read on public.plans
--     using (is_active or public.is_admin());
--   alter policy promotions_read_own_or_admin on public.promotions
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy push_subscriptions_select_own on public.push_subscriptions
--     using (user_id = auth.uid());
--   alter policy rental_cars_insert on public.rental_cars
--     with check (public.rental_office_owned(office_id) and public.is_active_user());
--   alter policy rental_cars_select on public.rental_cars
--     using ((is_active and exists (select 1 from public.rental_offices o where o.id = rental_cars.office_id and o.status = 'approved')) or public.rental_office_owned(office_id) or public.is_admin());
--   alter policy rental_cars_update on public.rental_cars
--     using (public.rental_office_owned(office_id) or public.is_admin())
--     with check (public.rental_office_owned(office_id) or public.is_admin());
--   alter policy rental_office_licenses_select on public.rental_office_licenses
--     using (public.rental_office_owned(office_id) or public.is_admin());
--   alter policy rental_offices_insert on public.rental_offices
--     with check (owner_user_id = auth.uid() and public.is_active_user());
--   alter policy rental_offices_select on public.rental_offices
--     using (status = 'approved' or owner_user_id = auth.uid() or public.is_admin());
--   alter policy rental_offices_update on public.rental_offices
--     using (owner_user_id = auth.uid() or public.is_admin())
--     with check (owner_user_id = auth.uid() or public.is_admin());
--   alter policy rental_requests_select on public.rental_requests
--     using (customer_user_id = auth.uid() or exists (select 1 from public.rental_cars c where c.id = rental_requests.rental_car_id and public.rental_office_owned(c.office_id)) or public.is_admin());
--   alter policy rental_reviews_insert on public.rental_reviews
--     with check (customer_user_id = auth.uid() and public.is_active_user());
--   alter policy "Owners can update reviews to add replies" on public.reviews
--     using (auth.uid() in (select services.user_id from public.services where services.id = reviews.service_id));
--   alter policy "Users can insert their own reviews" on public.reviews
--     with check (auth.uid() = user_id);
--   alter policy reviews_admin_delete on public.reviews
--     using (public.is_admin());
--   alter policy saved_searches_own_select on public.saved_searches
--     using (user_id = auth.uid());
--   alter policy search_events_admin_select on public.search_events
--     using (public.is_admin());
--   alter policy "Owners can delete images for their services" on public.service_images
--     using (auth.uid() in (select services.user_id from public.services where services.id = service_images.service_id));
--   alter policy "Owners can insert images for their services" on public.service_images
--     with check (auth.uid() in (select services.user_id from public.services where services.id = service_images.service_id));
--   alter policy "Owners can update images for their services" on public.service_images
--     using (auth.uid() in (select services.user_id from public.services where services.id = service_images.service_id));
--   alter policy services_delete_own_or_admin on public.services
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy services_insert_own on public.services
--     with check (user_id = auth.uid() and public.is_active_user());
--   alter policy services_select on public.services
--     using (status = 'active' or user_id = auth.uid() or public.is_admin());
--   alter policy services_update_own_or_admin on public.services
--     using (user_id = auth.uid() or public.is_admin())
--     with check (user_id = auth.uid() or public.is_admin());
--   alter policy subscriptions_select_own_or_admin on public.subscriptions
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy users_select_own_or_admin on public.users
--     using (id = auth.uid() or public.is_admin());
--   alter policy users_update_own on public.users
--     using (id = auth.uid())
--     with check (id = auth.uid());
--   alter policy wallet_tx_select_own_or_admin on public.wallet_transactions
--     using (user_id = auth.uid() or public.is_admin());
--   alter policy "auth insert review" on public.workshop_reviews
--     with check (auth.uid() = user_id);
--   drop policy governorates_admin_insert on public.governorates;
--   drop policy governorates_admin_update on public.governorates;
--   drop policy governorates_admin_delete on public.governorates;
--   create policy "Admins can manage governorates" on public.governorates for all to public
--     using (exists (select 1 from public.users where users.id = auth.uid() and users.is_admin = true));
--   drop policy listing_images_insert on public.listing_images;
--   drop policy listing_images_update on public.listing_images;
--   drop policy listing_images_delete on public.listing_images;
--   create policy listing_images_write on public.listing_images for all to authenticated
--     using (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = auth.uid() or public.is_admin())))
--     with check (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = auth.uid() or public.is_admin())));
--   drop policy listing_tags_insert on public.listing_tags;
--   drop policy listing_tags_update on public.listing_tags;
--   drop policy listing_tags_delete on public.listing_tags;
--   create policy listing_tags_write on public.listing_tags for all to authenticated
--     using (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = auth.uid() or public.is_admin())))
--     with check (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = auth.uid() or public.is_admin())));
--   drop policy rental_car_images_insert on public.rental_car_images;
--   drop policy rental_car_images_update on public.rental_car_images;
--   drop policy rental_car_images_delete on public.rental_car_images;
--   create policy rental_car_images_write on public.rental_car_images for all to authenticated
--     using (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or public.is_admin())))
--     with check (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or public.is_admin())));
--   drop policy rental_office_services_insert on public.rental_office_services;
--   drop policy rental_office_services_update on public.rental_office_services;
--   drop policy rental_office_services_delete on public.rental_office_services;
--   create policy rental_office_services_write on public.rental_office_services for all to authenticated
--     using (public.rental_office_owned(office_id) or public.is_admin())
--     with check (public.rental_office_owned(office_id) or public.is_admin());
--   drop policy system_settings_admin_insert on public.system_settings;
--   drop policy system_settings_admin_update on public.system_settings;
--   drop policy system_settings_admin_delete on public.system_settings;
--   create policy "Admins can manage system settings" on public.system_settings for all to public
--     using (exists (select 1 from public.users where users.id = auth.uid() and users.is_admin = true));
--   commit;

begin;

-- Give up instead of queueing behind a long transaction; just run the file again.
set local lock_timeout = '5s';

-- 1. One evaluation per query (53 policies)
alter policy ad_events_read_owner_or_admin on public.ad_events
  using ((select public.is_admin()) or exists (select 1 from public.promotions p where p.id = ad_events.promotion_id and p.user_id = (select auth.uid())));
alter policy ad_inquiries_admin_select on public.ad_inquiries
  using ((select public.is_admin()));
alter policy admin_broadcasts_admin_select on public.admin_broadcasts
  using ((select public.is_admin()));
alter policy "Admins can insert logs" on public.admin_logs
  with check (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
alter policy "Admins can view all logs" on public.admin_logs
  using (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
alter policy "Users can view their own chats" on public.chats
  using ((select auth.uid()) = buyer_id or (select auth.uid()) = seller_id);
alter policy "Users can delete own favorites" on public.favorites
  using ((select auth.uid()) = user_id);
alter policy "Users can insert own favorites" on public.favorites
  with check ((select auth.uid()) = user_id);
alter policy "Users can view own favorites" on public.favorites
  using ((select auth.uid()) = user_id);
alter policy filter_events_admin_select on public.filter_events
  using ((select public.is_admin()));
alter policy legal_insert_own on public.legal_agreements
  with check (user_id = (select auth.uid()));
alter policy legal_select_own on public.legal_agreements
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy listing_reports_select on public.listing_reports
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));
alter policy listings_delete_own_or_admin on public.listings
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy listings_insert_own on public.listings
  with check ((select public.is_admin()) or (user_id = (select auth.uid()) and status = 'pending' and (select public.is_active_user())));
alter policy listings_select on public.listings
  using (status = 'active' or user_id = (select auth.uid()) or (select public.is_admin()));
alter policy listings_update_own_or_admin on public.listings
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy "Users can insert messages in their chats" on public.messages
  with check ((select auth.uid()) = sender_id and exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))));
alter policy "Users can update messages in their chats" on public.messages
  using (exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))));
alter policy "Users can view messages in their chats" on public.messages
  using (exists (select 1 from public.chats c where c.id = messages.chat_id and (c.buyer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))));
alter policy notifications_insert on public.notifications
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy notifications_select_own on public.notifications
  using (user_id = (select auth.uid()));
alter policy notifications_update_own on public.notifications
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy page_view_events_admin_select on public.page_view_events
  using ((select public.is_admin()));
alter policy plans_public_read on public.plans
  using (is_active or (select public.is_admin()));
alter policy promotions_read_own_or_admin on public.promotions
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy push_subscriptions_select_own on public.push_subscriptions
  using (user_id = (select auth.uid()));
alter policy rental_cars_insert on public.rental_cars
  with check (public.rental_office_owned(office_id) and (select public.is_active_user()));
alter policy rental_cars_select on public.rental_cars
  using ((is_active and exists (select 1 from public.rental_offices o where o.id = rental_cars.office_id and o.status = 'approved')) or public.rental_office_owned(office_id) or (select public.is_admin()));
alter policy rental_cars_update on public.rental_cars
  using (public.rental_office_owned(office_id) or (select public.is_admin()))
  with check (public.rental_office_owned(office_id) or (select public.is_admin()));
alter policy rental_office_licenses_select on public.rental_office_licenses
  using (public.rental_office_owned(office_id) or (select public.is_admin()));
alter policy rental_offices_insert on public.rental_offices
  with check (owner_user_id = (select auth.uid()) and (select public.is_active_user()));
alter policy rental_offices_select on public.rental_offices
  using (status = 'approved' or owner_user_id = (select auth.uid()) or (select public.is_admin()));
alter policy rental_offices_update on public.rental_offices
  using (owner_user_id = (select auth.uid()) or (select public.is_admin()))
  with check (owner_user_id = (select auth.uid()) or (select public.is_admin()));
alter policy rental_requests_select on public.rental_requests
  using (customer_user_id = (select auth.uid()) or exists (select 1 from public.rental_cars c where c.id = rental_requests.rental_car_id and public.rental_office_owned(c.office_id)) or (select public.is_admin()));
alter policy rental_reviews_insert on public.rental_reviews
  with check (customer_user_id = (select auth.uid()) and (select public.is_active_user()));
alter policy "Owners can update reviews to add replies" on public.reviews
  using ((select auth.uid()) in (select services.user_id from public.services where services.id = reviews.service_id));
alter policy "Users can insert their own reviews" on public.reviews
  with check ((select auth.uid()) = user_id);
alter policy reviews_admin_delete on public.reviews
  using ((select public.is_admin()));
alter policy saved_searches_own_select on public.saved_searches
  using (user_id = (select auth.uid()));
alter policy search_events_admin_select on public.search_events
  using ((select public.is_admin()));
alter policy "Owners can delete images for their services" on public.service_images
  using ((select auth.uid()) in (select services.user_id from public.services where services.id = service_images.service_id));
alter policy "Owners can insert images for their services" on public.service_images
  with check ((select auth.uid()) in (select services.user_id from public.services where services.id = service_images.service_id));
alter policy "Owners can update images for their services" on public.service_images
  using ((select auth.uid()) in (select services.user_id from public.services where services.id = service_images.service_id));
alter policy services_delete_own_or_admin on public.services
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy services_insert_own on public.services
  with check (user_id = (select auth.uid()) and (select public.is_active_user()));
alter policy services_select on public.services
  using (status = 'active' or user_id = (select auth.uid()) or (select public.is_admin()));
alter policy services_update_own_or_admin on public.services
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy subscriptions_select_own_or_admin on public.subscriptions
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy users_select_own_or_admin on public.users
  using (id = (select auth.uid()) or (select public.is_admin()));
alter policy users_update_own on public.users
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
alter policy wallet_tx_select_own_or_admin on public.wallet_transactions
  using (user_id = (select auth.uid()) or (select public.is_admin()));
alter policy "auth insert review" on public.workshop_reviews
  with check ((select auth.uid()) = user_id);

-- 2. Write policies that no longer cover SELECT (6 tables)
drop policy "Admins can manage governorates" on public.governorates;
create policy governorates_admin_insert on public.governorates for insert to public
  with check (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
create policy governorates_admin_update on public.governorates for update to public
  using (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true))
  with check (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
create policy governorates_admin_delete on public.governorates for delete to public
  using (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
drop policy listing_images_write on public.listing_images;
create policy listing_images_insert on public.listing_images for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
create policy listing_images_update on public.listing_images for update to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))))
  with check (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
create policy listing_images_delete on public.listing_images for delete to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_images.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
drop policy listing_tags_write on public.listing_tags;
create policy listing_tags_insert on public.listing_tags for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
create policy listing_tags_update on public.listing_tags for update to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))))
  with check (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
create policy listing_tags_delete on public.listing_tags for delete to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_tags.listing_id and (l.user_id = (select auth.uid()) or (select public.is_admin()))));
drop policy rental_car_images_write on public.rental_car_images;
create policy rental_car_images_insert on public.rental_car_images for insert to authenticated
  with check (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or (select public.is_admin()))));
create policy rental_car_images_update on public.rental_car_images for update to authenticated
  using (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or (select public.is_admin()))))
  with check (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or (select public.is_admin()))));
create policy rental_car_images_delete on public.rental_car_images for delete to authenticated
  using (exists (select 1 from public.rental_cars c where c.id = rental_car_images.car_id and (public.rental_office_owned(c.office_id) or (select public.is_admin()))));
drop policy rental_office_services_write on public.rental_office_services;
create policy rental_office_services_insert on public.rental_office_services for insert to authenticated
  with check (public.rental_office_owned(office_id) or (select public.is_admin()));
create policy rental_office_services_update on public.rental_office_services for update to authenticated
  using (public.rental_office_owned(office_id) or (select public.is_admin()))
  with check (public.rental_office_owned(office_id) or (select public.is_admin()));
create policy rental_office_services_delete on public.rental_office_services for delete to authenticated
  using (public.rental_office_owned(office_id) or (select public.is_admin()));
drop policy "Admins can manage system settings" on public.system_settings;
create policy system_settings_admin_insert on public.system_settings for insert to public
  with check (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
create policy system_settings_admin_update on public.system_settings for update to public
  using (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true))
  with check (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));
create policy system_settings_admin_delete on public.system_settings for delete to public
  using (exists (select 1 from public.users where users.id = (select auth.uid()) and users.is_admin = true));

commit;
