-- =============================================================================
-- 25 — Messaging integrity (batch B)
--   1. start_listing_chat(listing): the only way to open a chat. The seller is
--      taken from the listing, the listing must be active, no chat with
--      yourself, the caller must be an active user. Direct INSERT on chats is
--      revoked (it accepted any seller_id and any listing_id).
--   2. messages guard: 1..2000 characters after trimming, active users only,
--      is_read / created_at set by the server.
--   3. The receiver gets a 'message' notification from the server (one unread
--      notification per chat at a time, so a chat cannot flood the bell).
--   4. notifications_insert: chat participants can no longer insert arbitrary
--      notifications for each other (that allowed fake "top-up approved").
-- Applied by the owner to production. Rollback at the end.
-- =============================================================================

-- 1. Opening a chat -----------------------------------------------------------
create or replace function public.start_listing_chat(p_listing_id uuid)
returns uuid language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_seller uuid;
  v_status text;
  v_chat   uuid;
begin
  if not public.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select user_id, status into v_seller, v_status from public.listings where id = p_listing_id;
  if v_seller is null then
    raise exception 'listing_not_found' using errcode = 'P0002';
  end if;
  if v_seller = auth.uid() then
    raise exception 'own_listing' using errcode = 'P0001';
  end if;

  -- an existing chat stays reachable even if the listing is no longer active
  select id into v_chat from public.chats where listing_id = p_listing_id and buyer_id = auth.uid();
  if v_chat is not null then
    return v_chat;
  end if;

  if v_status <> 'active' then
    raise exception 'listing_not_active' using errcode = 'P0001';
  end if;

  insert into public.chats (listing_id, buyer_id, seller_id)
  values (p_listing_id, auth.uid(), v_seller)
  on conflict (listing_id, buyer_id) do nothing
  returning id into v_chat;

  if v_chat is null then
    select id into v_chat from public.chats where listing_id = p_listing_id and buyer_id = auth.uid();
  end if;
  return v_chat;
end $$;

revoke execute on function public.start_listing_chat(uuid) from public, anon;
grant execute on function public.start_listing_chat(uuid) to authenticated;

revoke insert on public.chats from authenticated, anon;
drop policy if exists "Users can create chats as buyers" on public.chats;

-- 2. Messages guard -------------------------------------------------------------
create or replace function public.messages_guard()
returns trigger language plpgsql
set search_path = public, pg_temp as $$
begin
  if not public.is_client_write() then
    return new;
  end if;
  if not public.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  new.content := btrim(coalesce(new.content, ''));
  if char_length(new.content) = 0 then
    raise exception 'EMPTY_MESSAGE' using errcode = 'P0001';
  end if;
  if char_length(new.content) > 2000 then
    raise exception 'MESSAGE_TOO_LONG' using errcode = 'P0001';
  end if;
  new.is_read    := false;
  new.created_at := now();
  return new;
end $$;

drop trigger if exists trg_messages_guard on public.messages;
create trigger trg_messages_guard before insert on public.messages
  for each row execute function public.messages_guard();

-- 3. Notify the receiver --------------------------------------------------------
create or replace function public.handle_new_message()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_chat     public.chats%rowtype;
  v_receiver uuid;
  v_name     text;
begin
  update public.chats set updated_at = now() where id = new.chat_id
  returning * into v_chat;

  v_receiver := case when new.sender_id = v_chat.buyer_id then v_chat.seller_id else v_chat.buyer_id end;

  if v_receiver is not null and not exists (
    select 1 from public.notifications n
     where n.user_id = v_receiver and n.type = 'message' and n.read_at is null
       and n.payload->>'chatId' = new.chat_id::text
  ) then
    select coalesce(nullif(btrim(name), ''), 'مستخدم') into v_name from public.users where id = new.sender_id;
    insert into public.notifications (user_id, type, payload)
    values (v_receiver, 'message', jsonb_build_object(
      'chatId', new.chat_id,
      'text',   'رسالة جديدة من ' || coalesce(v_name, 'مستخدم') || ': ' || left(new.content, 60)
    ));
  end if;
  return new;
end $$;

-- 4. Notifications insert policy ------------------------------------------------
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert to public
  with check ((user_id = auth.uid()) or public.is_admin());

-- Rollback:
--   drop function if exists public.start_listing_chat(uuid);
--   grant insert on public.chats to authenticated;
--   create policy "Users can create chats as buyers" on public.chats for insert to public with check (auth.uid() = buyer_id);
--   drop trigger if exists trg_messages_guard on public.messages; drop function if exists public.messages_guard();
--   handle_new_message: restore the body to only
--     "update public.chats set updated_at = now() where id = new.chat_id; return new;"
--   drop policy notifications_insert on public.notifications;
--   create policy notifications_insert on public.notifications for insert to public with check (
--     (user_id = auth.uid()) or is_admin() or exists (select 1 from chats c where
--       ((c.buyer_id = auth.uid()) and (c.seller_id = notifications.user_id)) or
--       ((c.seller_id = auth.uid()) and (c.buyer_id = notifications.user_id))));
