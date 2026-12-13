// The car search lives in the URL (/browse?make=…&yearFrom=…) so results can be shared and the back button works.
import type { ListingFilters, ListingSort } from './queries/listings';
import { isCurrency } from './format';
import { BODY_TYPE_LABELS, CONDITION_LABELS, CUSTOMS_STATUS_LABELS } from './listingFields';
import type { BodyType, CarCondition, CustomsStatus } from '../types';

/** Stored values of listings.fuel (the Post Ad form writes these). */
export const FUEL_OPTIONS = ['بنزين', 'ديزل', 'كهرباء', 'هجين', 'غاز'] as const;

/** Stored values of listings.transmission, with the label shown in filters. */
export const TRANSMISSION_OPTIONS: { value: string; label: string }[] = [
  { value: 'أوتوماتيك', label: 'أوتوماتيك' },
  { value: 'عادي', label: 'عادي (يدوي)' },
];

export const KM_MAX_OPTIONS = [50000, 100000, 150000, 200000, 300000];

export const SORT_OPTIONS: { value: ListingSort; label: string }[] = [
  { value: 'newest', label: 'الأحدث أولاً' },
  { value: 'price_asc', label: 'السعر: من الأقل للأعلى' },
  { value: 'price_desc', label: 'السعر: من الأعلى للأقل' },
];

export const MIN_YEAR = 1980;

/** Newest first: next year down to 1980. */
export function yearOptions(): number[] {
  const max = new Date().getFullYear() + 1;
  return Array.from({ length: max - MIN_YEAR + 1 }, (_, i) => max - i);
}

function int(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}

function oneOf<T extends string>(v: string | null, allowed: Record<T, string>): T | undefined {
  return v && v in allowed ? (v as T) : undefined;
}

/** Reads only known keys with valid values; anything else in the URL is ignored. */
export function filtersFromParams(sp: URLSearchParams): ListingFilters {
  const sort = sp.get('sort');
  const currency = sp.get('currency');
  const fuel = sp.get('fuel');
  const transmission = sp.get('transmission');
  return {
    q: sp.get('q')?.trim() || undefined,
    city: sp.get('city') || undefined,
    make: sp.get('make') || undefined,
    model: sp.get('make') ? sp.get('model') || undefined : undefined,
    yearFrom: int(sp.get('yearFrom')),
    yearTo: int(sp.get('yearTo')),
    priceFrom: int(sp.get('priceFrom')),
    priceTo: int(sp.get('priceTo')),
    currency: isCurrency(currency) ? currency : undefined,
    kmMax: int(sp.get('kmMax')),
    fuel: fuel && (FUEL_OPTIONS as readonly string[]).includes(fuel) ? fuel : undefined,
    transmission: transmission && TRANSMISSION_OPTIONS.some(t => t.value === transmission) ? transmission : undefined,
    bodyType: oneOf<BodyType>(sp.get('bodyType'), BODY_TYPE_LABELS),
    condition: oneOf<CarCondition>(sp.get('condition'), CONDITION_LABELS),
    customsStatus: oneOf<CustomsStatus>(sp.get('customs'), CUSTOMS_STATUS_LABELS),
    tag: sp.get('tag') || undefined,
    sort: sort === 'price_asc' || sort === 'price_desc' ? sort : 'newest',
    page: int(sp.get('page')) ?? 1,
  };
}

/** URL keys used for each filter (customs is shorter in the URL). */
const PARAM_KEYS: Partial<Record<keyof ListingFilters, string>> = { customsStatus: 'customs' };

/** Filters → query string, dropping empty values, the default sort and page 1. */
export function paramsFromFilters(f: ListingFilters): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(f) as [keyof ListingFilters, unknown][]) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'sort' && value === 'newest') continue;
    if (key === 'page' && value === 1) continue;
    if (key === 'pageSize') continue;
    sp.set(PARAM_KEYS[key] ?? key, String(value));
  }
  return sp;
}

/** The filters that narrow the results (not sort/page), for analytics and "clear" buttons. */
export function activeFilterEntries(f: ListingFilters): [string, string][] {
  return Object.entries(f)
    .filter(([k, v]) => k !== 'sort' && k !== 'page' && k !== 'pageSize' && v !== undefined && v !== '')
    .map(([k, v]) => [k, String(v)]);
}
