import { afterEach, describe, expect, it, vi } from 'vitest'
import { getOptimizedImageUrl, imageSrcSet } from './imageUrl'
import { daysUntil, formatPlanPrice, isLiveSubscription } from './planUtils'
import { MIN_REVIEWS_FOR_RATING, workshopRating } from './workshopRating'

describe('getOptimizedImageUrl / imageSrcSet', () => {
  const up = 'https://images.carna.online/u/1/car-w1200.webp'
  it('swaps the width of an uploaded copy', () => {
    expect(getOptimizedImageUrl(up, 300)).toBe('https://images.carna.online/u/1/car-w300.webp')
    expect(getOptimizedImageUrl(up)).toBe(up)
  })
  it('leaves older images without copies unchanged', () => {
    expect(getOptimizedImageUrl('https://x/old.jpg', 300)).toBe('https://x/old.jpg')
    expect(getOptimizedImageUrl('')).toBe('')
    expect(imageSrcSet('https://x/old.jpg')).toBeUndefined()
  })
  it('lists the three widths in srcset', () => {
    expect(imageSrcSet(up)).toBe(
      'https://images.carna.online/u/1/car-w300.webp 300w, https://images.carna.online/u/1/car-w600.webp 600w, https://images.carna.online/u/1/car-w1200.webp 1200w',
    )
  })
})

describe('planUtils', () => {
  afterEach(() => { vi.useRealTimers() })
  it('formats plan prices', () => {
    expect(formatPlanPrice({ price_syp: 0 })).toBe('مجاناً')
    expect(formatPlanPrice({ price_syp: 150000 })).toBe('150,000\u00a0ل.س')
  })
  it('counts whole days left, never negative', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T12:00:00Z'))
    expect(daysUntil('2026-12-20T12:00:00Z')).toBe(3)
    expect(daysUntil('2026-12-17T13:00:00Z')).toBe(1)
    expect(daysUntil('2026-12-01T00:00:00Z')).toBe(0)
    expect(daysUntil(null)).toBeNull()
  })
  it('treats only active, unexpired subscriptions as live', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T12:00:00Z'))
    expect(isLiveSubscription({ status: 'active', ends_at: null })).toBe(true)
    expect(isLiveSubscription({ status: 'active', ends_at: '2027-01-01T00:00:00Z' })).toBe(true)
    expect(isLiveSubscription({ status: 'active', ends_at: '2026-12-01T00:00:00Z' })).toBe(false)
    expect(isLiveSubscription({ status: 'cancelled', ends_at: null } as Parameters<typeof isLiveSubscription>[0])).toBe(false)
  })
})

describe('workshopRating', () => {
  it('hides the rating below the minimum number of reviews', () => {
    expect(workshopRating({ rating: 4.8, reviews_count: MIN_REVIEWS_FOR_RATING - 1 })).toBeNull()
  })
  it('shows one decimal once there are enough reviews', () => {
    expect(workshopRating({ rating: '4.25', reviews_count: MIN_REVIEWS_FOR_RATING })).toEqual({ value: '4.3', count: MIN_REVIEWS_FOR_RATING })
  })
  it('hides a missing or zero rating', () => {
    expect(workshopRating({ rating: null, reviews_count: 10 })).toBeNull()
    expect(workshopRating({ rating: 0, reviews_count: 10 })).toBeNull()
  })
})
