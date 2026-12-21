import { supabase } from '../supabase'

export async function fetchAdminStats() {
  // In parallel: one after another these four took about four round trips before the admin page showed.
  const [{ count: listingsCount }, { count: usersCount }, { count: servicesCount }, { data: revenue, error: revenueError }] = await Promise.all([
    supabase.from('listings').select('*', { count: 'exact', head: true }),
    supabase.from('users').select('*', { count: 'exact', head: true }),
    supabase.from('services').select('*', { count: 'exact', head: true }),
    // Revenue in new SYP = sum of plan purchases, computed on the server (27_syp_currency_admin_plans.sql).
    supabase.rpc('admin_revenue_syp'),
  ])
  if (revenueError) console.warn('Failed to fetch revenue:', revenueError)

  return {
    listingsCount: listingsCount || 0,
    usersCount: usersCount || 0,
    servicesCount: servicesCount || 0,
    revenue: Number(revenue ?? 0)
  }
}

export async function fetchAllListingsForAdmin(limit = 10) {
  const { data, error } = await supabase
    .from('listings')
    .select(`*`)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data
}

export async function fetchAllServicesForAdmin(limit?: number) {
  let query = supabase
    .from('services')
    .select(`*, users(name, phone)`)
    .order('created_at', { ascending: false })

  if (limit) query = query.limit(limit)

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function fetchAdminLogs(limit = 50) {
  const { data, error } = await supabase
    .from('admin_logs')
    .select(`*, users(name)`)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.warn('Failed to fetch admin logs:', error)
    return []
  }
  return data
}

export async function insertAdminLog(logData: { action: string, type: string, color: string, icon: string }) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const { error } = await supabase
    .from('admin_logs')
    .insert({
      ...logData,
      user_id: user.id
    })

  if (error) console.error('Failed to insert admin log:', error)
}

