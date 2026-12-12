-- Live public schema of Supabase project hofuxamyrdbtqzethagl.
-- Extracted read-only from the catalog on 2026-12-12 (Supabase CLI/Docker unavailable).
-- Structure, functions, triggers, RLS policies and grants only. No data.
-- Used as the baseline for tests/sql (PGlite). Grants are compacted; behaviour is identical.

create sequence if not exists public.ad_packages_id_seq;
create sequence if not exists public.service_categories_id_seq;

create table public.ad_packages (
  id integer default nextval('ad_packages_id_seq'::regclass) not null,
  name text not null,
  price integer not null,
  duration_days integer not null,
  features jsonb default '{}'::jsonb,
  active boolean default true
);
create table public.admin_logs (
  id uuid default uuid_generate_v4() not null,
  user_id uuid,
  action text not null,
  type text not null,
  color text not null,
  icon text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);
create table public.chats (
  id uuid default uuid_generate_v4() not null,
  listing_id uuid not null,
  buyer_id uuid not null,
  seller_id uuid not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);
create table public.favorites (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  listing_id uuid not null,
  created_at timestamp without time zone default now()
);
create table public.featured_listings (
  id uuid default uuid_generate_v4() not null,
  listing_id uuid,
  package_id integer,
  starts_at timestamp with time zone default now(),
  ends_at timestamp with time zone not null
);
create table public.governorates (
  id uuid default uuid_generate_v4() not null,
  name text not null,
  is_active boolean default true not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);
create table public.legal_agreements (
  id uuid default uuid_generate_v4() not null,
  user_id uuid,
  version text not null,
  agreed_at timestamp with time zone default now()
);
create table public.listing_images (
  id uuid default uuid_generate_v4() not null,
  listing_id uuid,
  url text not null,
  "order" integer default 0
);
create table public.listing_tags (
  id uuid default uuid_generate_v4() not null,
  listing_id uuid,
  tag text not null
);
create table public.listings (
  id uuid default uuid_generate_v4() not null,
  user_id uuid,
  title text not null,
  description text,
  price integer not null,
  city text not null,
  make text,
  model text,
  year integer,
  km integer,
  fuel text,
  transmission text,
  color text,
  status text default 'pending'::text,
  views integer default 0,
  created_at timestamp with time zone default now(),
  reject_reason text,
  seller_type text default 'individual'::text,
  hide_phone boolean default false,
  view_count integer default 0
);
create table public.messages (
  id uuid default uuid_generate_v4() not null,
  chat_id uuid not null,
  sender_id uuid not null,
  content text not null,
  is_read boolean default false,
  created_at timestamp with time zone default now()
);
create table public.notifications (
  id uuid default uuid_generate_v4() not null,
  user_id uuid,
  type text not null,
  payload jsonb default '{}'::jsonb,
  read_at timestamp with time zone,
  created_at timestamp with time zone default now()
);
create table public.otp_codes (
  id uuid default uuid_generate_v4() not null,
  phone text not null,
  code text not null,
  expires_at timestamp with time zone not null,
  used boolean default false,
  created_at timestamp with time zone default now()
);
create table public.reviews (
  id uuid default uuid_generate_v4() not null,
  service_id uuid,
  user_id uuid,
  rating integer not null,
  content text not null,
  reply text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);
create table public.service_categories (
  id integer default nextval('service_categories_id_seq'::regclass) not null,
  name text not null
);
create table public.service_images (
  id uuid default gen_random_uuid() not null,
  service_id uuid,
  url text not null,
  "order" integer default 0,
  created_at timestamp with time zone default now()
);
create table public.services (
  id uuid default uuid_generate_v4() not null,
  name text not null,
  category_id integer,
  city text not null,
  phone text,
  description text,
  verified boolean default false,
  inspection boolean default false,
  rating numeric(2,1) default 0,
  created_at timestamp with time zone default now(),
  subscription_tier text default 'free'::text,
  logo_url text,
  whatsapp text,
  opening_hours text default '8:00 - 20:00'::text,
  inspections_count integer default 0,
  address text,
  service_types text[],
  status text default 'active'::text,
  user_id uuid,
  images text[] default '{}'::text[],
  maps_url text,
  views_count integer default 0,
  whatsapp_clicks integer default 0,
  shares_count integer default 0
);
create table public.site_ads (
  id uuid default gen_random_uuid() not null,
  title text not null,
  image_url text,
  link_url text,
  body_text text,
  cta_text text default 'تعرف أكثر'::text,
  "position" text default 'home_middle'::text,
  active boolean default true,
  starts_at timestamp with time zone default now(),
  ends_at timestamp with time zone,
  created_at timestamp with time zone default now()
);
create table public.system_settings (
  id uuid default uuid_generate_v4() not null,
  key text not null,
  value jsonb not null,
  description text,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);
