-- 37_rentals.sql — P3-01: car rental through offices (data and RLS)
--
-- Carna lists rental offices and their cars and passes booking requests to the office.
-- It takes no money: prices are what the office asks, in SYP (decision 2026-12-20,
-- the user chose SYP only, against the spec's USD default).
--
--   rental_offices          one per owner. Enters as pending; only the admin approves,
--                           verifies or suspends (rental_offices_guard).
--   rental_office_licenses  the licence image key, private: owner and admin only. It is
--                           kept out of rental_offices because approved offices are
--                           readable by everyone.
--   rental_cars             SYP prices; the number of active cars is capped by the office
--                           plan (plans.limits.max_listings, audience rental_office;
--                           ro_free when there is no live subscription).
--   rental_car_images       like listing_images, at most 10 per car.
--   rental_office_services  airport pickups, one-way trips, weddings, vans.
--   rental_requests         read-only for clients here; written by RPCs in P3-03.
--   rental_reviews          one per completed request, by that request's customer.
--
-- Rollback (keeps the data; the tables stay until someone drops them on purpose):
--   drop trigger if exists trg_rental_offices_guard on public.rental_offices;
--   drop trigger if exists trg_rental_cars_guard on public.rental_cars;
--   drop trigger if exists trg_rental_car_images_limit on public.rental_car_images;
--   drop trigger if exists trg_rental_reviews_guard on public.rental_reviews;
--   drop function if exists public.rental_offices_guard(), public.rental_cars_guard(),
--     public.rental_car_images_limit(), public.rental_reviews_guard(),
--     public.rental_office_max_cars(uuid), public.rental_office_visible(uuid),
--     public.rental_office_owned(uuid), public.rental_review_office(uuid);

begin;

-- 1. Tables -------------------------------------------------------------------------
create table if not exists public.rental_offices (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references public.users(id),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  governorate text not null,
  address text check (address is null or char_length(address) <= 200),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  phone text,
  whatsapp text,
  working_hours jsonb not null default '{}'::jsonb,
  license_number text check (license_number is null or char_length(license_number) <= 60),
  logo_url text,
  description text check (description is null or char_length(description) <= 2000),
  verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended')),
  reject_reason text,
  created_at timestamptz not null default now()
);
create index if not exists rental_offices_gov_idx on public.rental_offices (governorate) where status = 'approved';

create table if not exists public.rental_office_licenses (
  office_id uuid primary key references public.rental_offices(id),
  license_image_key text not null check (char_length(license_image_key) <= 300),
  uploaded_at timestamptz not null default now()
);

create table if not exists public.rental_cars (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.rental_offices(id),
  make text not null,
  model text not null,
  year integer check (year is null or year between 1980 and 2100),
  body_type text,
  transmission text,
  fuel text,
  seats smallint check (seats is null or seats between 1 and 60),
  color text,
  price_day numeric(14,0) not null check (price_day > 0),
  price_week numeric(14,0) check (price_week is null or price_week > 0),
  price_month numeric(14,0) check (price_month is null or price_month > 0),
  currency text not null default 'SYP' check (currency = 'SYP'),
  with_driver_available boolean not null default false,
  driver_price_day numeric(14,0) check (driver_price_day is null or driver_price_day >= 0),
  without_driver_available boolean not null default true,
  deposit_amount numeric(14,0) check (deposit_amount is null or deposit_amount >= 0),
  daily_km_limit integer check (daily_km_limit is null or daily_km_limit > 0),
  extra_km_price numeric(14,0) check (extra_km_price is null or extra_km_price >= 0),
  insurance_type text not null default 'بدون' check (insurance_type in ('شامل', 'ضد الغير', 'بدون')),
  min_driver_age smallint not null default 21 check (min_driver_age between 18 and 80),
  required_documents text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (with_driver_available or without_driver_available),
  check (not with_driver_available or driver_price_day is not null)
);
create index if not exists rental_cars_office_idx on public.rental_cars (office_id);
create index if not exists rental_cars_active_price_idx on public.rental_cars (price_day) where is_active;

create table if not exists public.rental_car_images (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.rental_cars(id),
  url text not null,
  "order" integer not null default 0
);
create index if not exists rental_car_images_car_idx on public.rental_car_images (car_id, "order");

create table if not exists public.rental_office_services (
  office_id uuid not null references public.rental_offices(id),
  service text not null check (service in ('airport_damascus', 'airport_aleppo', 'one_way_intercity', 'weddings', 'vans_trips')),
  price_note text check (price_note is null or char_length(price_note) <= 200),
  primary key (office_id, service)
);

create table if not exists public.rental_requests (
  id uuid primary key default gen_random_uuid(),
  rental_car_id uuid not null references public.rental_cars(id),
  customer_user_id uuid references public.users(id),
  customer_name text not null check (char_length(btrim(customer_name)) between 2 and 80),
  customer_phone text not null check (char_length(customer_phone) between 6 and 20),
  is_expat boolean not null default false,
  pickup_date date not null,
  return_date date not null,
  pickup_location text check (pickup_location is null or char_length(pickup_location) <= 200),
  with_driver boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  estimated_total numeric(14,0),
  status text not null default 'sent' check (status in ('sent', 'confirmed', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  check (return_date >= pickup_date)
);
create index if not exists rental_requests_car_idx on public.rental_requests (rental_car_id, created_at desc);
create index if not exists rental_requests_customer_idx on public.rental_requests (customer_user_id, created_at desc);

create table if not exists public.rental_reviews (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.rental_offices(id),
  request_id uuid not null unique references public.rental_requests(id),
  customer_user_id uuid not null references public.users(id),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists rental_reviews_office_idx on public.rental_reviews (office_id, created_at desc);

-- 2. Helpers (SECURITY DEFINER so policies on one table can look at another) ---------
create or replace function public.rental_office_visible(p_office_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (select 1 from public.rental_offices o
                  where o.id = p_office_id
                    and (o.status = 'approved' or o.owner_user_id = auth.uid() or public.is_admin()))
$$;

create or replace function public.rental_office_owned(p_office_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (select 1 from public.rental_offices o
                  where o.id = p_office_id and o.owner_user_id = auth.uid())
$$;

create or replace function public.rental_office_max_cars(p_office_id uuid)
returns integer language sql stable security definer
set search_path = public, pg_temp as $$
  -- null means no limit (ro_pro). Falls back to ro_free, then to 3.
  select case
    when s.plan_id is not null then (s.limits->>'max_listings')::int
    else coalesce((select (limits->>'max_listings')::int from public.plans where code = 'ro_free'), 3)
  end
  from (select 1) d
  left join lateral (
    select s.plan_id, p.limits
      from public.subscriptions s join public.plans p on p.id = s.plan_id
     where s.target_type = 'rental_office' and s.target_id = p_office_id
       and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
     order by s.ends_at desc nulls last limit 1) s on true
$$;

revoke all on function public.rental_office_visible(uuid) from public;
revoke all on function public.rental_office_owned(uuid) from public;
revoke all on function public.rental_office_max_cars(uuid) from public, anon;
grant execute on function public.rental_office_visible(uuid) to anon, authenticated;
grant execute on function public.rental_office_owned(uuid) to anon, authenticated;
grant execute on function public.rental_office_max_cars(uuid) to authenticated;

-- 3. Guards -------------------------------------------------------------------------
create or replace function public.rental_offices_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.owner_user_id := auth.uid();
    new.status        := 'pending';
    new.verified      := false;
    new.reject_reason := null;
    new.created_at    := now();
    return new;
  end if;
  new.owner_user_id := old.owner_user_id;
  new.status        := old.status;
  new.verified      := old.verified;
  new.reject_reason := old.reject_reason;
  new.created_at    := old.created_at;
  return new;
end $$;

drop trigger if exists trg_rental_offices_guard on public.rental_offices;
create trigger trg_rental_offices_guard before insert or update on public.rental_offices
  for each row execute function public.rental_offices_guard();

create or replace function public.rental_cars_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
declare v_max integer; v_count integer;
begin
  if tg_op = 'UPDATE' then
    new.office_id  := old.office_id;
    new.created_at := old.created_at;
  end if;
  if not public.is_client_write() or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
  end if;
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    v_max := public.rental_office_max_cars(new.office_id);
    if v_max is not null then
      select count(*) into v_count from public.rental_cars
       where office_id = new.office_id and is_active and id <> new.id;
      if v_count >= v_max then
        raise exception 'MAX_CARS:%', v_max using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_rental_cars_guard on public.rental_cars;
create trigger trg_rental_cars_guard before insert or update on public.rental_cars
  for each row execute function public.rental_cars_guard();

create or replace function public.rental_car_images_limit()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if public.is_client_write() and not public.is_admin()
     and (select count(*) from public.rental_car_images where car_id = new.car_id) >= 10 then
    raise exception 'MAX_IMAGES:10' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists trg_rental_car_images_limit on public.rental_car_images;
create trigger trg_rental_car_images_limit before insert on public.rental_car_images
  for each row execute function public.rental_car_images_limit();

-- A review only for a completed request of the same customer, for that car's office.
-- The lookup is a definer helper (the car may be paused by now); the guard itself runs
-- as the caller so is_client_write() sees the client role.
create or replace function public.rental_review_office(p_request_id uuid)
returns uuid language sql stable security definer
set search_path = public, pg_temp as $$
  select c.office_id
    from public.rental_requests r join public.rental_cars c on c.id = r.rental_car_id
   where r.id = p_request_id and r.customer_user_id = auth.uid() and r.status = 'completed'
$$;
revoke all on function public.rental_review_office(uuid) from public, anon;
grant execute on function public.rental_review_office(uuid) to authenticated;

create or replace function public.rental_reviews_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() then
    return new;
  end if;
  new.customer_user_id := auth.uid();
  new.created_at := now();
  new.office_id := public.rental_review_office(new.request_id);
  if new.office_id is null then
    raise exception 'REVIEW_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists trg_rental_reviews_guard on public.rental_reviews;
create trigger trg_rental_reviews_guard before insert on public.rental_reviews
  for each row execute function public.rental_reviews_guard();

-- 4. RLS ----------------------------------------------------------------------------
alter table public.rental_offices         enable row level security;
alter table public.rental_office_licenses enable row level security;
alter table public.rental_cars            enable row level security;
alter table public.rental_car_images      enable row level security;
alter table public.rental_office_services enable row level security;
alter table public.rental_requests        enable row level security;
alter table public.rental_reviews         enable row level security;

revoke truncate, references, trigger on public.rental_offices, public.rental_office_licenses,
  public.rental_cars, public.rental_car_images, public.rental_office_services,
  public.rental_requests, public.rental_reviews from anon, authenticated;
-- No deleting through the API: cars are paused with is_active, offices are suspended.
revoke delete on public.rental_offices, public.rental_office_licenses, public.rental_cars,
  public.rental_requests, public.rental_reviews from anon, authenticated;
-- Requests are written only by the P3-03 RPCs.
revoke insert, update on public.rental_requests from anon, authenticated;
revoke update on public.rental_reviews from anon, authenticated;

drop policy if exists rental_offices_select on public.rental_offices;
create policy rental_offices_select on public.rental_offices for select
  using (status = 'approved' or owner_user_id = auth.uid() or public.is_admin());
drop policy if exists rental_offices_insert on public.rental_offices;
create policy rental_offices_insert on public.rental_offices for insert to authenticated
  with check (owner_user_id = auth.uid() and public.is_active_user());
drop policy if exists rental_offices_update on public.rental_offices;
create policy rental_offices_update on public.rental_offices for update to authenticated
  using (owner_user_id = auth.uid() or public.is_admin())
  with check (owner_user_id = auth.uid() or public.is_admin());

drop policy if exists rental_office_licenses_select on public.rental_office_licenses;
create policy rental_office_licenses_select on public.rental_office_licenses for select to authenticated
  using (public.rental_office_owned(office_id) or public.is_admin());
drop policy if exists rental_office_licenses_write on public.rental_office_licenses;
create policy rental_office_licenses_write on public.rental_office_licenses for insert to authenticated
  with check (public.rental_office_owned(office_id));
drop policy if exists rental_office_licenses_update on public.rental_office_licenses;
create policy rental_office_licenses_update on public.rental_office_licenses for update to authenticated
  using (public.rental_office_owned(office_id)) with check (public.rental_office_owned(office_id));

drop policy if exists rental_cars_select on public.rental_cars;
create policy rental_cars_select on public.rental_cars for select
  using ((is_active and exists (select 1 from public.rental_offices o where o.id = office_id and o.status = 'approved'))
         or public.rental_office_owned(office_id) or public.is_admin());
drop policy if exists rental_cars_insert on public.rental_cars;
create policy rental_cars_insert on public.rental_cars for insert to authenticated
  with check (public.rental_office_owned(office_id) and public.is_active_user());
drop policy if exists rental_cars_update on public.rental_cars;
create policy rental_cars_update on public.rental_cars for update to authenticated
  using (public.rental_office_owned(office_id) or public.is_admin())
  with check (public.rental_office_owned(office_id) or public.is_admin());

drop policy if exists rental_car_images_select on public.rental_car_images;
create policy rental_car_images_select on public.rental_car_images for select
  using (exists (select 1 from public.rental_cars c where c.id = car_id));
drop policy if exists rental_car_images_write on public.rental_car_images;
create policy rental_car_images_write on public.rental_car_images for all to authenticated
  using (exists (select 1 from public.rental_cars c where c.id = car_id
                  and (public.rental_office_owned(c.office_id) or public.is_admin())))
  with check (exists (select 1 from public.rental_cars c where c.id = car_id
                  and (public.rental_office_owned(c.office_id) or public.is_admin())));

drop policy if exists rental_office_services_select on public.rental_office_services;
create policy rental_office_services_select on public.rental_office_services for select
  using (public.rental_office_visible(office_id));
drop policy if exists rental_office_services_write on public.rental_office_services;
create policy rental_office_services_write on public.rental_office_services for all to authenticated
  using (public.rental_office_owned(office_id) or public.is_admin())
  with check (public.rental_office_owned(office_id) or public.is_admin());

drop policy if exists rental_requests_select on public.rental_requests;
create policy rental_requests_select on public.rental_requests for select to authenticated
  using (customer_user_id = auth.uid()
         or exists (select 1 from public.rental_cars c where c.id = rental_car_id and public.rental_office_owned(c.office_id))
         or public.is_admin());

drop policy if exists rental_reviews_select on public.rental_reviews;
create policy rental_reviews_select on public.rental_reviews for select
  using (public.rental_office_visible(office_id));
drop policy if exists rental_reviews_insert on public.rental_reviews;
create policy rental_reviews_insert on public.rental_reviews for insert to authenticated
  with check (customer_user_id = auth.uid() and public.is_active_user());

commit;
