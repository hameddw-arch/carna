import { supabase } from '../supabase'

// All money operations run server-side (migration 15_wallet_rpcs.sql).
// Wallet unit: new Syrian pounds (numeric(12,2)), since migration 27.

export async function fetchPendingTransactions() {
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select(`*, users!wallet_transactions_user_id_fkey(name, phone)`)
    .eq('type', 'pending')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

/** receiptKey: from uploadReceipt (private bucket); the server checks it is the caller's. */
export async function requestWalletTopup(amount: number, method: string, ref?: string, receiptKey?: string | null) {
  const { data, error } = await supabase.rpc('request_wallet_topup', {
    p_amount: amount,
    p_method: method,
    p_ref: ref ?? null,
    ...(receiptKey ? { p_receipt_key: receiptKey } : {}),
  })
  if (error) throw new Error(error.message)
  return data as string
}

/** Admin only. userId/amount are ignored: the server reads them from the transaction. */
export async function approveTransaction(transactionId: string, _userId?: string, _amount?: number) {
  const { data, error } = await supabase.rpc('approve_wallet_topup', { p_tx_id: transactionId })
  if (error) throw new Error(error.message)
  return Number(data)
}

/** Admin only. */
export async function rejectTransaction(transactionId: string, reason: string) {
  const { error } = await supabase.rpc('reject_wallet_topup', { p_tx_id: transactionId, p_reason: reason })
  if (error) throw new Error(error.message)
  return true
}

export interface Plan {
  id: string
  audience: 'workshop' | 'dealer' | 'rental_office'
  code: string
  name_ar: string
  price_syp: number
  duration_days: number
  features: { text: string; included: boolean }[]
  limits: Record<string, number | null>
  is_highlighted: boolean
  sort_order: number
}

export async function fetchPlans(audience: Plan['audience']) {
  const { data, error } = await supabase
    .from('plans')
    .select('id, audience, code, name_ar, price_syp, duration_days, features, limits, is_highlighted, sort_order')
    .eq('audience', audience)
    .eq('is_active', true)
    .order('sort_order')
  if (error) throw error
  return (data || []).map(p => ({ ...p, price_syp: Number(p.price_syp) })) as Plan[]
}

/** Admin: every plan, active or not, for the plans tab. */
export async function fetchAllPlansForAdmin() {
  const { data, error } = await supabase
    .from('plans')
    .select('id, audience, code, name_ar, price_syp, duration_days, features, limits, is_highlighted, sort_order')
    .order('audience')
    .order('sort_order')
  if (error) throw error
  return (data || []).map(p => ({ ...p, price_syp: Number(p.price_syp) })) as Plan[]
}

/** Admin only (checked in the RPC): set a plan's price in SYP and its duration in days. */
export async function adminUpdatePlan(planId: string, priceSyp: number, durationDays: number) {
  const { data, error } = await supabase.rpc('admin_update_plan', {
    p_plan_id: planId, p_price_syp: priceSyp, p_duration_days: durationDays,
  })
  if (error) throw error
  return data as { id: string; code: string; price_syp: number; duration_days: number }
}

export class InsufficientFundsError extends Error {
  shortfall: number
  constructor(shortfall: number) {
    super('INSUFFICIENT_FUNDS')
    this.shortfall = shortfall
  }
}

/** Price, ownership and balance are checked on the server. Returns the new balance. */
export async function purchasePlan(planId: string, targetType: Plan['audience'], targetId: string) {
  const { data, error } = await supabase.rpc('purchase_plan', {
    p_plan_id: planId,
    p_target_type: targetType,
    p_target_id: targetId,
  })
  if (error) {
    if (error.message === 'INSUFFICIENT_FUNDS') {
      let shortfall = 0
      try { shortfall = Number(JSON.parse(error.details || '{}').shortfall) || 0 } catch { /* ignore */ }
      throw new InsufficientFundsError(shortfall)
    }
    throw new Error(error.message)
  }
  const res = data as { balance: number; subscription_id: string; ends_at: string }
  return { ...res, balance: Number(res.balance) }
}

export interface MySubscription {
  id: string
  target_type: Plan['audience']
  target_id: string
  starts_at: string
  ends_at: string | null
  status: 'active' | 'expired' | 'cancelled'
  plan: Pick<Plan, 'id' | 'code' | 'name_ar' | 'price_syp' | 'duration_days' | 'limits'> | null
}

/** The signed-in user's subscriptions, newest first (RLS: own rows only). */
export async function fetchMySubscriptions(userId: string) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, target_type, target_id, starts_at, ends_at, status, plan:plans(id, code, name_ar, price_syp, duration_days, limits)')
    .eq('user_id', userId)
    .order('starts_at', { ascending: false })
  if (error) throw error
  return (data || []).map((s: any) => ({
    ...s,
    plan: s.plan ? { ...s.plan, price_syp: Number(s.plan.price_syp) } : null,
  })) as MySubscription[]
}

/** Wallet debits (plan purchases and other charges) of the signed-in user. */
export async function fetchMyWalletDebits(userId: string) {
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('id, amount, ref, created_at')
    .eq('user_id', userId)
    .eq('type', 'debit')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data || []).map(t => ({ ...t, amount: Number(t.amount) })) as { id: string; amount: number; ref: string | null; created_at: string }[]
}
