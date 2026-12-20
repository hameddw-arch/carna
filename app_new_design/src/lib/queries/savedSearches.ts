// P2-08: «أعلمني بالسيارات الجديدة» — saved /browse filters (migration 36).
// Saving and switching off go through RPCs; the matching and the 3-per-day cap run in the
// database when a listing becomes active, so the client never decides who is notified.
import { supabase } from '../supabase'
import type { ListingFilters } from './listings'
import { BODY_TYPE_LABELS, CONDITION_LABELS, CUSTOMS_STATUS_LABELS } from '../listingFields'
import { TRANSMISSION_OPTIONS } from '../listingSearch'
import { formatNumber } from '../format'

/** The filter keys a saved search keeps (sort and paging are not part of a search). */
export type SavedSearchFilters = Omit<ListingFilters, 'sort' | 'page' | 'pageSize'>

export interface SavedSearch {
  id: string
  filters: SavedSearchFilters
  label: string
  active: boolean
  created_at: string
  last_notified_at: string | null
}

export const SAVED_SEARCHES_MAX = 10

export class SavedSearchError extends Error {
  code: 'too_many' | 'empty' | 'auth' | 'unknown'
  constructor(code: SavedSearchError['code'], message: string) {
    super(message)
    this.code = code
  }
}

function toError(e: { message?: string } | null): SavedSearchError {
  const m = e?.message ?? ''
  if (m.includes('TOO_MANY')) return new SavedSearchError('too_many', `وصلت إلى الحد الأقصى (${SAVED_SEARCHES_MAX} عمليات بحث مفعّلة). أوقف بحثاً قديماً من صفحة المفضلة.`)
  if (m.includes('EMPTY_FILTERS')) return new SavedSearchError('empty', 'اختر فلتراً واحداً على الأقل (ماركة، سعر، محافظة…) قبل حفظ البحث.')
  if (m.includes('NOT_AUTHENTICATED')) return new SavedSearchError('auth', 'سجّل الدخول أولاً.')
  return new SavedSearchError('unknown', 'تعذّر حفظ البحث. حاول مرة أخرى.')
}

/** Only the filters that narrow results, with empty values dropped. */
export function searchFiltersOf(f: ListingFilters): SavedSearchFilters {
  return Object.fromEntries(
    Object.entries(f).filter(([k, v]) => k !== 'sort' && k !== 'page' && k !== 'pageSize' && v !== undefined && v !== null && v !== ''),
  ) as SavedSearchFilters
}

/** A short Arabic description, e.g. «تويوتا كامري · دمشق · حتى 50٬000٬000 ل.س». */
export function describeSearch(f: SavedSearchFilters): string {
  const parts: string[] = []
  if (f.make) parts.push(f.model ? `${f.make} ${f.model}` : f.make)
  if (f.q) parts.push(`«${f.q}»`)
  if (f.city) parts.push(f.city)
  if (f.bodyType) parts.push(BODY_TYPE_LABELS[f.bodyType])
  if (f.condition) parts.push(CONDITION_LABELS[f.condition])
  if (f.yearFrom && f.yearTo) parts.push(`${f.yearFrom}–${f.yearTo}`)
  else if (f.yearFrom) parts.push(`من ${f.yearFrom}`)
  else if (f.yearTo) parts.push(`حتى ${f.yearTo}`)
  if (f.priceFrom && f.priceTo) parts.push(`${formatNumber(f.priceFrom)}–${formatNumber(f.priceTo)} ل.س`)
  else if (f.priceFrom) parts.push(`من ${formatNumber(f.priceFrom)} ل.س`)
  else if (f.priceTo) parts.push(`حتى ${formatNumber(f.priceTo)} ل.س`)
  if (f.kmMax) parts.push(`حتى ${formatNumber(f.kmMax)} كم`)
  if (f.fuel) parts.push(f.fuel)
  if (f.transmission) parts.push(TRANSMISSION_OPTIONS.find(t => t.value === f.transmission)?.label ?? f.transmission)
  if (f.customsStatus) parts.push(CUSTOMS_STATUS_LABELS[f.customsStatus])
  if (f.tag) parts.push(`#${f.tag}`)
  return parts.join(' · ').slice(0, 120) || 'بحث محفوظ'
}

export async function saveSearch(filters: ListingFilters): Promise<string> {
  const clean = searchFiltersOf(filters)
  const { data, error } = await supabase.rpc('save_search', { p_filters: clean, p_label: describeSearch(clean) })
  if (error) throw toError(error)
  return data as string
}

export async function fetchMySavedSearches(): Promise<SavedSearch[]> {
  const { data, error } = await supabase
    .from('saved_searches')
    .select('id, filters, label, active, created_at, last_notified_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as SavedSearch[]
}

export async function setSavedSearchActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_saved_search_active', { p_id: id, p_active: active })
  if (error) throw toError(error)
}
