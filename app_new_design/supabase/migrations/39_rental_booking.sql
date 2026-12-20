-- =============================================================================
-- 39: P3-03 booking requests (no payment).
--
--   estimate_rental(car, pickup, return, with_driver)
--     Server-side estimate: the cheapest mix of daily / weekly / monthly prices
--     covering the rental days (a week or month may cover fewer days if that is
--     cheaper), plus the driver per day when asked. Public: it only reads data
--     that is already public for visible cars.
--
--   create_rental_request(...)
--     The only way to create a request (insert stays revoked from clients, 37).
--     Signed-in, active account with a phone on file (set_my_phone, 21): the
--     phone is taken from the account, never from the client. The estimate is
--     computed here and stored. The office owner gets a notification.
--     Limits: 10 requests per customer per day, an office cannot book its own car,
--     no second open request for the same car and dates.
--
--   set_rental_request_status(id, status)
--     Office owner: sent -> confirmed | cancelled, confirmed -> completed | cancelled.
--     Customer: may cancel own request while sent or confirmed.
--     The other side is notified. A completed request lets the customer review
--     the office (rental_reviews_guard, 37).
--
-- Carna never receives or forwards money between customer and office.
--
-- Rollback:
--   drop function if exists public.set_rental_request_status(uuid, text);
--   drop function if exists public.create_rental_request(uuid, date, date, boolean, text, text, boolean, text);
--   drop function if exists public.estimate_rental(uuid, date, date, boolean);
--   drop function if exists public.rental_estimate_core(numeric, numeric, numeric, integer);
-- =============================================================================
begin;

-- Pure price core, shared by both RPCs. Dynamic programming over days:
-- best(n) = min(best(n-1)+day, best(max(n-7,0))+week, best(max(n-30,0))+month).
create or replace function public.rental_estimate_core(
  p_day numeric, p_week numeric, p_month numeric, p_days integer)
returns jsonb language plpgsql immutable
set search_path = public, pg_temp as $$
declare
  best numeric[];
  pick text[];
  n integer;
  c numeric;
  v_days integer := 0; v_weeks integer := 0; v_months integer := 0;
begin
  if p_day is null or p_day <= 0 or p_days is null or p_days < 1 then
    raise exception 'INVALID_ESTIMATE_INPUT' using errcode = 'P0001';
  end if;
  best := array_fill(0::numeric, array[p_days + 1]);   -- best[n+1] = cost for n days
  pick := array_fill(''::text, array[p_days + 1]);
  for n in 1..p_days loop
    best[n + 1] := best[n] + p_day; pick[n + 1] := 'd';
    if p_week is not null and p_week > 0 then
      c := best[greatest(n - 7, 0) + 1] + p_week;
      if c < best[n + 1] then best[n + 1] := c; pick[n + 1] := 'w'; end if;
    end if;
    if p_month is not null and p_month > 0 then
      c := best[greatest(n - 30, 0) + 1] + p_month;
      if c < best[n + 1] then best[n + 1] := c; pick[n + 1] := 'm'; end if;
    end if;
  end loop;
  n := p_days;
  while n > 0 loop
    case pick[n + 1]
      when 'd' then v_days := v_days + 1; n := n - 1;
      when 'w' then v_weeks := v_weeks + 1; n := greatest(n - 7, 0);
      else v_months := v_months + 1; n := greatest(n - 30, 0);
    end case;
  end loop;
  return jsonb_build_object('rent', best[p_days + 1], 'months', v_months, 'weeks', v_weeks, 'days', v_days);
end $$;
revoke all on function public.rental_estimate_core(numeric, numeric, numeric, integer) from public, anon, authenticated;

create or replace function public.estimate_rental(
  p_car_id uuid, p_pickup date, p_return date, p_with_driver boolean default false)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare
  v_car public.rental_cars%rowtype;
  v_today date := (now() at time zone 'Asia/Damascus')::date;
  v_n integer;
  v_core jsonb;
  v_driver numeric := 0;
begin
  select * into v_car from public.rental_cars where id = p_car_id;
  if not found or not v_car.is_active or not public.rental_office_visible(v_car.office_id) then
    raise exception 'CAR_NOT_AVAILABLE' using errcode = 'P0002';
  end if;
  if p_pickup is null or p_return is null or p_return < p_pickup then
    raise exception 'INVALID_DATES' using errcode = 'P0001';
  end if;
  if p_pickup < v_today or p_pickup > v_today + 365 then
    raise exception 'PICKUP_OUT_OF_RANGE' using errcode = 'P0001';
  end if;
  v_n := greatest(p_return - p_pickup, 1);   -- same-day return counts as one day
  if v_n > 180 then raise exception 'RENTAL_TOO_LONG' using errcode = 'P0001'; end if;
  if coalesce(p_with_driver, false) then
    if not v_car.with_driver_available then raise exception 'DRIVER_NOT_AVAILABLE' using errcode = 'P0001'; end if;
    v_driver := coalesce(v_car.driver_price_day, 0) * v_n;
  elsif not v_car.without_driver_available then
    raise exception 'DRIVER_REQUIRED' using errcode = 'P0001';
  end if;
  v_core := public.rental_estimate_core(v_car.price_day, v_car.price_week, v_car.price_month, v_n);
  return v_core || jsonb_build_object(
    'rental_days', v_n,
    'driver', v_driver,
    'total', (v_core->>'rent')::numeric + v_driver,
    'currency', 'SYP');
end $$;
revoke all on function public.estimate_rental(uuid, date, date, boolean) from public;
grant execute on function public.estimate_rental(uuid, date, date, boolean) to anon, authenticated;

