import { supabase } from '../supabase'
import type { ListingRow } from '../../types'
// Circular with ./listings, but only used inside functions, so safe.
import { fetchListingsByIds } from './listings'

/** The promotion types a listing owner can buy from the wallet today (migration 29). */
export type ListingPromotionType = 'bump' | 'urgent' | 'pinned'
export const LISTING_PROMOTION_TYPES: ListingPromotionType[] = ['bump', 'urgent', 'pinned']

export interface PromotionPrice {
  type: string
  name_ar: string
  description_ar: string | null
  price_syp: number
  duration_days: number
  is_active: boolean
  sort_order: number
}

/** Active prices for the listing promotions, in the admin's order. Prices are set by the admin (SYP). */
export async function fetchListingPromotionPrices(): Promise<PromotionPrice[]> {
  const { data, error } = await supabase
    .from('promotion_prices')
    .select('type, name_ar, description_ar, price_syp, duration_days, is_active, sort_order')
    .in('type', LISTING_PROMOTION_TYPES)
    .eq('is_active', true)
    .order('sort_order')
  if (error) throw error
  return (data ?? []).map(p => ({ ...p, price_syp: Number(p.price_syp) })) as PromotionPrice[]
}

/** A purchase_promotion error the UI can explain. `code` is the server's message. */
export class PromotionPurchaseError extends Error {
  code: string
  shortfall?: number
  nextAt?: string
  constructor(code: string, details?: string | null) {
    super(code)
    this.code = code
    try {
      const d = JSON.parse(details || '{}')
      if (d.shortfall != null) this.shortfall = Number(d.shortfall) || 0
      if (d.next_at) this.nextAt = String(d.next_at)
    } catch { /* no details */ }
  }
}

/** Ownership, listing status, price and balance are all checked and charged on the server. */
export async function purchasePromotion(type: ListingPromotionType, listingId: string) {
  const { data, error } = await supabase.rpc('purchase_promotion', { p_type: type, p_listing_id: listingId })
  if (error) throw new PromotionPurchaseError(error.message, error.details)
  const res = data as { balance: number; promotion_id: string; ends_at: string }
  return { ...res, balance: Number(res.balance) }
}

export type PromotionFlags = { urgent: boolean; pinned: boolean }

/** Which of these listings carry a live «مستعجل» / «مميز» promotion. A failure means no badges, never an error page. */
export async function fetchPromotionFlags(ids: string[]): Promise<Map<string, PromotionFlags>> {
  const map = new Map<string, PromotionFlags>()
  if (!ids.length) return map
  const { data, error } = await supabase.rpc('listing_promotion_flags', { p_ids: ids.slice(0, 200) })
  if (error) {
    console.warn('promotion flags:', error.message)
    return map
  }
  for (const r of (data ?? []) as Array<{ listing_id: string; urgent: boolean; pinned: boolean }>) {
    map.set(r.listing_id, { urgent: !!r.urgent, pinned: !!r.pinned })
  }
  return map
}

/** Adds `promo` (client-side only) to each row, for the card badges. */
export async function withPromotionFlags(rows: ListingRow[]): Promise<ListingRow[]> {
  const flags = await fetchPromotionFlags(rows.map(r => r.id))
  return rows.map(r => ({ ...r, promo: flags.get(r.id) ?? { urgent: false, pinned: false } }))
}

const pinnedCache: { at: number; ids: string[] } = { at: 0, ids: [] }

/** Active listings with a live promotion of this type, newest promotion first (ids only). */
export async function fetchLivePromotedIds(type: 'urgent' | 'pinned', limit = 50): Promise<string[]> {
  if (type === 'pinned' && limit === 50 && Date.now() - pinnedCache.at < 60_000) return pinnedCache.ids
  const { data, error } = await supabase.rpc('live_promoted_listing_ids', { p_type: type, p_limit: limit })
  if (error) {
    console.warn('promoted ids:', error.message)
    return []
  }
  const ids = ((data ?? []) as unknown[]).map(v => (typeof v === 'string' ? v : String(Object.values(v as object)[0])))
  if (type === 'pinned' && limit === 50) Object.assign(pinnedCache, { at: Date.now(), ids })
  return ids
}

export interface LivePromotion {
  id: string
  type: 'urgent' | 'pinned'
  listing_id: string
  ends_at: string
}

/** The owner's live «مستعجل» / «مميز» promotions for these listings (RLS: own rows only). */
export async function fetchMyLivePromotions(userId: string, listingIds: string[]): Promise<LivePromotion[]> {
  if (!listingIds.length) return []
  const { data, error } = await supabase
    .from('promotions')
    .select('id, type, listing_id, ends_at')
    .eq('user_id', userId)
    .in('listing_id', listingIds.slice(0, 200))
    .in('type', ['urgent', 'pinned'])
    .eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
  if (error) throw error
  return (data ?? []) as LivePromotion[]
}

// --- P2-02: ad slots ---------------------------------------------------------

export type AdPlacement = 'results_native' | 'home_banner' | 'car_detail_targeted' | 'workshops_top' | 'inspection_flow'

/** What one slot shows. pick_promotion (migration 31) returns only live campaigns and only public fields. */
export interface AdPick {
  promotion_id: string
  type: string
  headline_ar: string | null
  creative_url: string | null
  /** Only https:// or a site path; anything else comes back null. */
  link_url: string | null
  listing_id: string | null
  service_id: string | null
  service_name: string | null
  service_city: string | null
  service_logo: string | null
}

/** Uniformly random eligible campaigns for a slot. Never throws: a failed read shows the house ad. */
export async function fetchAdPicks(
  placement: AdPlacement,
  opts: { governorate?: string | null; make?: string | null; limit?: number } = {},
): Promise<AdPick[]> {
  const { data, error } = await supabase.rpc('pick_promotion', {
    p_placement: placement,
    p_governorate: opts.governorate || null,
    p_make: opts.make || null,
    p_limit: opts.limit ?? 1,
  })
  if (error) {
    console.warn('pick_promotion:', error.message)
    return []
  }
  return (data ?? []) as AdPick[]
}

export type AdEvent = 'impression' | 'click' | 'call' | 'whatsapp'

/** Fire-and-forget; the server ignores campaigns that are not live. */
export function logAdEvent(promotionId: string, event: AdEvent, page?: string, governorate?: string | null) {
  void supabase.rpc('log_ad_event', {
    p_promotion_id: promotionId,
    p_event: event,
    p_page: page ?? null,
    p_governorate: governorate || null,
  }).then(({ error }) => { if (error) console.warn('log_ad_event:', error.message) })
}

/** Sponsored listings for the results grid (positions 3 and 10), as listing rows in pick order. */
export async function fetchNativeAds(governorate?: string | null, make?: string | null): Promise<{ promotionId: string; row: ListingRow }[]> {
  const picks = (await fetchAdPicks('results_native', { governorate, make, limit: 2 })).filter(p => p.listing_id)
  if (!picks.length) return []
  const rows = await fetchListingsByIds(picks.map(p => p.listing_id!)).catch(() => [] as ListingRow[])
  const byId = new Map(rows.map(r => [r.id, r]))
  return picks.flatMap(p => {
    const row = byId.get(p.listing_id!)
    return row ? [{ promotionId: p.promotion_id, row }] : []
  })
}
