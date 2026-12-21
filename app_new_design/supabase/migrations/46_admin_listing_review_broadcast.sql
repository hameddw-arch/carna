-- 46: admin panel gaps.
--   1. admin_review_listing: approve or reject a listing with a reason; the
--      seller gets a notification (and a push) either way. Until now the
--      panel only flipped the status, and nobody was told why.
--   2. admin_broadcast + admin_broadcasts: one notification to every user of
--      an audience (all / sellers / workshops / rental offices). Users have
--      no governorate column, so there is no governorate audience. Each
--      broadcast is recorded; one per 5 minutes, text 5..300 chars.
--   3. listings_guard: a rejected listing the seller edits goes back to
--      review (pending), like an edited active one (migration 28). Before,
--      it stayed rejected for good. reject_reason is kept so the admin sees
--      why it was rejected last time; approving clears it.
-- Static pages (terms/privacy) need no migration: they live in
-- system_settings (keys page_terms / page_privacy), admin-write, public-read.
--
-- Rollback:
--   drop function if exists public.admin_review_listing(uuid, boolean, text);
--   drop function if exists public.admin_broadcast(text, text);
--   drop table if exists public.admin_broadcasts;   -- history only
--   listings_guard: re-create it without the "rejected -> pending" block.
begin;

create or replace function public.admin_review_listing(p_id uuid, p_approve boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.listings%rowtype;
  v_title text;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  select * into v_row from public.listings where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  v_title := coalesce(nullif(btrim(v_row.title), ''), concat_ws(' ', v_row.make, v_row.model, v_row.year::text));

  if p_approve then
    if v_row.status not in ('pending', 'rejected') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
    update public.listings set status = 'active', reject_reason = null where id = p_id;
    insert into public.notifications (user_id, type, payload)
    values (v_row.user_id, 'listing_approved',
            jsonb_build_object('listingId', p_id, 'text', left('تمت الموافقة على إعلانك: ' || v_title, 300)));
  else
    if v_row.status not in ('pending', 'active') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
    if v_reason is null or char_length(v_reason) < 3 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
    if char_length(v_reason) > 300 then raise exception 'REASON_TOO_LONG' using errcode = '22023'; end if;
    update public.listings set status = 'rejected', reject_reason = v_reason where id = p_id;
    insert into public.notifications (user_id, type, payload)
    values (v_row.user_id, 'listing_rejected',
            jsonb_build_object('listingId', p_id, 'reason', v_reason,
                               'text', left('رُفض إعلانك «' || v_title || '»: ' || v_reason, 300)));
  end if;

  return jsonb_build_object('id', p_id,
                            'status', case when p_approve then 'active' else 'rejected' end,
                            'reject_reason', case when p_approve then null else v_reason end);
end;
$$;

revoke all on function public.admin_review_listing(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_listing(uuid, boolean, text) to authenticated;

create table if not exists public.admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('all', 'sellers', 'workshops', 'rental_offices')),
  body text not null check (char_length(body) between 5 and 300),
  recipients integer not null default 0,
  created_by uuid not null references public.users(id),
  created_at timestamptz not null default now()
);
alter table public.admin_broadcasts enable row level security;
drop policy if exists admin_broadcasts_admin_select on public.admin_broadcasts;
create policy admin_broadcasts_admin_select on public.admin_broadcasts for select to authenticated using (public.is_admin());
revoke all on public.admin_broadcasts from anon;
grant select on public.admin_broadcasts to authenticated;

create or replace function public.admin_broadcast(p_audience text, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_text text := btrim(coalesce(p_text, ''));
  v_id uuid;
  v_count integer;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_audience not in ('all', 'sellers', 'workshops', 'rental_offices') then raise exception 'INVALID_AUDIENCE' using errcode = '22023'; end if;
  if char_length(v_text) < 5 or char_length(v_text) > 300 then raise exception 'INVALID_TEXT' using errcode = '22023'; end if;
  -- Serialise broadcasts so two clicks cannot both pass the rate check.
  perform pg_advisory_xact_lock(hashtext('admin_broadcast'));
  if exists (select 1 from public.admin_broadcasts where created_at > now() - interval '5 minutes') then
    raise exception 'TOO_SOON' using errcode = '22023';
  end if;

  insert into public.admin_broadcasts (audience, body, created_by)
  values (p_audience, v_text, auth.uid()) returning id into v_id;

  insert into public.notifications (user_id, type, payload)
  select u.id, 'general', jsonb_build_object('text', v_text, 'broadcastId', v_id)
    from public.users u
   where not u.is_banned and u.deactivated_at is null
     and (p_audience = 'all'
       or (p_audience = 'sellers' and exists (select 1 from public.listings l where l.user_id = u.id and l.status = 'active'))
       or (p_audience = 'workshops' and exists (select 1 from public.services s where s.user_id = u.id and s.status = 'active'))
       or (p_audience = 'rental_offices' and exists (select 1 from public.rental_offices r where r.owner_user_id = u.id and r.status = 'approved')));
  get diagnostics v_count = row_count;

  update public.admin_broadcasts set recipients = v_count where id = v_id;
  return jsonb_build_object('id', v_id, 'recipients', v_count);
end;
$$;

revoke all on function public.admin_broadcast(text, text) from public, anon;
grant execute on function public.admin_broadcast(text, text) to authenticated;

create or replace function public.listings_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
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
    new.bumped_at            := null;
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
  new.bumped_at            := old.bumped_at;

  -- An edited active listing goes back to review (migration 28), and so does
  -- an edited rejected one (migration 46): the seller fixed what was wrong.
  if old.status in ('active', 'rejected') and new.status = old.status
     and (to_jsonb(new) - array['status', 'views', 'view_count', 'sort_at'])
         is distinct from (to_jsonb(old) - array['status', 'views', 'view_count', 'sort_at']) then
    new.status := 'pending';
  end if;
  return new;
end $function$;

commit;
