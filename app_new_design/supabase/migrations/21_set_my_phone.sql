-- =============================================================================
-- 21: every account has a contact phone, set by its owner through one RPC.
--
-- Since 20, accounts can be created with Google or email and start without a
-- phone. The site asks for one right after the first sign-in, before any
-- protected page. users.phone stays outside the column grant (14), so the only
-- write path is set_my_phone(), which:
--   * accepts 09xxxxxxxx, 9639xxxxxxxx, +9639xxxxxxxx, 009639xxxxxxxx
--     (spaces and dashes ignored) and stores 9639xxxxxxxx, the format Supabase
--     Auth uses for SMS sign-ins;
--   * refuses a number another account already holds, in any stored format;
--   * refuses banned or deactivated accounts.
-- The number is not verified by SMS: no SMS provider reaches Syria yet.
--
-- Rollback: drop function public.set_my_phone(text);
-- =============================================================================

create or replace function public.set_my_phone(p_phone text)
returns text language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone  text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not public.is_active_user() then
    raise exception 'account_inactive' using errcode = '42501';
  end if;

  if v_digits ~ '^09\d{8}$' then
    v_phone := '963' || substr(v_digits, 2);
  elsif v_digits ~ '^9639\d{8}$' then
    v_phone := v_digits;
  elsif v_digits ~ '^009639\d{8}$' then
    v_phone := substr(v_digits, 3);
  else
    raise exception 'invalid_phone' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.users
    where id <> auth.uid()
      and phone in (v_phone, '+' || v_phone, '0' || substr(v_phone, 4))
  ) then
    raise exception 'phone_taken' using errcode = '23505';
  end if;

  update public.users set phone = v_phone where id = auth.uid();
  return v_phone;
end $$;

revoke all on function public.set_my_phone(text) from public, anon;
grant execute on function public.set_my_phone(text) to authenticated;