export async function fetchAllUsers(limit = 100) {
  const { data, error } = await supabase
    .from('users')
    .select('id, name, phone, email, is_admin, is_banned, deactivated_at, created_at, wallet_balance, rating, rating_count')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export async function toggleUserAdmin(userId: string, isAdmin: boolean) {
  const { error } = await supabase.rpc('admin_set_user_admin', { p_user_id: userId, p_value: isAdmin })
  if (error) throw error
  return { id: userId, is_admin: isAdmin }
}

export async function toggleUserBan(userId: string, isBanned: boolean) {
  const { error } = await supabase.rpc('admin_set_user_banned', { p_user_id: userId, p_value: isBanned })
  if (error) throw error
  return { id: userId, is_banned: isBanned }
}

export async function fetchGovernorates(activeOnly = false) {
  let query = supabase.from('governorates').select('*').order('name')
  if (activeOnly) {
    query = query.eq('is_active', true)
  }
  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function addGovernorate(name: string) {
  const { data, error } = await supabase
    .from('governorates')
    .insert({ name, is_active: true })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function toggleGovernorate(id: string, is_active: boolean) {
  const { data, error } = await supabase
    .from('governorates')
    .update({ is_active })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteGovernorate(id: string) {
  const { error } = await supabase
    .from('governorates')
    .delete()
    .eq('id', id)
  if (error) throw error
  return true
}

export async function fetchSystemSettings() {
  const { data, error } = await supabase
    .from('system_settings')
    .select('*')
    .order('key')
  if (error) throw error
  return data || []
}

export async function updateSystemSetting(key: string, value: any) {
  const { data, error } = await supabase
    .from('system_settings')
    .update({ value, updated_at: new Date().toISOString() })
    .eq('key', key)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function fetchPendingWorkshops(limit = 50) {
  const { data, error } = await supabase
    .from('services')
    .select('*, users(name, phone)')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export async function approveWorkshop(id: string) {
  const { data, error } = await supabase
    .from('services')
    .update({ status: 'active' })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function rejectWorkshop(id: string) {
  const { data, error } = await supabase
    .from('services')
    .update({ status: 'rejected' })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

// P1-02: listings whose converted price looked off (migration 24 flags them).
export async function fetchListingsNeedingPriceReview(limit = 100) {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, make, model, year, price, price_currency, price_legacy_old_syp, status')
    .eq('price_needs_review', true)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

// Admin-only: RLS and trg_listings_guard reject this for anyone else.
export async function adminSetListingPrice(id: string, price: number) {
  const { error } = await supabase
    .from('listings')
    .update({ price, price_currency: 'SYP', price_needs_review: false })
    .eq('id', id)
  if (error) throw error
  return true
}

// --- P2-06: admin panel (migration 34). Every RPC below checks is_admin() on the server. ---

export interface AdminCampaign {
  id: string
  type: string
  status: 'active' | 'paused' | 'ended' | 'rejected' | 'pending_review'
  starts_at: string
  ends_at: string
  price_syp: number
  headline_ar: string | null
  link_url: string | null
  creative_url: string | null
  targeting: Record<string, unknown> | null
  reject_reason: string | null
  reviewed_at: string | null
  created_at: string
  owner: { name: string | null; phone: string | null } | null
  /** Migration 45: set on banners the admin created for an outside advertiser. */
  advertiser_name: string | null
  advertiser_phone: string | null
  created_by_admin: boolean
  listing: { title: string | null } | null
  service: { name: string | null } | null
}

/** Campaigns that carry content (banners and native cards), waiting for review first. RLS lets admins read all. */
export async function fetchCampaignsForReview(onlyPending: boolean, limit = 100): Promise<AdminCampaign[]> {
  let q = supabase
    .from('promotions')
    .select('id, type, status, starts_at, ends_at, price_syp, headline_ar, link_url, creative_url, targeting, reject_reason, reviewed_at, created_at, advertiser_name, advertiser_phone, created_by_admin, owner:users!promotions_user_id_fkey(name, phone), listing:listings(title), service:services(name)')
    .in('type', ['home_banner', 'targeted_banner', 'native', 'seasonal_featured'])
    .order('created_at', { ascending: false })
    .limit(limit)
  if (onlyPending) q = q.eq('status', 'pending_review')
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map(r => ({ ...r, price_syp: Number(r.price_syp) })) as unknown as AdminCampaign[]
}

export async function reviewCampaign(id: string, approve: boolean, reason?: string) {
  const { data, error } = await supabase.rpc('admin_review_promotion', { p_id: id, p_approve: approve, p_reason: reason ?? null })
  if (error) throw error
  return data as { id: string; status: string; refunded_syp: number }
}

export interface NewAdminCampaign {
  type: 'home_banner' | 'targeted_banner'
  creativeUrl: string | null
  headline: string | null
  linkUrl: string | null
  pages: string[]
  governorates: string[]
  makes: string[]
  startsAt: string | null
  days: number
  priceSyp: number
  advertiserName: string
  advertiserPhone: string | null
}

/** Migration 45: a banner for an outside advertiser (paid offline). The server checks every field and the admin role. */
export async function adminCreateCampaign(c: NewAdminCampaign): Promise<string> {
  const { data, error } = await supabase.rpc('admin_create_campaign', {
    p_type: c.type, p_creative_url: c.creativeUrl, p_headline: c.headline, p_link_url: c.linkUrl,
    p_pages: c.pages, p_governorates: c.governorates, p_makes: c.makes,
    p_starts_at: c.startsAt, p_days: c.days, p_price_syp: c.priceSyp,
    p_advertiser_name: c.advertiserName, p_advertiser_phone: c.advertiserPhone,
  })
  if (error) throw error
  return data as string
}

export async function adminSetCampaignStatus(id: string, status: 'active' | 'paused' | 'ended') {
  const { data, error } = await supabase.rpc('admin_set_campaign_status', { p_id: id, p_status: status })
  if (error) throw error
  return data as { id: string; status: string; ends_at: string }
}

/** Impressions and clicks per campaign, counted on the server. */
export async function fetchAdminCampaignTotals(ids: string[]): Promise<Record<string, { impressions: number; clicks: number }>> {
  if (ids.length === 0) return {}
  const { data, error } = await supabase.rpc('admin_campaign_stats', { p_ids: ids })
  if (error) throw error
  const out: Record<string, { impressions: number; clicks: number }> = {}
  for (const r of (data ?? []) as { promotion_id: string; impressions: number; clicks: number }[]) {
    out[r.promotion_id] = { impressions: Number(r.impressions), clicks: Number(r.clicks) }
  }
  return out
}

export async function fetchAllPromotionPricesForAdmin() {
  const { data, error } = await supabase
    .from('promotion_prices')
    .select('type, name_ar, description_ar, price_syp, duration_days, is_active, sort_order')
    .order('sort_order')
  if (error) throw error
  return (data ?? []).map(p => ({ ...p, price_syp: Number(p.price_syp) })) as {
    type: string; name_ar: string; description_ar: string | null; price_syp: number; duration_days: number; is_active: boolean; sort_order: number
  }[]
}

export async function adminUpdatePromotionPrice(type: string, priceSyp: number, durationDays: number, isActive: boolean) {
  const { data, error } = await supabase.rpc('admin_update_promotion_price', {
    p_type: type, p_price_syp: priceSyp, p_duration_days: durationDays, p_is_active: isActive,
  })
  if (error) throw error
  return data as { price_syp: number; duration_days: number; is_active: boolean }
}

export async function setServiceVerified(id: string, value: boolean, note: string) {
  const { data, error } = await supabase.rpc('admin_set_service_verified', { p_id: id, p_value: value, p_note: note || null })
  if (error) throw error
  return data as { id: string; verified: boolean; verified_note: string | null; verified_at: string }
}

export async function fetchDailyListings(days = 30): Promise<{ day: string; listings: number }[]> {
  const { data, error } = await supabase.rpc('admin_daily_listings', { p_days: days })
  if (error) throw error
  return (data ?? []).map((r: { day: string; listings: number }) => ({ day: r.day, listings: Number(r.listings) }))
}

export async function fetchRevenueMonthly(months = 12): Promise<{ month: string; revenue_syp: number }[]> {
  const { data, error } = await supabase.rpc('admin_revenue_monthly', { p_months: months })
  if (error) throw error
  return (data ?? []).map((r: { month: string; revenue_syp: number }) => ({ month: r.month, revenue_syp: Number(r.revenue_syp) }))
}
