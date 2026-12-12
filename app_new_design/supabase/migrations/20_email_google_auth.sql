-- =============================================================================
-- 20: let accounts sign up with email or Google, not only by phone.
--
-- Until now every account came from SMS OTP, so public.users.phone was NOT NULL
-- and handle_new_user copied only auth.users.phone. An email or Google sign-up
-- has no phone, so the insert failed and Supabase answered
-- "Database error saving new user".
--
--   * users.phone becomes nullable (the unique constraint stays; NULLs never clash).
--   * users.email is added and filled by the trigger. Users cannot write it
--     (the column grant in 14 covers only name, avatar_url) and only the owner
--     and admins can read it (users_select_own_or_admin). public_profiles does
--     not include it.
--   * The trigger also takes the display name and picture Google sends.
--
-- Rollback (only once no row has phone IS NULL):
--   restore handle_new_user from 14_security_baseline.sql;
--   alter table public.users drop column email;
--   alter table public.users alter column phone set not null;
-- =============================================================================

alter table public.users alter column phone drop not null;
alter table public.users add column if not exists email text;

-- Existing accounts: copy the email auth already holds (none expected today).
update public.users p
   set email = u.email
  from auth.users u
 where u.id = p.id and p.email is null and u.email is not null;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  insert into public.users (id, phone, email, name, avatar_url, verified, wallet_balance, is_admin)
  values (
    new.id,
    nullif(new.phone, ''),
    nullif(new.email, ''),
    nullif(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), ''),
    nullif(coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'), ''),
    true, 0, false
  )
  on conflict (id) do nothing;
  return new;
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
