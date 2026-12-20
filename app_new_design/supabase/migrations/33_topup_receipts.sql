-- 33_topup_receipts.sql — P2-05: optional receipt image on a wallet top-up request
--
-- 1. wallet_transactions.receipt_key: the key of a receipt in the PRIVATE R2
--    bucket (Worker binding RECEIPTS_BUCKET, no public domain). Only the key is
--    stored; the image is read through the Worker's GET /receipt (owner or admin).
-- 2. request_wallet_topup gains p_receipt_key (default null, so 3-argument calls
--    keep working). The key must be the caller's own: receipts/<auth.uid()>/…
-- 3. The method must be a visible entry of system_settings.payment_methods when
--    that list is set (it was any string up to 40 characters).
--
-- Rollback:
--   drop function public.request_wallet_topup(numeric, text, text, text);
--   -- re-run request_wallet_topup(numeric, text, text) from 27_syp_currency_admin_plans.sql
--   -- and its grants (revoke from public, anon; grant execute to authenticated)
--   alter table public.wallet_transactions drop constraint if exists wallet_transactions_receipt_key_check;
--   alter table public.wallet_transactions drop column if exists receipt_key;

alter table public.wallet_transactions add column if not exists receipt_key text;
alter table public.wallet_transactions drop constraint if exists wallet_transactions_receipt_key_check;
alter table public.wallet_transactions add constraint wallet_transactions_receipt_key_check
  check (receipt_key is null
         or receipt_key ~ '^receipts/[0-9a-f-]{36}/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png|webp)$');

drop function if exists public.request_wallet_topup(numeric, text, text);

create or replace function public.request_wallet_topup(
  p_amount numeric, p_method text, p_ref text default null, p_receipt_key text default null)
returns uuid language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_min numeric := coalesce((select (value #>> '{}')::numeric from public.system_settings where key = 'wallet_min_topup_syp'), 500);
  v_max numeric := coalesce((select (value #>> '{}')::numeric from public.system_settings where key = 'wallet_max_topup_syp'), 10000000);
  v_methods jsonb := (select value from public.system_settings where key = 'payment_methods');
  v_receipt text := nullif(trim(coalesce(p_receipt_key, '')), '');
  v_id uuid;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_amount is null or p_amount < v_min or p_amount > v_max or p_amount <> round(p_amount) then
    raise exception 'AMOUNT_OUT_OF_RANGE' using errcode = 'P0001', detail = format('min %s, max %s', v_min, v_max);
  end if;
  if coalesce(length(trim(p_method)), 0) = 0 or length(p_method) > 40 then
    raise exception 'INVALID_METHOD' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_methods) = 'array' and jsonb_array_length(v_methods) > 0
     and not exists (select 1 from jsonb_array_elements(v_methods) m where m->>'id' = trim(p_method) and coalesce(m->>'hidden', 'false') <> 'true') then
    raise exception 'INVALID_METHOD' using errcode = 'P0001';
  end if;
  if v_receipt is not null
     and (left(v_receipt, length('receipts/' || auth.uid()::text || '/')) <> 'receipts/' || auth.uid()::text || '/'
          or v_receipt !~ '^receipts/[0-9a-f-]{36}/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png|webp)$') then
    raise exception 'INVALID_RECEIPT' using errcode = 'P0001';
  end if;
  if (select count(*) from public.wallet_transactions where user_id = auth.uid() and type = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING' using errcode = 'P0001';
  end if;

  insert into public.wallet_transactions (user_id, amount, type, method, ref, currency, receipt_key)
  values (auth.uid(), p_amount, 'pending', trim(p_method), left(p_ref, 200), 'SYP', v_receipt)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.request_wallet_topup(numeric, text, text, text) from public, anon;
grant execute on function public.request_wallet_topup(numeric, text, text, text) to authenticated;
