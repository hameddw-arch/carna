-- 48: an index for each foreign key that had none (27, from the Supabase
-- performance advisor). Without them, reading a user's rows or deleting a parent
-- row scans the whole child table. No data, policy or function changes.
-- The tables are small, so a plain CREATE INDEX (a short write lock) is enough.
--
-- Rollback:
--   begin;
--   drop index if exists public.ad_inquiries_ad_type_fk_idx;
--   drop index if exists public.ad_inquiries_user_id_fk_idx;
--   drop index if exists public.admin_broadcasts_created_by_fk_idx;
--   drop index if exists public.admin_logs_user_id_fk_idx;
--   drop index if exists public.chats_buyer_id_fk_idx;
--   drop index if exists public.chats_seller_id_fk_idx;
--   drop index if exists public.favorites_listing_id_fk_idx;
--   drop index if exists public.featured_listings_listing_id_fk_idx;
--   drop index if exists public.featured_listings_package_id_fk_idx;
--   drop index if exists public.legal_agreements_user_id_fk_idx;
--   drop index if exists public.listing_images_listing_id_fk_idx;
--   drop index if exists public.listing_tags_listing_id_fk_idx;
--   drop index if exists public.listings_user_id_fk_idx;
--   drop index if exists public.messages_chat_id_fk_idx;
--   drop index if exists public.messages_sender_id_fk_idx;
--   drop index if exists public.notifications_user_id_fk_idx;
--   drop index if exists public.promotions_reviewed_by_fk_idx;
--   drop index if exists public.promotions_service_id_fk_idx;
--   drop index if exists public.rental_reviews_customer_user_id_fk_idx;
--   drop index if exists public.saved_search_hits_listing_id_fk_idx;
--   drop index if exists public.service_images_service_id_fk_idx;
--   drop index if exists public.services_category_id_fk_idx;
--   drop index if exists public.subscriptions_plan_id_fk_idx;
--   drop index if exists public.subscriptions_user_id_fk_idx;
--   drop index if exists public.wallet_transactions_reviewed_by_fk_idx;
--   drop index if exists public.wallet_transactions_user_id_fk_idx;
--   drop index if exists public.workshop_reviews_user_id_fk_idx;
--   commit;

begin;

create index if not exists ad_inquiries_ad_type_fk_idx on public.ad_inquiries (ad_type);
create index if not exists ad_inquiries_user_id_fk_idx on public.ad_inquiries (user_id);
create index if not exists admin_broadcasts_created_by_fk_idx on public.admin_broadcasts (created_by);
create index if not exists admin_logs_user_id_fk_idx on public.admin_logs (user_id);
create index if not exists chats_buyer_id_fk_idx on public.chats (buyer_id);
create index if not exists chats_seller_id_fk_idx on public.chats (seller_id);
create index if not exists favorites_listing_id_fk_idx on public.favorites (listing_id);
create index if not exists featured_listings_listing_id_fk_idx on public.featured_listings (listing_id);
create index if not exists featured_listings_package_id_fk_idx on public.featured_listings (package_id);
create index if not exists legal_agreements_user_id_fk_idx on public.legal_agreements (user_id);
create index if not exists listing_images_listing_id_fk_idx on public.listing_images (listing_id);
create index if not exists listing_tags_listing_id_fk_idx on public.listing_tags (listing_id);
create index if not exists listings_user_id_fk_idx on public.listings (user_id);
create index if not exists messages_chat_id_fk_idx on public.messages (chat_id);
create index if not exists messages_sender_id_fk_idx on public.messages (sender_id);
create index if not exists notifications_user_id_fk_idx on public.notifications (user_id);
create index if not exists promotions_reviewed_by_fk_idx on public.promotions (reviewed_by);
create index if not exists promotions_service_id_fk_idx on public.promotions (service_id);
create index if not exists rental_reviews_customer_user_id_fk_idx on public.rental_reviews (customer_user_id);
create index if not exists saved_search_hits_listing_id_fk_idx on public.saved_search_hits (listing_id);
create index if not exists service_images_service_id_fk_idx on public.service_images (service_id);
create index if not exists services_category_id_fk_idx on public.services (category_id);
create index if not exists subscriptions_plan_id_fk_idx on public.subscriptions (plan_id);
create index if not exists subscriptions_user_id_fk_idx on public.subscriptions (user_id);
create index if not exists wallet_transactions_reviewed_by_fk_idx on public.wallet_transactions (reviewed_by);
create index if not exists wallet_transactions_user_id_fk_idx on public.wallet_transactions (user_id);
create index if not exists workshop_reviews_user_id_fk_idx on public.workshop_reviews (user_id);

commit;
