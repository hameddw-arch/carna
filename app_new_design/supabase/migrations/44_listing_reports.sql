-- 44_listing_reports.sql — «تبليغ عن الإعلان» (followups item 30)
--
-- 1. listing_reports: one row per report a signed-in user sends from a listing page.
--    Users never touch the table directly: they call submit_listing_report, which
--    validates the reason, refuses a report on one's own listing or on a listing
--    that is not live, and limits how often one account can report. A user sees
--    only their own reports; admins see all of them.
-- 2. submit_listing_report(listing_id, reason, details): returns the report id.
--    Reporting the same listing again updates the open report instead of adding one.
--    Errors: NOT_SIGNED_IN, INVALID_REASON, INVALID_DETAILS, NOT_FOUND, OWN_LISTING, TOO_MANY.
-- 3. admin_update_listing_report(id, status, note): open → resolved | dismissed (final),
--    with an optional private note. Nothing is ever deleted. Hiding the listing
--    itself stays the existing admin action on the listing.
--
-- Rollback:
--   drop function if exists public.admin_update_listing_report(uuid, text, text);
--   drop function if exists public.submit_listing_report(uuid, text, text);
--   -- the table is kept (no data deletion); dropping the two functions stops new rows.

begin;

create table if not exists public.listing_reports (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references public.users(id) on delete cascade,
  reason      text not null check (reason in ('sold', 'wrong_info', 'wrong_price', 'fake', 'scam', 'offensive', 'other')),
  details     text check (details is null or char_length(details) <= 500),
  status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  admin_note  text check (admin_note is null or char_length(admin_note) <= 500),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid
);

-- At most one open report per person and listing.
create unique index if not exists listing_reports_open_uniq
  on public.listing_reports (listing_id, reporter_id) where status = 'open';
create index if not exists listing_reports_status_created_idx on public.listing_reports (status, created_at desc);
create index if not exists listing_reports_reporter_created_idx on public.listing_reports (reporter_id, created_at);

alter table public.listing_reports enable row level security;
revoke all on public.listing_reports from anon, authenticated;
grant select on public.listing_reports to authenticated;

drop policy if exists listing_reports_select on public.listing_reports;
create policy listing_reports_select on public.listing_reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());

create or replace function public.submit_listing_report(p_listing_id uuid, p_reason text, p_details text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_reason  text := btrim(coalesce(p_reason, ''));
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_owner   uuid;
  v_id      uuid;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN' using errcode = '42501'; end if;
  if v_reason not in ('sold', 'wrong_info', 'wrong_price', 'fake', 'scam', 'offensive', 'other') then
    raise exception 'INVALID_REASON' using errcode = '22023';
  end if;
  if v_details is not null and char_length(v_details) > 500 then
    raise exception 'INVALID_DETAILS' using errcode = '22023';
  end if;
  if v_reason = 'other' and v_details is null then
    raise exception 'INVALID_DETAILS' using errcode = '22023';
  end if;

  select user_id into v_owner from public.listings where id = p_listing_id and status = 'active';
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if v_owner = v_uid then raise exception 'OWN_LISTING' using errcode = '22023'; end if;

  -- A second report on the same listing replaces the reason of the open one.
  update public.listing_reports
     set reason = v_reason, details = v_details, created_at = now()
   where listing_id = p_listing_id and reporter_id = v_uid and status = 'open'
  returning id into v_id;
  if v_id is not null then return v_id; end if;

  -- Flood limits: 10 a day per account, 500 an hour overall.
  if (select count(*) from public.listing_reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10
     or (select count(*) from public.listing_reports where created_at > now() - interval '1 hour') >= 500 then
    raise exception 'TOO_MANY' using errcode = '22023';
  end if;

  insert into public.listing_reports (listing_id, reporter_id, reason, details)
  values (p_listing_id, v_uid, v_reason, v_details)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.submit_listing_report(uuid, text, text) from public, anon;
grant execute on function public.submit_listing_report(uuid, text, text) to authenticated;

create or replace function public.admin_update_listing_report(p_id uuid, p_status text, p_note text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status not in ('resolved', 'dismissed') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'INVALID_NOTE' using errcode = '22023'; end if;

  update public.listing_reports
     set status = p_status,
         admin_note = coalesce(v_note, admin_note),
         handled_at = now(),
         handled_by = auth.uid()
   where id = p_id and status = 'open';
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
end;
$$;

revoke execute on function public.admin_update_listing_report(uuid, text, text) from public, anon;
grant execute on function public.admin_update_listing_report(uuid, text, text) to authenticated;

commit;
