-- =============================================================================
-- 18_admin_revenue.sql — P0-09
-- Real revenue figure for the admin dashboard (replaces a hardcoded 2,500,000).
-- Revenue = sum of plan purchases, i.e. wallet_transactions of type 'debit'
-- (only purchase_plan writes debits since migration 15). Approved top-ups are
-- user deposits held in wallets, not revenue. Amounts are USD.
-- =============================================================================

begin;

create or replace function public.admin_revenue_usd()
returns numeric
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((select sum(amount) from public.wallet_transactions where type = 'debit'), 0);
end;
$$;

revoke execute on function public.admin_revenue_usd() from public, anon;
grant execute on function public.admin_revenue_usd() to authenticated;

commit;

-- ROLLBACK (manual): drop function if exists public.admin_revenue_usd();