create table public.users (
  id uuid default uuid_generate_v4() not null,
  phone text not null,
  name text,
  avatar_url text,
  verified boolean default false,
  wallet_balance integer default 0,
  is_admin boolean default false,
  created_at timestamp with time zone default now(),
  reject_reason text,
  rating numeric(2,1) default NULL::numeric,
  rating_count integer default 0
);
create table public.wallet_transactions (
  id uuid default uuid_generate_v4() not null,
  user_id uuid,
  amount integer not null,
  type text,
  method text,
  ref text,
  created_at timestamp with time zone default now()
);
create table public.workshop_reviews (
  id uuid default gen_random_uuid() not null,
  service_id uuid,
  user_id uuid,
  rating integer not null,
  comment text,
  created_at timestamp with time zone default now()
);

alter table public.ad_packages add constraint ad_packages_pkey PRIMARY KEY (id);
alter table public.admin_logs add constraint admin_logs_pkey PRIMARY KEY (id);
alter table public.chats add constraint chats_pkey PRIMARY KEY (id);
alter table public.chats add constraint chats_listing_id_buyer_id_key UNIQUE (listing_id, buyer_id);
alter table public.favorites add constraint favorites_pkey PRIMARY KEY (id);
alter table public.favorites add constraint favorites_user_id_listing_id_key UNIQUE (user_id, listing_id);
alter table public.featured_listings add constraint featured_listings_pkey PRIMARY KEY (id);
alter table public.governorates add constraint governorates_pkey PRIMARY KEY (id);
alter table public.governorates add constraint governorates_name_key UNIQUE (name);
alter table public.legal_agreements add constraint legal_agreements_pkey PRIMARY KEY (id);
alter table public.listing_images add constraint listing_images_pkey PRIMARY KEY (id);
alter table public.listing_tags add constraint listing_tags_pkey PRIMARY KEY (id);
alter table public.listings add constraint listings_pkey PRIMARY KEY (id);
alter table public.messages add constraint messages_pkey PRIMARY KEY (id);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.otp_codes add constraint otp_codes_pkey PRIMARY KEY (id);
alter table public.reviews add constraint reviews_pkey PRIMARY KEY (id);
alter table public.reviews add constraint reviews_service_id_user_id_key UNIQUE (service_id, user_id);
alter table public.service_categories add constraint service_categories_pkey PRIMARY KEY (id);
alter table public.service_images add constraint service_images_pkey PRIMARY KEY (id);
alter table public.services add constraint services_pkey PRIMARY KEY (id);
alter table public.site_ads add constraint site_ads_pkey PRIMARY KEY (id);
alter table public.system_settings add constraint system_settings_pkey PRIMARY KEY (id);
alter table public.system_settings add constraint system_settings_key_key UNIQUE (key);
alter table public.users add constraint users_pkey PRIMARY KEY (id);
alter table public.users add constraint users_phone_key UNIQUE (phone);
alter table public.wallet_transactions add constraint wallet_transactions_pkey PRIMARY KEY (id);
alter table public.workshop_reviews add constraint workshop_reviews_pkey PRIMARY KEY (id);
alter table public.workshop_reviews add constraint workshop_reviews_service_id_user_id_key UNIQUE (service_id, user_id);

