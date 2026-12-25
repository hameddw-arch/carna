import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  fetchFavoritesDb: vi.fn(), addFavoriteDb: vi.fn(), removeFavoriteDb: vi.fn(), fetchListingsByIds: vi.fn(),
}))
vi.mock('./queries/index', () => db)

const item = (id: string) => ({ id, title: id, year: 2020, location: '', price: 1, image: '' })
let saved: string[]
let storage: Map<string, string>
let store: typeof import('./favoritesStore')
const ids = () => store.getFavorites('u').items.map(i => i.id)
const settle = () => new Promise(r => setTimeout(r, 0))

beforeEach(async () => {
  vi.resetModules()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, v) },
  })
  saved = []
  db.fetchFavoritesDb.mockReset().mockImplementation(async () => [...saved])
  db.addFavoriteDb.mockReset().mockImplementation(async (_u: string, id: string) => { if (!saved.includes(id)) saved.push(id) })
  db.removeFavoriteDb.mockReset().mockImplementation(async (_u: string, id: string) => { saved = saved.filter(s => s !== id) })
  db.fetchListingsByIds.mockReset().mockImplementation(async (list: string[]) => list.map(id => ({ id, title: id })))
  store = await import('./favoritesStore')
})

describe('favorites', () => {
  it('asks the database once for many buttons', async () => {
    saved = ['a']
    for (let i = 0; i < 17; i++) store.loadFavorites('u')
    await store.refreshFavorites('u')
    store.loadFavorites('u')
    expect(db.fetchFavoritesDb).toHaveBeenCalledTimes(1)
  })

  it('shows cars saved on another device and drops the ones removed there', async () => {
    storage.set('favorites_uploaded_u', '1')
    storage.set('favorites_u', JSON.stringify([item('gone'), item('kept')]))
    saved = ['kept', 'new']
    await store.refreshFavorites('u')
    expect(ids()).toEqual(['kept', 'new'])
    expect(db.fetchListingsByIds).toHaveBeenCalledWith(['new'])
  })

  it('uploads cars that were saved only in this browser, once', async () => {
    storage.set('favorites_u', JSON.stringify([item('old'), item('deleted')]))
    db.addFavoriteDb.mockImplementation(async (_u: string, id: string) => {
      if (id === 'deleted') throw { code: '23503' }
      saved.push(id)
    })
    await store.refreshFavorites('u')
    expect(ids()).toEqual(['old'])
    saved = []
    await store.refreshFavorites('u')
    expect(ids()).toEqual([])
  })

  it('keeps the browser copy when the upload or the request fails', async () => {
    storage.set('favorites_u', JSON.stringify([item('old')]))
    db.addFavoriteDb.mockRejectedValue(new Error('offline'))
    await store.refreshFavorites('u')
    expect(ids()).toEqual(['old'])
    db.fetchFavoritesDb.mockRejectedValue(new Error('offline'))
    await store.refreshFavorites('u')
    expect(ids()).toEqual(['old'])
    expect(store.getFavorites('u').status).toBe('error')
  })

  it('does not undo a change made while the list was loading', async () => {
    saved = ['a']
    storage.set('favorites_uploaded_u', '1')
    storage.set('favorites_u', JSON.stringify([item('a')]))
    const loading = store.refreshFavorites('u')
    store.toggleFavorite('u', item('b'))
    store.removeFavorite('u', 'a')
    await loading
    expect(ids()).toEqual(['b'])
    await settle()
    expect(saved).toEqual(['b'])
  })

  it('goes back when the database refuses the change', async () => {
    db.addFavoriteDb.mockRejectedValue(new Error('offline'))
    store.toggleFavorite('u', item('a'))
    expect(ids()).toEqual(['a'])
    await settle()
    expect(ids()).toEqual([])
  })

  it('keeps the guest list in the browser only', () => {
    store.toggleFavorite(null, item('a'))
    expect(JSON.parse(storage.get('favorites_guest')!)).toHaveLength(1)
    expect(store.getFavorites('u').items).toEqual([])
    expect(db.addFavoriteDb).not.toHaveBeenCalled()
  })
})
