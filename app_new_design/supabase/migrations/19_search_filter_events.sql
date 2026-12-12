-- =============================================================================
-- 19_search_filter_events.sql — P0-10
-- Search and filter logs used by src/lib/queries/analytics.ts (missing in the
-- live schema). Same pattern as 17_page_view_events: one row per event, no
-- counters updated from the browser.
--   anon / authenticated: INSERT only, on the event columns (no read/update/delete)
--   admins: SELECT (raw rows) and search_term_counts() / filter_usage_counts()
-- =============================================================================

begin;

-- search_events -------------------------------------------------------------
create table if not exists public.search_events (
  id bigint generated always as identity primary key,
  search_term text not null check (char_length(btrim(search_term)) between 1 and 200),
  results_count int check (results_count is null or results_count between 0 and 1000000),
  created_at timestamptz not null default now()
);

create index if not exists search_events_term_idx on public.search_events (search_term);
create index if not exists search_events_created_idx on public.search_events (created_at);

alter table public.search_events enable row level security;

revoke all on public.search_events from anon, authenticated;
grant insert (search_term, results_count) on public.search_events to anon, authenticated;
grant select on public.search_events to authenticated;

drop policy if exists search_events_insert on public.search_events;
create policy search_events_insert on public.search_events
  for insert to anon, authenticated with check (true);

drop policy if exists search_events_admin_select on public.search_events;
create policy search_events_admin_select on public.search_events
  for select to authenticated using (public.is_admin());

-- filter_events -------------------------------------------------------------
create table if not exists public.filter_events (
  id bigint generated always as identity primary key,
  filter_type text not null check (char_length(filter_type) between 1 and 50),
  filter_value text not null check (char_length(filter_value) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists filter_events_type_value_idx on public.filter_events (filter_type, filter_value);
create index if not exists filter_events_created_idx on public.filter_events (created_at);

alter table public.filter_events enable row level security;

revoke all on public.filter_events from anon, authenticated;
grant insert (filter_type, filter_value) on public.filter_events to anon, authenticated;
grant select on public.filter_events to authenticated;

drop policy if exists filter_events_insert on public.filter_events;
create policy filter_events_insert on public.filter_events
  for insert to anon, authenticated with check (true);

drop policy if exists filter_events_admin_select on public.filter_events;
create policy filter_events_admin_select on public.filter_events
  for select to authenticated using (public.is_admin());

-- Aggregates for the admin analytics tab -----------------------------------
create or replace function public.search_term_counts(p_limit int default 10)
returns table (search_term text, count bigint, last_searched timestamptz)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select lower(btrim(e.search_term)), count(*)::bigint, max(e.created_at)
      from public.search_events e
     group by lower(btrim(e.search_term))
     order by count(*) desc
     limit least(greatest(coalesce(p_limit, 10), 1), 500);
end;
$$;

create or replace function public.filter_usage_counts(p_limit int default 20)
returns table (filter_type text, filter_value text, count bigint)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select e.filter_type, e.filter_value, count(*)::bigint
      from public.filter_events e
     group by e.filter_type, e.filter_value
     order by count(*) desc
     limit least(greatest(coalesce(p_limit, 20), 1), 500);
end;
$$;

revoke execute on function public.search_term_counts(int) from public, anon;
revoke execute on function public.filter_usage_counts(int) from public, anon;
grant execute on function public.search_term_counts(int) to authenticated;
grant execute on function public.filter_usage_counts(int) to authenticated;

commit;

-- ROLLBACK (manual):
--   drop function if exists public.search_term_counts(int);
--   drop function if exists public.filter_usage_counts(int);
--   The tables are kept (no data deletion); to disable writes:
--   revoke insert on public.search_events, public.filter_events from anon, authenticated;
