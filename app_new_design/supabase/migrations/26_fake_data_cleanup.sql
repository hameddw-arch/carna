-- =============================================================================
-- 26 — P1-06: remove fake promises and placeholder data
--   1. listings.inspected_at: set only by an admin (a workshop flow can come
--      later through a SECURITY DEFINER RPC). The car page shows «مفحوصة»
--      only when it is set.
--   2. listings_guard: owners cannot set or clear inspected_at.
--   3. Public contact/payment settings, empty by default. The UI hides any
--      button or line whose setting has no value.
-- =============================================================================

alter table public.listings add column if not exists inspected_at timestamptz;

create or replace function public.listings_guard()
returns trigger language plpgsql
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
  return new;
end $$;

insert into public.system_settings (key, value, description) values
  ('admin_whatsapp',  'null'::jsonb, 'رقم واتساب الإدارة (فارغ = يُخفى زر واتساب)'),
  ('support_phone',   'null'::jsonb, 'رقم هاتف الدعم (فارغ = يُخفى زر الاتصال)'),
  ('payment_methods', '[]'::jsonb,   'طرق شحن المحفظة: مصفوفة {id, name, icon, number, instructions} (فارغة = لا طرق معروضة)'),
  ('social_links',    '{}'::jsonb,   'روابط التواصل الاجتماعي {facebook, instagram, ...} بروابط https (فارغة = لا تُعرض)')
on conflict (key) do nothing;

-- =============================================================================
-- Rollback (manual):
--   begin;
--   -- re-run the listings_guard definition from migration 24
--   delete from public.system_settings
--    where key in ('admin_whatsapp', 'support_phone', 'payment_methods', 'social_links');
--   alter table public.listings drop column if exists inspected_at;
--   commit;
-- =============================================================================
