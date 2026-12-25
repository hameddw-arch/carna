import { supabase } from '../supabase'
import { PLACEHOLDER } from './utils'
import { fetchLivePromotedIds, withPromotionFlags } from './promotions'
import type { BodyType, CarCondition, CustomsStatus, ListingRow, SellerType } from '../../types'

export const LISTING_SELECT = `*, listing_images(url, "order"), listing_tags(tag), users:public_profiles(name, rating, rating_count)`

export type ListingSort = 'newest' | 'price_asc' | 'price_desc'

/** Every filter the car search understands. All optional; empty means "any". */
export interface ListingFilters {
  q?: string
  city?: string
  make?: string
  model?: string
  yearFrom?: number
  yearTo?: number
  priceFrom?: number
  priceTo?: number
  kmMax?: number
  fuel?: string
  transmission?: string
  bodyType?: BodyType
  condition?: CarCondition
  customsStatus?: CustomsStatus
  sellerType?: SellerType
  tag?: string
  sort?: ListingSort
  page?: number
  pageSize?: number
}

export const LISTINGS_PAGE_SIZE = 24

/** Strips the characters PostgREST uses as syntax inside or()/ilike, so free text can't break the filter. */
function sanitizeSearch(q: string) {
  return q.replace(/[%_,()*:\\."']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
}

function buildListingsQuery(filters: ListingFilters, head: boolean) {
  // A tag filter needs an inner join so listings without that tag drop out (not just their tag rows).
  const select = filters.tag ? LISTING_SELECT.replace('listing_tags(tag)', 'listing_tags!inner(tag)') : LISTING_SELECT
  let query = supabase
    .from('listings')
    .select(select, { count: 'exact', head })
    .eq('status', 'active')

  const q = filters.q ? sanitizeSearch(filters.q) : ''
  if (q) {
    const like = `%${q}%`
    query = query.or(`title.ilike.${like},make.ilike.${like},model.ilike.${like},city.ilike.${like}`)
  }
  if (filters.city) query = query.eq('city', filters.city)
  if (filters.make) query = query.eq('make', filters.make)
  if (filters.model) query = query.eq('model', filters.model)
  if (filters.yearFrom) query = query.gte('year', filters.yearFrom)
  if (filters.yearTo) query = query.lte('year', filters.yearTo)
  if (filters.priceFrom) query = query.gte('price', filters.priceFrom)
  if (filters.priceTo) query = query.lte('price', filters.priceTo)
  if (filters.kmMax) query = query.lte('km', filters.kmMax)
  if (filters.fuel) query = query.eq('fuel', filters.fuel)
  if (filters.transmission) query = query.eq('transmission', filters.transmission)
  if (filters.bodyType) query = query.eq('body_type', filters.bodyType)
  if (filters.condition) query = query.eq('condition', filters.condition)
  if (filters.customsStatus) query = query.eq('customs_status', filters.customsStatus)
  if (filters.sellerType) query = query.eq('seller_type', filters.sellerType)
  if (filters.tag) query = query.eq('listing_tags.tag', filters.tag)

  // All prices are in new SYP (migration 27), so price sorts compare like with like.
  if (filters.sort === 'price_asc') query = query.order('price', { ascending: true, nullsFirst: false })
  else if (filters.sort === 'price_desc') query = query.order('price', { ascending: false, nullsFirst: false })
  // P2-01: a paid «رفع للأعلى» moves a listing back to the top (sort_at = coalesce(bumped_at, created_at)).
  return query.order('sort_at', { ascending: false })
}

/** P1-07: how many active listings match, without fetching rows (for «عرض النتائج (العدد)»). */
export async function countListings(filters: ListingFilters = {}): Promise<number> {
  const { count, error } = await buildListingsQuery(filters, true)
  if (error) throw error
  return count ?? 0
}

/** How many pinned («تثبيت مميز») listings lead the first page. */
export const PINNED_MAX = 4

/**
 * Active listings matching the filters, one page at a time, with the total count.
 * Rows carry `promo` (urgent / pinned badges). With `pinnedFirst`, up to PINNED_MAX
 * pinned listings that match the same filters lead page 1 and are left out of the
 * normal order on every page, so none shows twice.
 */
export async function fetchListings(
  filters: ListingFilters = {},
  opts: { pinnedFirst?: boolean } = {},
): Promise<{ rows: ListingRow[]; total: number }> {
  const pageSize = Math.min(Math.max(filters.pageSize ?? LISTINGS_PAGE_SIZE, 1), 60)
  const page = Math.max(filters.page ?? 1, 1)

  let pinned: ListingRow[] = []
  if (opts.pinnedFirst) {
    const ids = await fetchLivePromotedIds('pinned')
    if (ids.length) {
      const { data, error } = await buildListingsQuery(filters, false).in('id', ids).limit(PINNED_MAX)
      if (error) console.warn('pinned listings:', error.message)
      else pinned = (data ?? []) as unknown as ListingRow[]
    }
  }
  const pinnedIds = pinned.map(r => r.id)
  const build = (head: boolean) => {
    const q = buildListingsQuery(filters, head)
    return pinnedIds.length ? q.not('id', 'in', `(${pinnedIds.join(',')})`) : q
  }

  const from = (page - 1) * pageSize
  const { data, count, error } = await build(false).range(from, from + pageSize - 1)
  if (error) {
    // A page past the end (an old link, or listings sold since) means no rows, not a failure.
    if (error.code === 'PGRST103') {
      const { count: total, error: countError } = await build(true)
      if (countError) throw countError
      return { rows: [], total: (total ?? 0) + pinnedIds.length }
    }
    throw error
  }
  const rows = [...(page === 1 ? pinned : []), ...((data ?? []) as unknown as ListingRow[])]
  return { rows: await withPromotionFlags(rows), total: (count ?? 0) + pinnedIds.length }
}

/** P2-03: the newest live «شارة مستعجل» listings (home page «سيارات... على السريع»). */
export async function fetchUrgentListings(limit = 4): Promise<ListingRow[]> {
  const ids = await fetchLivePromotedIds('urgent', limit)
  if (!ids.length) return []
  const rows = await fetchListingsByIds(ids)
  const order = new Map(ids.map((id, i) => [id, i]))
  return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

export async function fetchListing(id: string) {
  const { data, error } = await supabase
    .from('listings')
    .select(`*, listing_images(url, "order"), listing_tags(tag), users:public_profiles(name, rating, rating_count, created_at)`)
    .eq('id', id)
    .single()

  if (error) throw error

  return {
    ...data,
    images: data.listing_images?.length
      ? [...data.listing_images].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((i: { url: string }) => i.url)
      : [PLACEHOLDER],
    tags: data.listing_tags?.map((t: { tag: string }) => t.tag) ?? [],
    hours: Math.floor((Date.now() - new Date(data.created_at).getTime()) / 3600000),
  }
}

export async function fetchAvailableTags() {
  const { data, error } = await supabase
    .from('listing_tags')
    .select('tag')

  if (error) {
    console.warn('Failed to fetch tags:', error)
    return []
  }

  const uniqueTags = [...new Set((data ?? []).map((t: { tag: string }) => t.tag))]
  return uniqueTags.filter(Boolean).sort()
}

export async function fetchTagStats() {
  const { data, error } = await supabase
    .from('listing_tags')
    .select('tag, listing_id')

  if (error) {
    console.warn('Failed to fetch tag stats:', error)
    return []
  }

  const listingsByTag = new Map<string, Set<string>>()

  ;(data ?? []).forEach((item: { tag: string; listing_id: string }) => {
    if (!listingsByTag.has(item.tag)) {
      listingsByTag.set(item.tag, new Set())
    }
    listingsByTag.get(item.tag)!.add(item.listing_id)
  })

  const stats = Array.from(listingsByTag.entries())
    .map(([tag, listings]) => ({
      tag,
      count: listings.size
    }))
    .sort((a, b) => b.count - a.count)

  return stats
}

const VIEW_TTL_MS = 24 * 60 * 60 * 1000

/** Counts one view per visitor per listing per 24h (server-side RPC on listings.views). */
export async function incrementListingViews(listingId: string) {
  const storageKey = `carna:viewed:${listingId}`
  try {
    const last = Number(localStorage.getItem(storageKey) || 0)
    if (last && Date.now() - last < VIEW_TTL_MS) return false
  } catch { /* storage unavailable: count anyway */ }

  const { error } = await supabase.rpc('increment_listing_views', { lid: listingId })
  if (error) {
    console.warn('Failed to increment view count:', error)
    return false
  }
  try { localStorage.setItem(storageKey, String(Date.now())) } catch { /* ignore */ }
  return true
}

/** Current rows for a set of listing ids (RLS still hides non-active listings of others). */
export async function fetchListingsByIds(ids: string[]): Promise<ListingRow[]> {
  if (!ids.length) return []
  const { data, error } = await supabase
    .from('listings')
    .select(LISTING_SELECT)
    .in('id', ids.slice(0, 200))
  if (error) throw error
  return withPromotionFlags((data ?? []) as unknown as ListingRow[])
}

export async function fetchUserListings(userId: string, offset = 0, limit = 10, statusFilter = 'all') {
  let query = supabase
    .from('listings')
    .select(`*, listing_images(url, "order"), listing_tags(tag), users:public_profiles(name, rating, rating_count)`, { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (statusFilter !== 'all') {
    query = query.eq('status', statusFilter === 'active' ? 'active' : 'sold')
  }

  query = query.range(offset, offset + limit - 1)

  const { data, count, error } = await query

  if (error) throw error

  const listings = (data ?? []).map(l => ({
    ...l,
    image: l.listing_images?.[0]?.url ?? PLACEHOLDER,
    imageCount: l.listing_images?.length ?? 0,
    tags: l.listing_tags?.map((t: { tag: string }) => t.tag) ?? [],
    hours: Math.floor((Date.now() - new Date(l.created_at).getTime()) / 3600000),
    sellerRating: l.users?.rating ?? null,
    sellerRatingCount: l.users?.rating_count ?? 0,
  }))

  return { listings, count: count ?? 0 }
}

/** Makes of active listings, most listed first. */
export async function fetchDistinctMakes(): Promise<string[]> {
  const { data } = await supabase
    .from('listings')
    .select('make')
    .eq('status', 'active')
    .not('make', 'is', null)
    .limit(5000)

  const counts = new Map<string, number>()
  for (const r of data ?? []) {
    const make = (r.make as string | null)?.trim()
    if (make) counts.set(make, (counts.get(make) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar')).map(([m]) => m)
}

/** Models of active listings for one make, most listed first. */
export async function fetchDistinctModels(make: string): Promise<string[]> {
  if (!make) return []
  const { data } = await supabase
    .from('listings')
    .select('model')
    .eq('status', 'active')
    .eq('make', make)
    .not('model', 'is', null)
    .limit(5000)

  const counts = new Map<string, number>()
  for (const r of data ?? []) {
    const model = (r.model as string | null)?.trim()
    if (model) counts.set(model, (counts.get(model) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar')).map(([m]) => m)
}

export async function insertListing(listingData: any) {
  const { data, error } = await supabase
    .from('listings')
    .insert(listingData)
    .select('id')
    .single()

  if (error) throw error
  return data
}

export async function updateListing(id: string, listingData: any) {
  const { data, error } = await supabase
    .from('listings')
    .update(listingData)
    .eq('id', id)
    .select('id')
    .single()

  if (error) throw error
  return data
}

/** The listing's current status, read back after an edit (migration 28 may set 'pending'). */
export async function fetchListingStatus(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('listings').select('status').eq('id', id).single()
  if (error) throw error
  return data?.status ?? null
}

// Admin only: listings_guard keeps inspected_at for everyone else.
export async function setListingInspected(id: string, inspected: boolean) {
  const { data, error } = await supabase
    .from('listings')
    .update({ inspected_at: inspected ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id, inspected_at')
    .single()

  if (error) throw error
  return data
}

export async function updateListingStatus(id: string, status: 'active' | 'expired' | 'sold') {
  const { data, error } = await supabase
    .from('listings')
    .update({ status })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteListing(id: string) {
  const { error } = await supabase
    .from('listings')
    .delete()
    .eq('id', id)

  if (error) throw error
  return true
}

/** Links uploaded image URLs to a listing; startOrder continues after its existing images. */
export async function uploadListingImages(listingId: string, imageUrls: string[], startOrder = 0) {
  if (!imageUrls || imageUrls.length === 0) return []

  const uploadPromises = imageUrls.map(async (url, index) => {
    const { error: dbError } = await supabase
      .from('listing_images')
      .insert({
        listing_id: listingId,
        url: url,
        order: startOrder + index
      })

    if (dbError) throw dbError
    return url
  })

  return Promise.all(uploadPromises)
}
