import { describe, expect, it } from 'vitest'
import { activeFilterEntries, filtersFromParams, paramsFromFilters } from './listingSearch'

describe('filtersFromParams', () => {
  it('reads known keys with valid values', () => {
    const f = filtersFromParams(new URLSearchParams('make=كيا&model=سيراتو&yearFrom=2015&priceTo=10000&currency=USD&fuel=بنزين&sort=price_asc&page=2&customs=cleared'))
    expect(f.make).toBe('كيا')
    expect(f.model).toBe('سيراتو')
    expect(f.yearFrom).toBe(2015)
    expect(f.priceTo).toBe(10000)
    expect('currency' in f).toBe(false) // all prices are SYP; the old param is ignored
    expect(f.fuel).toBe('بنزين')
    expect(f.sort).toBe('price_asc')
    expect(f.page).toBe(2)
    expect(f.customsStatus).toBe('cleared')
  })
  it('ignores invalid values and unknown keys', () => {
    const f = filtersFromParams(new URLSearchParams('yearFrom=abc&priceFrom=-5&currency=EUR&fuel=نووي&sort=random&page=0&bodyType=tank&evil=1'))
    expect(f.yearFrom).toBeUndefined()
    expect(f.priceFrom).toBeUndefined()
    expect(f.fuel).toBeUndefined()
    expect(f.bodyType).toBeUndefined()
    expect(f.sort).toBe('newest')
    expect(f.page).toBe(1)
    expect('evil' in f).toBe(false)
  })
  it('drops the model when there is no make', () => {
    expect(filtersFromParams(new URLSearchParams('model=سيراتو')).model).toBeUndefined()
  })
  it('trims the search text and drops it when empty', () => {
    expect(filtersFromParams(new URLSearchParams('q=%20كورولا%20')).q).toBe('كورولا')
    expect(filtersFromParams(new URLSearchParams('q=%20%20')).q).toBeUndefined()
  })
})

describe('paramsFromFilters', () => {
  it('drops empty values, the default sort and page 1', () => {
    const sp = paramsFromFilters({ make: 'كيا', city: '', sort: 'newest', page: 1, pageSize: 24 })
    expect(sp.toString()).toBe(new URLSearchParams({ make: 'كيا' }).toString())
  })
  it('writes customsStatus as customs', () => {
    expect(paramsFromFilters({ customsStatus: 'cleared' }).get('customs')).toBe('cleared')
  })
  it('round-trips through the URL', () => {
    const f = filtersFromParams(new URLSearchParams('make=تويوتا&model=كورولا&yearTo=2020&kmMax=150000&sort=price_desc&page=3'))
    expect(filtersFromParams(paramsFromFilters(f))).toEqual(f)
  })
})

describe('activeFilterEntries', () => {
  it('lists only filters that narrow the results', () => {
    expect(activeFilterEntries({ make: 'كيا', q: '', sort: 'price_asc', page: 2, pageSize: 24 })).toEqual([['make', 'كيا']])
  })
})
