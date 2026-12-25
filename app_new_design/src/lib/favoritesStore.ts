// One favorites list shared by every heart button on the page.
// Signed in: the database decides which cars are saved, so the list follows the account to every device;
// localStorage keeps a copy of the details (title, photo) to show at once.
// Guests: localStorage only.

import { fetchFavoritesDb, addFavoriteDb, removeFavoriteDb, fetchListingsByIds } from './queries/index'
import { toCarCard } from './listingMapper'

export interface FavoriteItem {
  id: string // listing id
  title: string
  year: number
  km?: number | null
  /** @deprecated older saved favorites stored km here */
  mileage?: number
  location: string
  price: number
  currency?: 'USD' | 'SYP'
  image: string
  verified?: boolean
}

export interface FavoritesState {
  items: FavoriteItem[]
  /** Guests are always «ready». */
  status: 'loading' | 'ready' | 'error'
}

interface Account {
  state: FavoritesState
  syncing: Promise<void> | null
  synced: boolean
  /** Number of the last change made here, per car: a sync or a failed save must not undo a newer change. */
  changes: Map<string, number>
  /** Saves run one after the other, so quick double taps reach the database in order. */
  queue: Promise<void>
}

const accounts = new Map<string, Account>()
const listeners = new Set<() => void>()
let changeCount = 0

const storageKey = (userId: string | null) => (userId ? `favorites_${userId}` : 'favorites_guest')
/** Set once the cars saved only in this browser (before the list was read from the database) were uploaded. */
const uploadedKey = (userId: string) => `favorites_uploaded_${userId}`

function readStorage(key: string): FavoriteItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeStorage(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* storage full or blocked */ }
}

function accountOf(userId: string | null): Account {
  const key = storageKey(userId)
  let account = accounts.get(key)
  if (!account) {
    account = {
      state: { items: readStorage(key), status: userId ? 'loading' : 'ready' },
      syncing: null,
      synced: false,
      changes: new Map(),
      queue: Promise.resolve(),
    }
    accounts.set(key, account)
  }
  return account
}

function update(userId: string | null, patch: Partial<FavoritesState>) {
  const account = accountOf(userId)
  account.state = { ...account.state, ...patch }
  if (patch.items) writeStorage(storageKey(userId), JSON.stringify(patch.items))
  listeners.forEach(notify => notify())
}

export const getFavorites = (userId: string | null): FavoritesState => accountOf(userId).state

// Another tab changed the list.
function onStorage(e: StorageEvent) {
  for (const [key, account] of accounts) {
    if (e.key !== key) continue
    account.state = { ...account.state, items: readStorage(key) }
    listeners.forEach(notify => notify())
  }
}

export function subscribeFavorites(notify: () => void) {
  if (!listeners.size) window.addEventListener('storage', onStorage)
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (!listeners.size) window.removeEventListener('storage', onStorage)
  }
}

/** Uploads cars saved only in this browser, once. Returns false when some must be tried again later. */
async function uploadLocalOnly(userId: string, items: FavoriteItem[]) {
  let done = true
  for (const item of items) {
    try {
      await addFavoriteDb(userId, item.id)
    } catch (err) {
      const code = (err as { code?: string })?.code
      // 23503: the listing was deleted. 22P02: not a listing id. Neither can ever be saved.
      if (code !== '23503' && code !== '22P02') done = false
    }
  }
  return done
}

async function fetchItems(ids: string[]): Promise<FavoriteItem[]> {
  const items: FavoriteItem[] = []
  for (let i = 0; i < ids.length; i += 200) {
    for (const row of await fetchListingsByIds(ids.slice(i, i + 200))) {
      const car = toCarCard(row)
      items.push({
        id: car.id, title: car.title, year: car.year ?? 0, km: car.km, location: car.location,
        price: car.price ?? 0, currency: car.currency, image: car.image,
      })
    }
  }
  return items
}

async function sync(userId: string, account: Account) {
  const startedAt = changeCount
  if (account.state.status === 'error') update(userId, { status: 'loading' })
  try {
    await account.queue
    let ids = await fetchFavoritesDb(userId)

    let keepLocal = false
    if (!localStorage.getItem(uploadedKey(userId))) {
      const localOnly = account.state.items.filter(i => !ids.includes(i.id) && !account.changes.has(i.id))
      keepLocal = !(await uploadLocalOnly(userId, localOnly))
      if (localOnly.length) ids = await fetchFavoritesDb(userId)
      if (!keepLocal) writeStorage(uploadedKey(userId), '1')
    }

    // Details of cars saved on another device. A listing that is no longer public is not returned, so it is not shown.
    const known = new Set(account.state.items.map(i => i.id))
    const added = await fetchItems(ids.filter(id => !known.has(id)))

    const changedHere = (id: string) => (account.changes.get(id) ?? 0) > startedAt
    const current = account.state.items
    const byId = new Map([...added, ...current].map(i => [i.id, i]))
    const inDb = new Set(ids)
    const items = [
      ...ids.filter(id => !changedHere(id)).flatMap(id => byId.get(id) ?? []),
      ...current.filter(i => changedHere(i.id) || (keepLocal && !inDb.has(i.id))),
    ]
    account.synced = true
    update(userId, { items, status: 'ready' })
  } catch (err) {
    console.error('Error loading favorites:', err)
    update(userId, { status: 'error' })
  }
}

/** Reads the account's list from the database. Calls made while one is running share it. */
export function refreshFavorites(userId: string): Promise<void> {
  const account = accountOf(userId)
  account.syncing ??= sync(userId, account).finally(() => { account.syncing = null })
  return account.syncing
}

/** Reads the list once per page load, however many heart buttons ask for it. */
export function loadFavorites(userId: string) {
  const account = accountOf(userId)
  if (!account.synced && account.state.status !== 'error') void refreshFavorites(userId)
}

function setSaved(userId: string | null, item: FavoriteItem, saved: boolean) {
  const others = accountOf(userId).state.items.filter(i => i.id !== item.id)
  update(userId, { items: saved ? [...others, item] : others })
}

function change(userId: string | null, item: FavoriteItem, saved: boolean) {
  const account = accountOf(userId)
  const n = ++changeCount
  account.changes.set(item.id, n)
  setSaved(userId, item, saved)
  if (!userId) return
  account.queue = account.queue
    .then(() => (saved ? addFavoriteDb(userId, item.id) : removeFavoriteDb(userId, item.id)))
    .catch(err => {
      console.error('Error saving favorite:', err)
      // Not saved: show what the account really has, unless the button was pressed again since.
      if (account.changes.get(item.id) === n) setSaved(userId, item, !saved)
    })
}

export function toggleFavorite(userId: string | null, item: FavoriteItem) {
  change(userId, item, !accountOf(userId).state.items.some(i => i.id === item.id))
}

export function removeFavorite(userId: string | null, id: string) {
  const item = accountOf(userId).state.items.find(i => i.id === id)
  if (item) change(userId, item, false)
}
