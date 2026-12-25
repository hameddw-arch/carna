import { describe, expect, it } from 'vitest'
import { COUNT, formatCount, formatKm, formatNumber, formatPrice, formatPriceAlt, isCurrency } from './format'

describe('formatNumber', () => {
  it('uses Western digits with thousands separators', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
  })
  it('rounds to the allowed fraction digits', () => {
    expect(formatNumber(1234.567)).toBe('1,235')
    expect(formatNumber(1234.567, 2)).toBe('1,234.57')
  })
  it('shows a dash for missing or invalid values', () => {
    expect(formatNumber(null)).toBe('—')
    expect(formatNumber(undefined)).toBe('—')
    expect(formatNumber(Number.NaN)).toBe('—')
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatPrice', () => {
  it('formats dollars with a leading $', () => {
    expect(formatPrice(6800, 'USD')).toBe('$6,800')
    expect(formatPrice(6800.5, 'USD')).toBe('$6,800.5')
  })
  it('formats Syrian pounds with ل.س and no fractions', () => {
    expect(formatPrice(680000, 'SYP')).toBe('680,000\u00a0ل.س')
    expect(formatPrice(680000.7, 'SYP')).toBe('680,001\u00a0ل.س')
  })
  it('treats an unknown or missing currency as SYP', () => {
    expect(formatPrice(1000, null)).toBe('1,000\u00a0ل.س')
    expect(formatPrice(1000, 'EUR')).toBe('1,000\u00a0ل.س')
  })
  it('shows a dash for a missing, zero or negative amount', () => {
    expect(formatPrice(null, 'USD')).toBe('—')
    expect(formatPrice(0, 'USD')).toBe('—')
    expect(formatPrice(-5, 'SYP')).toBe('—')
  })
})

describe('formatPriceAlt', () => {
  it('converts USD to SYP with the rate', () => {
    expect(formatPriceAlt(100, 'USD', 130)).toBe('≈ 13,000\u00a0ل.س')
  })
  it('converts SYP to USD with the rate, rounded', () => {
    expect(formatPriceAlt(13050, 'SYP', 130)).toBe('≈ $100')
  })
  it('returns null without a rate or a price, so nothing is shown', () => {
    expect(formatPriceAlt(100, 'USD', null)).toBeNull()
    expect(formatPriceAlt(100, 'USD', 0)).toBeNull()
    expect(formatPriceAlt(null, 'USD', 130)).toBeNull()
    expect(formatPriceAlt(0, 'SYP', 130)).toBeNull()
  })
})

describe('formatKm', () => {
  it('adds the كم unit', () => {
    expect(formatKm(85000)).toBe('85,000\u00a0كم')
    expect(formatKm(0)).toBe('0\u00a0كم')
  })
  it('shows a dash when unknown', () => {
    expect(formatKm(null)).toBe('—')
    expect(formatKm(undefined)).toBe('—')
  })
})

describe('isCurrency', () => {
  it('accepts only USD and SYP', () => {
    expect(isCurrency('USD')).toBe(true)
    expect(isCurrency('SYP')).toBe(true)
    expect(isCurrency('usd')).toBe(false)
    expect(isCurrency('EUR')).toBe(false)
    expect(isCurrency(null)).toBe(false)
  })
})

describe('formatCount', () => {
  it('uses the Arabic form that goes with the number', () => {
    const day = (n: number) => formatCount(n, COUNT.day).replace('\u00a0', ' ')
    expect([0, 1, 2, 3, 10, 11, 30, 99, 100, 102, 103, 1000].map(day)).toEqual([
      '0 يوم', 'يوم واحد', 'يومان', '3 أيام', '10 أيام', '11 يوماً', '30 يوماً', '99 يوماً', '100 يوم', '102 يوم', '103 أيام', '1,000 يوم',
    ])
  })
  it('changes the dual after a preposition', () => {
    expect(formatCount(2, COUNT.day, true)).toBe('يومين')
    expect(formatCount(2, COUNT.car)).toBe('سيارتان')
  })
})
