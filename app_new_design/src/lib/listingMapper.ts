// One place to turn a listings row (as returned by the listings queries) into
// what the UI shows. No invented values: missing data stays null/undefined and
// the components hide the field or show «—».

import type { ListingRow } from '../types'
import type { Currency } from './format'
import { BODY_TYPE_LABELS, PAINT_STATUS_LABELS } from './listingFields'
import { PLACEHOLDER } from './queries/utils'

export interface CarCardData {
  id: string
  title: string
  price: number | null
  currency: Currency
  location: string
  year: number | null
  km: number | null
  image: string
  transmission: string | null
  fuel: string | null
  /** Arabic labels, ready to show. */
  bodyType: string | null
  paint: string | null
  viewCount?: number
  isNegotiable: boolean
  acceptsSwap: boolean
  tags: string[]
  /** Live paid «شارة مستعجل» (P2-03), not the old «عاجل» tag. */
  urgent: boolean
  /** Live paid «تثبيت مميز». */
  pinned: boolean
}

export function listingTitle(row: Pick<ListingRow, 'title' | 'make' | 'model' | 'year'>): string {
  if (row.title?.trim()) return row.title.trim()
  return [row.make, row.model, row.year].filter(Boolean).join(' ') || 'سيارة'
}

export function firstImage(row: Pick<ListingRow, 'listing_images'>): string {
  const imgs = [...(row.listing_images ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  return imgs[0]?.url ?? PLACEHOLDER
}

export function toCarCard(row: ListingRow): CarCardData {
  return {
    id: row.id,
    title: listingTitle(row),
    price: row.price ?? null,
    currency: row.price_currency === 'USD' ? 'USD' : 'SYP',
    location: row.city ?? '',
    year: row.year ?? null,
    km: row.km ?? null,
    image: firstImage(row),
    transmission: row.transmission ?? null,
    fuel: row.fuel ?? null,
    bodyType: row.body_type ? BODY_TYPE_LABELS[row.body_type] ?? null : null,
    paint: row.paint_status ? PAINT_STATUS_LABELS[row.paint_status] ?? null : null,
    viewCount: row.views ?? undefined,
    isNegotiable: !!row.is_negotiable,
    acceptsSwap: !!row.accepts_swap,
    tags: row.listing_tags?.map(t => t.tag) ?? [],
    urgent: !!row.promo?.urgent,
    pinned: !!row.promo?.pinned,
  }
}
