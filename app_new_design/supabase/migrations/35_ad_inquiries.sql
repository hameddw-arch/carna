-- 35_ad_inquiries.sql — P2-07: «أعلن معنا» inquiries
--
-- 1. ad_inquiries: one row per message sent from /advertise. Visitors (signed in
--    or not) never touch the table directly: they call submit_ad_inquiry, which
--    validates every field and limits how often one phone or one account can
--    send. Only admins read rows (RLS) and change them (admin_update_ad_inquiry).
-- 2. submit_ad_inquiry(name, phone, business, ad_type, message): returns the new id.
--    Errors: INVALID_NAME, INVALID_PHONE, INVALID_MESSAGE, INVALID_TYPE, TOO_MANY.
-- 3. admin_update_ad_inquiry(id, status, note): new → contacted → closed, with an
--    optional private note. Nothing is ever deleted.
--
-- Rollback:
--   drop function if exists public.admin_update_ad_inquiry(uuid, text, text);
--   drop function if exists public.submit_ad_inquiry(text, text, text, text, text);
--   -- the table is kept (no data deletion); to stop new rows the two functions above are enough.

begin;

create table if not exists public.ad_inquiries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.users(id) on delete set null,
  name        text not null check (char_length(name) between 2 and 80),
  phone       text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  business    text check (business is null or char_length(business) <= 120),
  ad_type     text references public.promotion_prices(type),
  message     text not null check (char_length(message) between 10 and 1000),
  status      text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  admin_note  text check (admin_note is null or char_length(admin_note) <= 500),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid
);

create index if not exists ad_inquiries_status_created_idx on public.ad_inquiries (status, created_at desc);
create index if not exists ad_inquiries_phone_created_idx on public.ad_inquiries (phone, created_at);

alter table public.ad_inquiries enable row level security;
revoke all on public.ad_inquiries from anon, authenticated;
grant select on public.ad_inquiries to authenticated;

drop policy if exists ad_inquiries_admin_select on public.ad_inquiries;
create policy ad_inquiries_admin_select on public.ad_inquiries
  for select to authenticated using (public.is_admin());

create or replace function public.submit_ad_inquiry(
  p_name text, p_phone text, p_business text, p_ad_type text, p_message text
) returns uuid
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_name  text := btrim(coalesce(p_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[\s\-()]', '', 'g');
  v_biz   text := nullif(btrim(coalesce(p_business, '')), '');
  v_type  text := nullif(btrim(coalesce(p_ad_type, '')), '');
  v_msg   text := btrim(coalesce(p_message, ''));
  v_uid   uuid := auth.uid();
  v_id    uuid;
begin
  if char_length(v_name) not between 2 and 80 then raise exception 'INVALID_NAME' using errcode = '22023'; end if;
  if v_phone !~ '^\+?[0-9]{7,15}$' then raise exception 'INVALID_PHONE' using errcode = '22023'; end if;
  if char_length(v_msg) not between 10 and 1000 then raise exception 'INVALID_MESSAGE' using errcode = '22023'; end if;
  if v_biz is not null and char_length(v_biz) > 120 then raise exception 'INVALID_NAME' using errcode = '22023'; end if;
  if v_type is not null and not exists (select 1 from public.promotion_prices where type = v_type) then
    raise exception 'INVALID_TYPE' using errcode = '22023';
  end if;

  -- Flood limits: 3 a day per phone, 5 a day per account, 300 an hour overall.
  if (select count(*) from public.ad_inquiries where phone = v_phone and created_at > now() - interval '1 day') >= 3
     or (v_uid is not null and (select count(*) from public.ad_inquiries where user_id = v_uid and created_at > now() - interval '1 day') >= 5)
     or (select count(*) from public.ad_inquiries where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'TOO_MANY' using errcode = '22023';
  end if;

  insert into public.ad_inquiries (user_id, name, phone, business, ad_type, message)
  values (v_uid, v_name, v_phone, v_biz, v_type, v_msg)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.submit_ad_inquiry(text, text, text, text, text) from public;
grant execute on function public.submit_ad_inquiry(text, text, text, text, text) to anon, authenticated;

create or replace function public.admin_update_ad_inquiry(p_id uuid, p_status text, p_note text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status not in ('new', 'contacted', 'closed') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'INVALID_NOTE' using errcode = '22023'; end if;
  update public.ad_inquiries
     set status = p_status, admin_note = v_note, handled_at = now(), handled_by = auth.uid()
   where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.admin_update_ad_inquiry(uuid, text, text) from public, anon;
grant execute on function public.admin_update_ad_inquiry(uuid, text, text) to authenticated;

commit;