alter table public.admin_logs add constraint admin_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
alter table public.chats add constraint chats_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE;
alter table public.chats add constraint chats_buyer_id_fkey FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.chats add constraint chats_seller_id_fkey FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.favorites add constraint favorites_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE;
alter table public.favorites add constraint favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.featured_listings add constraint featured_listings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE;
alter table public.featured_listings add constraint featured_listings_package_id_fkey FOREIGN KEY (package_id) REFERENCES ad_packages(id);
alter table public.legal_agreements add constraint legal_agreements_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.listing_images add constraint listing_images_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE;
alter table public.listing_tags add constraint listing_tags_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE;
alter table public.listings add constraint listings_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.listings add constraint listings_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'rejected'::text, 'expired'::text, 'sold'::text])));
alter table public.messages add constraint messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.messages add constraint messages_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.reviews add constraint reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.reviews add constraint reviews_service_id_fkey FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE;
alter table public.reviews add constraint reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5)));
alter table public.service_images add constraint service_images_service_id_fkey FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE;
alter table public.services add constraint services_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);
alter table public.services add constraint services_category_id_fkey FOREIGN KEY (category_id) REFERENCES service_categories(id);
alter table public.wallet_transactions add constraint wallet_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.wallet_transactions add constraint wallet_transactions_type_check CHECK ((type = ANY (ARRAY['credit'::text, 'debit'::text])));
alter table public.workshop_reviews add constraint workshop_reviews_service_id_fkey FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE;
alter table public.workshop_reviews add constraint workshop_reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
alter table public.workshop_reviews add constraint workshop_reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5)));

-- Functions (as live; note: none except rls_auto_enable has a fixed search_path)
CREATE OR REPLACE FUNCTION public.handle_new_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $function$
BEGIN
  UPDATE public.chats SET updated_at = NOW() WHERE id = NEW.chat_id;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $function$
BEGIN
  INSERT INTO public.users (id, phone, verified, wallet_balance, is_admin)
  VALUES (new.id, new.phone, true, 0, false);
  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.increment_listing_views(lid uuid) RETURNS void LANGUAGE sql SECURITY DEFINER AS $function$
  UPDATE listings SET views = COALESCE(views, 0) + 1 WHERE id = lid;
$function$;

CREATE OR REPLACE FUNCTION public.increment_service_stat(row_id uuid, col_name text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $function$
BEGIN
  IF col_name = 'views_count' THEN
    UPDATE public.services SET views_count = views_count + 1 WHERE id = row_id;
  ELSIF col_name = 'whatsapp_clicks' THEN
    UPDATE public.services SET whatsapp_clicks = whatsapp_clicks + 1 WHERE id = row_id;
  ELSIF col_name = 'shares_count' THEN
    UPDATE public.services SET shares_count = shares_count + 1 WHERE id = row_id;
  END IF;
END;
$function$;

-- Live has an event-trigger function public.rls_auto_enable() (SECURITY DEFINER, search_path pg_catalog)
-- that enables RLS on every new table in public. Stubbed here as a no-op with the same signature.
CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $function$
BEGIN
  RETURN;
END;
$function$;

-- BUG (live): references services.reviews_count, which does not exist, so any insert into
-- reviews or workshop_reviews fails. Fixed in migration 14.
CREATE OR REPLACE FUNCTION public.update_service_rating() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE
  avg_rating NUMERIC(3, 2);
  count_reviews INTEGER;
  curr_service_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    curr_service_id := OLD.service_id;
  ELSE
    curr_service_id := NEW.service_id;
  END IF;
  SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0), COUNT(*)
  INTO avg_rating, count_reviews
  FROM public.reviews
  WHERE service_id = curr_service_id;
  UPDATE public.services SET rating = avg_rating, reviews_count = count_reviews WHERE id = curr_service_id;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_update_service_rating AFTER INSERT OR UPDATE ON public.workshop_reviews FOR EACH ROW EXECUTE FUNCTION update_service_rating();
CREATE TRIGGER on_message_inserted AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION handle_new_message();
CREATE TRIGGER on_review_changed AFTER INSERT OR DELETE OR UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION update_service_rating();

