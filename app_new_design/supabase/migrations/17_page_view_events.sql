-- =============================================================================
-- 17_page_view_events.sql — P0-09
-- Page-view log used by src/lib/queries/analytics.ts (missing in the live schema,
-- the app got 404 PGRST205). One row per view, no counters to update:
--   anon / authenticated: INSERT only (no read, no update, no delete)
--   admins: SELECT (raw rows) and page_view_counts() (aggregated)
-- =============================================================================

begin;

create table if not exists public.page_view_events (
  id bigint generated always as identity primary key,
  page_path text not null check (page_path like '/%' and char_length(page_path) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists page_view_events_path_idx on public.page_view_events (page_path);
create index if not exists page_view_events_created_idx on public.page_view_events (created_at);

alter table public.page_view_events enable row level security;

-- Supabase default privileges grant ALL to anon/authenticated: narrow them.
revoke all on public.page_view_events from anon, authenticated;
grant insert (page_path) on public.page_view_events to anon, authenticated;
grant select on public.page_view_events to authenticated;

drop policy if exists page_view_events_insert on public.page_view_events;
create policy page_view_events_insert on public.page_view_events
  for insert to anon, authenticated with check (true);

drop policy if exists page_view_events_admin_select on public.page_view_events;
create policy page_view_events_admin_select on public.page_view_events
  for select to authenticated using (public.is_admin());

-- Aggregated counts for the admin analytics tab.
create or replace function public.page_view_counts(p_limit int default 50)
returns table (page_path text, count bigint, last_viewed timestamptz)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select e.page_path, count(*)::bigint, max(e.created_at)
      from public.page_view_events e
     group by e.page_path
     order by count(*) desc
     limit least(greatest(coalesce(p_limit, 50), 1), 500);
end;
$$;

revoke execute on function public.page_view_counts(int) from public, anon;
grant execute on function public.page_view_counts(int) to authenticated;

commit;

-- ROLLBACK (manual):
--   drop function if exists public.page_view_counts(int);
--   The table is kept (no data deletion); to disable writes:
--   revoke insert on public.page_view_events from anon, authenticated;