create or replace function public.create_rental_request(
  p_car_id uuid, p_pickup date, p_return date, p_with_driver boolean,
  p_pickup_location text, p_notes text, p_is_expat boolean, p_name text)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_user public.users%rowtype;
  v_car public.rental_cars%rowtype;
  v_office public.rental_offices%rowtype;
  v_est jsonb;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_loc text := nullif(btrim(coalesce(p_pickup_location, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'account_inactive' using errcode = '42501'; end if;
  select * into v_user from public.users where id = v_uid;
  if v_user.phone is null or btrim(v_user.phone) = '' then
    raise exception 'PHONE_REQUIRED' using errcode = 'P0001';
  end if;
  v_name := coalesce(v_name, nullif(btrim(coalesce(v_user.name, '')), ''));
  if v_name is null or char_length(v_name) not between 2 and 80 then
    raise exception 'NAME_REQUIRED' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_loc, '')) > 200 or char_length(coalesce(v_notes, '')) > 1000 then
    raise exception 'TEXT_TOO_LONG' using errcode = 'P0001';
  end if;

  -- estimate_rental checks the car is visible, the dates and the driver option.
  v_est := public.estimate_rental(p_car_id, p_pickup, p_return, coalesce(p_with_driver, false));
  select * into v_car from public.rental_cars where id = p_car_id;
  select * into v_office from public.rental_offices where id = v_car.office_id;
  if v_office.owner_user_id = v_uid then raise exception 'OWN_OFFICE' using errcode = 'P0001'; end if;

  -- Serialise this customer's requests so the limits below hold under concurrency.
  perform pg_advisory_xact_lock(hashtextextended('rental_request:' || v_uid::text, 0));
  if (select count(*) from public.rental_requests
       where customer_user_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.rental_requests
              where customer_user_id = v_uid and rental_car_id = p_car_id
                and pickup_date = p_pickup and return_date = p_return
                and status in ('sent', 'confirmed')) then
    raise exception 'DUPLICATE_REQUEST' using errcode = 'P0001';
  end if;

  insert into public.rental_requests (rental_car_id, customer_user_id, customer_name, customer_phone,
    is_expat, pickup_date, return_date, pickup_location, with_driver, notes, estimated_total, status)
  values (p_car_id, v_uid, v_name, v_user.phone, coalesce(p_is_expat, false), p_pickup, p_return,
    v_loc, coalesce(p_with_driver, false), v_notes, (v_est->>'total')::numeric, 'sent')
  returning id into v_id;

  insert into public.notifications (user_id, type, payload)
  values (v_office.owner_user_id, 'rental_request_new',
          jsonb_build_object(
            'text', format('طلب حجز جديد: %s %s من %s إلى %s', v_car.make, v_car.model,
                           to_char(p_pickup, 'YYYY-MM-DD'), to_char(p_return, 'YYYY-MM-DD')),
            'request_id', v_id, 'link', '/rent/dashboard?tab=requests'));

  return jsonb_build_object(
    'id', v_id,
    'estimate', v_est,
    'customer_name', v_name,
    'customer_phone', v_user.phone,
    'office_whatsapp', coalesce(nullif(v_office.whatsapp, ''), v_office.phone));
end $$;
revoke all on function public.create_rental_request(uuid, date, date, boolean, text, text, boolean, text) from public, anon;
grant execute on function public.create_rental_request(uuid, date, date, boolean, text, text, boolean, text) to authenticated;

create or replace function public.set_rental_request_status(p_id uuid, p_status text)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_req public.rental_requests%rowtype;
  v_car public.rental_cars%rowtype;
  v_owner uuid;
  v_is_owner boolean;
  v_is_customer boolean;
  v_title text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'account_inactive' using errcode = '42501'; end if;
  if p_status not in ('confirmed', 'cancelled', 'completed') then
    raise exception 'INVALID_STATUS' using errcode = 'P0001';
  end if;

  select * into v_req from public.rental_requests where id = p_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into v_car from public.rental_cars where id = v_req.rental_car_id;
  select owner_user_id into v_owner from public.rental_offices where id = v_car.office_id;
  v_is_owner := v_owner = v_uid;
  v_is_customer := v_req.customer_user_id = v_uid;
  if not v_is_owner and not v_is_customer then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_is_owner then
    if not ((v_req.status = 'sent' and p_status in ('confirmed', 'cancelled'))
         or (v_req.status = 'confirmed' and p_status in ('completed', 'cancelled'))) then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;
  else
    if not (p_status = 'cancelled' and v_req.status in ('sent', 'confirmed')) then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;
  end if;

  update public.rental_requests set status = p_status where id = p_id;

  v_title := v_car.make || ' ' || v_car.model;
  if v_is_owner and v_req.customer_user_id is not null then
    insert into public.notifications (user_id, type, payload)
    values (v_req.customer_user_id, 'rental_request_' || p_status,
            jsonb_build_object(
              'text', case p_status
                        when 'confirmed' then format('أكّد المكتب طلب حجز %s من %s', v_title, to_char(v_req.pickup_date, 'YYYY-MM-DD'))
                        when 'completed' then format('اكتمل إيجار %s. يمكنك الآن تقييم المكتب', v_title)
                        else format('ألغى المكتب طلب حجز %s', v_title) end,
              'request_id', p_id, 'link', '/dashboard/rentals'));
  elsif v_is_customer then
    insert into public.notifications (user_id, type, payload)
    values (v_owner, 'rental_request_cancelled_by_customer',
            jsonb_build_object('text', format('ألغى الزبون طلب حجز %s من %s', v_title, to_char(v_req.pickup_date, 'YYYY-MM-DD')),
                               'request_id', p_id, 'link', '/rent/dashboard?tab=requests'));
  end if;

  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;
revoke all on function public.set_rental_request_status(uuid, text) from public, anon;
grant execute on function public.set_rental_request_status(uuid, text) to authenticated;

commit;
