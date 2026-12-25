import { describe, expect, it } from 'vitest'
import type { ListingRow } from '../types'
import { firstImage, listingTitle, toCarCard } from './listingMapper'
import { PLACEHOLDER } from './queries/utils'

function row(fields: Partial<ListingRow>): ListingRow {
  return { id: 'l1', ...fields } as ListingRow
}

describe('listingTitle', () => {
  it('uses the trimmed title when there is one', () => {
    expect(listingTitle(row({ title: '  كيا سيراتو  ', make: 'كيا' }))).toBe('كيا سيراتو')
  })
  it('falls back to make, model and year', () => {
    expect(listingTitle(row({ title: ' ', make: 'تويوتا', model: 'كورولا', year: 2015 }))).toBe('تويوتا كورولا 2015')
  })
  it('falls back to «سيارة» when nothing is known', () => {
    expect(listingTitle(row({ title: null as unknown as string }))).toBe('سيارة')
  })
})

describe('firstImage', () => {
  it('picks the image with the lowest order', () => {
    const r = row({ listing_images: [{ url: 'b.webp', order: 2 }, { url: 'a.webp', order: 0 }] as ListingRow['listing_images'] })
    expect(firstImage(r)).toBe('a.webp')
  })
  it('uses the placeholder when there are no images', () => {
    expect(firstImage(row({ listing_images: [] }))).toBe(PLACEHOLDER)
    expect(firstImage(row({}))).toBe(PLACEHOLDER)
  })
})

describe('toCarCard', () => {
  it('maps a full row', () => {
    const card = toCarCard(row({
      id: 'abc',
      title: 'هيونداي النترا',
      price: 9500,
      price_currency: 'USD',
      city: 'دمشق',
      year: 2018,
      km: 120000,
      views: 42,
      fuel: 'بنزين',
      body_type: 'sedan',
      paint_status: 'partial',
      is_negotiable: true,
      accepts_swap: false,
      listing_images: [{ url: 'x-w1200.webp', order: 0 }] as ListingRow['listing_images'],
      listing_tags: [{ tag: 'عاجل' }] as ListingRow['listing_tags'],
    }))
    expect(card).toEqual({
      id: 'abc',
      title: 'هيونداي النترا',
      price: 9500,
      currency: 'USD',
      location: 'دمشق',
      year: 2018,
      km: 120000,
      image: 'x-w1200.webp',
      transmission: null,
      fuel: 'بنزين',
      bodyType: 'سيدان',
      paint: 'مدهونة جزئياً',
      viewCount: 42,
      isNegotiable: true,
      acceptsSwap: false,
      tags: ['عاجل'],
      // P2-03: the old «عاجل» tag no longer makes a card urgent; only a paid promotion does.
      urgent: false,
      pinned: false,
    })
  })
  it('takes the badges from live promotions', () => {
    const card = toCarCard(row({ make: 'كيا', promo: { urgent: true, pinned: false } }))
    expect(card.urgent).toBe(true)
    expect(card.pinned).toBe(false)
  })
  it('invents nothing for missing data', () => {
    const card = toCarCard(row({ make: 'كيا' }))
    expect(card.price).toBeNull()
    expect(card.year).toBeNull()
    expect(card.km).toBeNull()
    expect(card.fuel).toBeNull()
    expect(card.bodyType).toBeNull()
    expect(card.paint).toBeNull()
    expect(card.location).toBe('')
    expect(card.viewCount).toBeUndefined()
    expect(card.image).toBe(PLACEHOLDER)
    expect(card.tags).toEqual([])
    expect(card.isNegotiable).toBe(false)
    expect(card.acceptsSwap).toBe(false)
  })
  it('treats any currency other than USD as SYP', () => {
    expect(toCarCard(row({ price_currency: 'SYP' } as Partial<ListingRow>)).currency).toBe('SYP')
    expect(toCarCard(row({})).currency).toBe('SYP')
  })
})
