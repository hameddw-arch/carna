-- 47: workshop plans give exactly what they say.
--   1. workshop_paid_tiers(): which active workshops have a live paid plan now.
--      services.subscription_tier is set at purchase and never cleared, so a
--      workshop stayed «مميزة» after its 30 days. The site now reads this
--      function instead; the column is left as it is.
--   2. pick_gold_inspection_workshop(governorate): one gold workshop, at random,
--      for the inspection place on a car page. Used only when no
--      inspection_priority campaign fits there.
--   3. The feature texts of the three workshop plans. Prices, durations and
--      photo limits are not touched.
-- Both functions return only fields that are already public.
--
-- Rollback:
--   begin;
--   drop function if exists public.workshop_paid_tiers();
--   drop function if exists public.pick_gold_inspection_workshop(text);
--   update public.plans set features = '[{"text":"صفحة ورشة","included":true},{"text":"صورة واحدة","included":true},{"text":"أولوية في البحث","included":false},{"text":"إحصائيات","included":false}]' where code = 'ws_free';
--   update public.plans set features = '[{"text":"ظهور أعلى","included":true},{"text":"10 صور","included":true},{"text":"إحصائيات الزيارات والواتساب","included":true},{"text":"شارة «مميزة»","included":true}]' where code = 'ws_featured';
--   update public.plans set features = '[{"text":"كل ما سبق","included":true},{"text":"أولوية في «اطلب فحص السيارة»","included":true},{"text":"ظهور في الرئيسية","included":true}]' where code = 'ws_gold';
--   commit;
begin;

create or replace function public.workshop_paid_tiers()
returns table (service_id uuid, tier text)
language sql stable security definer
set search_path = public, pg_temp as $$
  select distinct on (s.id) s.id, case p.code when 'ws_gold' then 'gold' else 'featured' end
    from public.subscriptions x
    join public.plans p on p.id = x.plan_id
    join public.services s on s.id = x.target_id
   where x.target_type = 'workshop'
     and x.status = 'active'
     and (x.ends_at is null or x.ends_at > now())
     and p.code in ('ws_featured', 'ws_gold')
     and s.status = 'active'
   order by s.id, x.ends_at desc nulls last
$$;
revoke all on function public.workshop_paid_tiers() from public;
grant execute on function public.workshop_paid_tiers() to anon, authenticated;

create or replace function public.pick_gold_inspection_workshop(p_governorate text)
returns table (service_id uuid, service_name text, service_city text, service_logo text)
language sql volatile security definer
set search_path = public, pg_temp as $$
  select s.id, s.name, s.city, s.logo_url
    from public.workshop_paid_tiers() t
    join public.services s on s.id = t.service_id
   where t.tier = 'gold' and s.city = p_governorate
   order by random()
   limit 1
$$;
revoke all on function public.pick_gold_inspection_workshop(text) from public;
grant execute on function public.pick_gold_inspection_workshop(text) to anon, authenticated;

update public.plans set features = '[
  {"text":"صفحة ورشة","included":true},
  {"text":"صورة واحدة","included":true},
  {"text":"إحصائيات الزيارات والواتساب","included":true},
  {"text":"ظهور أعلى في دليل الورشات","included":false},
  {"text":"شارة «مميزة»","included":false}]'
 where code = 'ws_free';

update public.plans set features = '[
  {"text":"ظهور أعلى في دليل الورشات","included":true},
  {"text":"شارة «مميزة» على ورشتك","included":true},
  {"text":"10 صور","included":true},
  {"text":"إحصائيات الزيارات والواتساب","included":true}]'
 where code = 'ws_featured';

update public.plans set features = '[
  {"text":"كل ميزات باقة «مميزة»","included":true},
  {"text":"20 صورة","included":true},
  {"text":"ظهور قبل باقة «مميزة» في الدليل","included":true},
  {"text":"ظهور في الصفحة الرئيسية","included":true},
  {"text":"اقتراح ورشتك للفحص في إعلانات السيارات بمحافظتك","included":true}]'
 where code = 'ws_gold';

commit;