-- RLS enabled on every public table
alter table public.ad_packages enable row level security;
alter table public.admin_logs enable row level security;
alter table public.chats enable row level security;
alter table public.favorites enable row level security;
alter table public.featured_listings enable row level security;
alter table public.governorates enable row level security;
alter table public.legal_agreements enable row level security;
alter table public.listing_images enable row level security;
alter table public.listing_tags enable row level security;
alter table public.listings enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.otp_codes enable row level security;
alter table public.reviews enable row level security;
alter table public.service_categories enable row level security;
alter table public.service_images enable row level security;
alter table public.services enable row level security;
alter table public.site_ads enable row level security;
alter table public.system_settings enable row level security;
alter table public.users enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.workshop_reviews enable row level security;

-- Policies (as live)
create policy listings_public_read on public.listings for SELECT to public using ((status = 'active'::text));
create policy listings_insert on public.listings for INSERT to public with check (true);
create policy listings_update_own on public.listings for UPDATE to public using (true);
create policy images_public_read on public.listing_images for SELECT to public using (true);
create policy images_insert on public.listing_images for INSERT to public with check (true);
create policy tags_public_read on public.listing_tags for SELECT to public using (true);
create policy tags_insert on public.listing_tags for INSERT to public with check (true);
create policy services_public_read on public.services for SELECT to public using (true);
create policy "user insert service" on public.services for INSERT to public with check ((auth.uid() IS NOT NULL));
create policy featured_public_read on public.featured_listings for SELECT to public using (true);
create policy "public read featured" on public.featured_listings for SELECT to public using (true);
create policy "owner insert featured" on public.featured_listings for INSERT to public with check ((listing_id IN (SELECT listings.id FROM listings WHERE (listings.user_id = auth.uid()))));
create policy users_insert_own on public.users for INSERT to public with check (true);
create policy users_read_own on public.users for SELECT to public using (true);
create policy "anon can insert user" on public.users for INSERT to anon with check (true);
create policy "anon can read user" on public.users for SELECT to anon using (true);
create policy "Public profiles are viewable by everyone." on public.users for SELECT to public using (true);
create policy "Users can update own profile." on public.users for UPDATE to public using ((auth.uid() = id));
create policy otp_insert on public.otp_codes for INSERT to public with check (true);
create policy otp_read on public.otp_codes for SELECT to public using (true);
create policy otp_update on public.otp_codes for UPDATE to public using (true);
create policy "anon can insert otp" on public.otp_codes for INSERT to anon with check (true);
create policy "anon can read otp" on public.otp_codes for SELECT to anon using (true);
create policy "anon can update otp" on public.otp_codes for UPDATE to anon using (true);
create policy "No access for anon users" on public.otp_codes as RESTRICTIVE for ALL to anon using (false);
create policy legal_insert on public.legal_agreements for INSERT to public with check (true);
create policy "public read packages" on public.ad_packages for SELECT to public using ((active = true));
create policy "owner read transactions" on public.wallet_transactions for SELECT to public using ((user_id = auth.uid()));
create policy "owner insert transactions" on public.wallet_transactions for INSERT to public with check ((user_id = auth.uid()));
create policy "public read reviews" on public.workshop_reviews for SELECT to public using (true);
create policy "auth insert review" on public.workshop_reviews for INSERT to public with check ((auth.uid() = user_id));
create policy "public read ads" on public.site_ads for SELECT to public using ((active = true));
create policy "anon all notifications" on public.notifications for ALL to public using (true) with check (true);
create policy "Users can view own favorites" on public.favorites for SELECT to public using ((auth.uid() = user_id));
create policy "Users can insert own favorites" on public.favorites for INSERT to public with check ((auth.uid() = user_id));
create policy "Users can delete own favorites" on public.favorites for DELETE to public using ((auth.uid() = user_id));
create policy "Users can view their own chats" on public.chats for SELECT to public using (((auth.uid() = buyer_id) OR (auth.uid() = seller_id)));
create policy "Users can create chats as buyers" on public.chats for INSERT to public with check ((auth.uid() = buyer_id));
create policy "Users can view messages in their chats" on public.messages for SELECT to public using ((EXISTS (SELECT 1 FROM chats c WHERE ((c.id = messages.chat_id) AND ((c.buyer_id = auth.uid()) OR (c.seller_id = auth.uid()))))));
create policy "Users can insert messages in their chats" on public.messages for INSERT to public with check (((auth.uid() = sender_id) AND (EXISTS (SELECT 1 FROM chats c WHERE ((c.id = messages.chat_id) AND ((c.buyer_id = auth.uid()) OR (c.seller_id = auth.uid())))))));
create policy "Users can update messages in their chats" on public.messages for UPDATE to public using ((EXISTS (SELECT 1 FROM chats c WHERE ((c.id = messages.chat_id) AND ((c.buyer_id = auth.uid()) OR (c.seller_id = auth.uid()))))));
create policy "Service images are viewable by everyone" on public.service_images for SELECT to public using (true);
create policy "Owners can insert images for their services" on public.service_images for INSERT to public with check ((auth.uid() IN (SELECT services.user_id FROM services WHERE (services.id = service_images.service_id))));
create policy "Owners can delete images for their services" on public.service_images for DELETE to public using ((auth.uid() IN (SELECT services.user_id FROM services WHERE (services.id = service_images.service_id))));
create policy "Owners can update images for their services" on public.service_images for UPDATE to public using ((auth.uid() IN (SELECT services.user_id FROM services WHERE (services.id = service_images.service_id))));
create policy "Admins can view all logs" on public.admin_logs for SELECT to public using ((EXISTS (SELECT 1 FROM users WHERE ((users.id = auth.uid()) AND (users.is_admin = true)))));
create policy "Admins can insert logs" on public.admin_logs for INSERT to public with check ((EXISTS (SELECT 1 FROM users WHERE ((users.id = auth.uid()) AND (users.is_admin = true)))));
create policy "Reviews are viewable by everyone" on public.reviews for SELECT to public using (true);
create policy "Users can insert their own reviews" on public.reviews for INSERT to public with check ((auth.uid() = user_id));
create policy "Owners can update reviews to add replies" on public.reviews for UPDATE to public using ((auth.uid() IN (SELECT services.user_id FROM services WHERE (services.id = reviews.service_id))));
create policy "Admins can manage governorates" on public.governorates for ALL to public using ((EXISTS (SELECT 1 FROM users WHERE ((users.id = auth.uid()) AND (users.is_admin = true)))));
create policy enable_read_governorates on public.governorates for SELECT to public using (true);
create policy "Anyone can view system settings" on public.system_settings for SELECT to public using (true);
create policy "Admins can manage system settings" on public.system_settings for ALL to public using ((EXISTS (SELECT 1 FROM users WHERE ((users.id = auth.uid()) AND (users.is_admin = true)))));

-- Grants (as live). Every public table has REFERENCES, TRIGGER, TRUNCATE for both anon and authenticated.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('grant references, trigger, truncate on public.%I to anon, authenticated', t);
  end loop;
end $$;
grant select on public.ad_packages, public.service_categories, public.listing_tags, public.listing_images,
  public.featured_listings, public.listings, public.workshop_reviews, public.site_ads, public.services,
  public.governorates to anon;
grant select on public.ad_packages, public.service_categories, public.listing_tags, public.listing_images,
  public.featured_listings, public.listings, public.workshop_reviews, public.site_ads, public.services
  to authenticated;
grant insert, select, update on public.otp_codes, public.users, public.notifications to anon;
grant select on public.otp_codes, public.users to authenticated;
grant insert, select, update on public.notifications to authenticated;
grant insert, select, update, delete on public.favorites to anon, authenticated;
grant insert, select on public.wallet_transactions, public.featured_listings, public.workshop_reviews to authenticated;
grant insert, update on public.services to authenticated;
-- No grants at all (besides references/trigger/truncate) on: legal_agreements, chats, messages,
-- service_images, admin_logs, system_settings, reviews; governorates has no SELECT for authenticated.
