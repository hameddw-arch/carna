import { supabase } from '../supabase'

// Admin panel tools added with migration 46: listing search and review, broadcast
// notifications, wallet history, editable static pages. Every write here goes
// through an is_admin() RPC or an admin-only RLS policy.

export const PAGE_SIZE = 20

/** Characters that would break a PostgREST or() filter. */
const clean = (q: string) => q.replace(/[,()*%\\]/g, ' ').trim().slice(0, 60)

export type ListingStatus = 'pending' | 'active' | 'rejected' | 'expired' | 'sold'

export interface AdminListingRow {
  id: string
  title: string | null
  make: string | null
  model: string | null
  year: number | null
  city: string | null
  price: number | null
  status: ListingStatus
  reject_reason: string | null
  inspected_at: string | null
  created_at: string
  user_id: string
  owner: { name: string | null; phone: string | null } | null
}

export interface ListingFilters {
  q?: string
  status?: ListingStatus | ''
  city?: string
  page?: number
}

export async function fetchAdminListings(f: ListingFilters): Promise<{ rows: AdminListingRow[]; total: number }> {
  const page = Math.max(0, f.page ?? 0)
  let query = supabase
    .from('listings')
    .select('id, title, make, model, year, city, price, status, reject_reason, inspected_at, created_at, user_id, owner:users!listings_user_id_fkey(name, phone)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
  if (f.status) query = query.eq('status', f.status)
  if (f.city) query = query.eq('city', f.city)
  const q = clean(f.q ?? '')
  if (q) query = query.or(`title.ilike.*${q}*,make.ilike.*${q}*,model.ilike.*${q}*`)
  const { data, error, count } = await query
  if (error) throw error
  return { rows: (data ?? []) as unknown as AdminListingRow[], total: count ?? 0 }
}

export async function countPendingListings(): Promise<number> {
  const { count, error } = await supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'pending')
  if (error) throw error
  return count ?? 0
}

/** Approve, or reject with a reason; the seller is notified either way (migration 46). */
export async function adminReviewListing(id: string, approve: boolean, reason?: string) {
  const { data, error } = await supabase.rpc('admin_review_listing', { p_id: id, p_approve: approve, p_reason: reason ?? null })
  if (error) throw error
  return data as { id: string; status: ListingStatus; reject_reason: string | null }
}

export type BroadcastAudience = 'all' | 'sellers' | 'workshops' | 'rental_offices'

export interface BroadcastRow {
  id: string
  audience: BroadcastAudience
  body: string
  recipients: number
  created_at: string
}

export async function adminBroadcast(audience: BroadcastAudience, text: string) {
  const { data, error } = await supabase.rpc('admin_broadcast', { p_audience: audience, p_text: text })
  if (error) throw error
  return data as { id: string; recipients: number }
}

export async function fetchBroadcasts(limit = 20): Promise<BroadcastRow[]> {
  const { data, error } = await supabase
    .from('admin_broadcasts')
    .select('id, audience, body, recipients, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as BroadcastRow[]
}

export type WalletTxType = 'pending' | 'credit' | 'debit' | 'rejected'

export interface WalletTxRow {
  id: string
  user_id: string
  amount: number
  type: WalletTxType
  method: string | null
  ref: string | null
  reject_reason: string | null
  receipt_key: string | null
  created_at: string
  reviewed_at: string | null
  user: { name: string | null; phone: string | null } | null
  reviewer: { name: string | null } | null
}

export interface WalletFilters {
  type?: WalletTxType | ''
  q?: string
  from?: string
  to?: string
  page?: number
}

export async function fetchWalletHistory(f: WalletFilters): Promise<{ rows: WalletTxRow[]; total: number }> {
  const page = Math.max(0, f.page ?? 0)
  let userIds: string[] | null = null
  const q = clean(f.q ?? '')
  if (q) {
    const { data: users, error: uerr } = await supabase
      .from('users').select('id').or(`name.ilike.*${q}*,phone.ilike.*${q}*`).limit(50)
    if (uerr) throw uerr
    userIds = (users ?? []).map(u => u.id as string)
    if (userIds.length === 0) return { rows: [], total: 0 }
  }
  let query = supabase
    .from('wallet_transactions')
    .select('id, user_id, amount, type, method, ref, reject_reason, receipt_key, created_at, reviewed_at, user:users!wallet_transactions_user_id_fkey(name, phone), reviewer:users!wallet_transactions_reviewed_by_fkey(name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
  if (f.type) query = query.eq('type', f.type)
  if (userIds) query = query.in('user_id', userIds)
  // Dates are Damascus days (UTC+3).
  if (f.from) query = query.gte('created_at', `${f.from}T00:00:00+03:00`)
  if (f.to) query = query.lte('created_at', `${f.to}T23:59:59.999+03:00`)
  const { data, error, count } = await query
  if (error) throw error
  return {
    rows: (data ?? []).map(r => ({ ...r, amount: Number((r as { amount: number }).amount) })) as unknown as WalletTxRow[],
    total: count ?? 0,
  }
}

export type PageKey = 'page_terms' | 'page_privacy'

export interface PageSection { title: string; body: string }
export interface PageContent { sections: PageSection[]; updated_at: string | null }

function parsePage(value: unknown, updatedAt: string | null): PageContent | null {
  const secs = (value as { sections?: unknown } | null)?.sections
  if (!Array.isArray(secs)) return null
  const sections = secs
    .filter((s): s is PageSection => !!s && typeof s.title === 'string' && typeof s.body === 'string' && !!s.title.trim() && !!s.body.trim())
    .map(s => ({ title: s.title.trim(), body: s.body.trim() }))
  return sections.length ? { sections, updated_at: updatedAt } : null
}

/** Stored content, or null when the admin has not edited the page (the page then shows its built-in text). */
export async function fetchPageContent(key: PageKey): Promise<PageContent | null> {
  const { data, error } = await supabase.from('system_settings').select('value, updated_at').eq('key', key).maybeSingle()
  if (error || !data) return null
  return parsePage(data.value, data.updated_at as string | null)
}

export const PAGE_LIMITS = { sections: 30, title: 120, body: 3000 }

export async function savePageContent(key: PageKey, sections: PageSection[]) {
  const clean = sections.map(s => ({ title: s.title.trim(), body: s.body.trim() })).filter(s => s.title && s.body)
  if (clean.length === 0) throw new Error('EMPTY')
  if (clean.length > PAGE_LIMITS.sections || clean.some(s => s.title.length > PAGE_LIMITS.title || s.body.length > PAGE_LIMITS.body)) throw new Error('TOO_LONG')
  const { error } = await supabase.from('system_settings').upsert(
    { key, value: { sections: clean }, description: key === 'page_terms' ? 'نص صفحة شروط الاستخدام' : 'نص صفحة سياسة الخصوصية', updated_at: new Date().toISOString() },
    { onConflict: 'key' },
  )
  if (error) throw error
}
