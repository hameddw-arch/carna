import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { ListingFilters } from '../lib/queries/listings';
import { countListings, fetchDistinctMakes, fetchDistinctModels } from '../lib/queries/listings';
import type { ListingSort } from '../lib/queries/listings';
import {
  FUEL_OPTIONS,
  KM_MAX_OPTIONS,
  SORT_OPTIONS,
  TRANSMISSION_OPTIONS,
  extraFilterCount,
  filterChips,
  filtersFromParams,
  paramsFromFilters,
  yearOptions,
} from '../lib/listingSearch';
import { BODY_TYPE_LABELS, CONDITION_LABELS, CUSTOMS_STATUS_LABELS } from '../lib/listingFields';
import { formatNumber } from '../lib/format';
import Icon from './Icon';

interface CarFiltersProps {
  governorates: string[];
  /** Popular tags with counts, shown as chips (browse page only). */
  tagStats?: { tag: string; count: number }[];
  /**
   * P1-07 (/browse): below 768px the panel is hidden behind a fixed «فلترة وترتيب» button
   * that opens it as a bottom sheet, with sort inside and a live result count.
   */
  mobileSheet?: boolean;
}

const selectClass =
  'min-h-11 border border-border-light dark:border-border-light bg-surface-white dark:bg-surface dark:text-on-surface rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow';
const labelClass = 'text-[14px] leading-5 font-medium text-on-surface-variant';
const chipClass = (active: boolean) =>
  `min-h-11 px-md py-xs border rounded-full font-label-sm transition-colors ${
    active
      ? 'border-primary bg-primary-container dark:bg-primary-container/20 text-on-primary-container dark:text-primary'
      : 'border-border-light text-text-muted dark:text-on-surface-variant hover:border-primary'
  }`;

const YEARS = yearOptions();

/**
 * P1-03: one filter panel for the home page and /browse. The URL is the source of truth:
 * "تطبيق" always lands on /browse with the chosen filters, so a search can be shared or bookmarked.
 */
export default function CarFilters({ governorates, tagStats, mobileSheet = false }: CarFiltersProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const paramsKey = pathname === '/browse' ? searchParams.toString() : '';

  const [draft, setDraft] = useState<ListingFilters>(() => (paramsKey ? filtersFromParams(searchParams) : { sort: 'newest' }));
  const [makes, setMakes] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const extraCount = extraFilterCount(draft);
  // Starts open when one of them is already applied, so an active filter is never hidden.
  const [extraOpen, setExtraOpen] = useState(extraCount > 0);
  const [liveCount, setLiveCount] = useState<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const appliedCount = paramsKey ? filterChips(filtersFromParams(new URLSearchParams(paramsKey))).length : 0;
  const sheetOpen = mobileSheet && open;

  // Back/forward or a link changed the URL: show what is actually applied.
  useEffect(() => {
    const applied: ListingFilters = paramsKey ? filtersFromParams(new URLSearchParams(paramsKey)) : { sort: 'newest' };
    setDraft(applied);
    if (extraFilterCount(applied) > 0) setExtraOpen(true);
  }, [paramsKey]);

  useEffect(() => {
    fetchDistinctMakes().then(setMakes).catch(console.error);
  }, []);

  useEffect(() => {
    if (!draft.make) { setModels([]); return; }
    let alive = true;
    fetchDistinctModels(draft.make).then(m => { if (alive) setModels(m); }).catch(console.error);
    return () => { alive = false; };
  }, [draft.make]);

  // The sheet covers the page: lock its scroll, close on Escape, and move focus into it.
  useEffect(() => {
    if (!sheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('filter-sheet-open');
    sheetRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('filter-sheet-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen]);

  // A sheet left open while the window grows past 768px would lock the page scroll for nothing.
  useEffect(() => {
    if (!mobileSheet) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => { if (mq.matches) setOpen(false); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mobileSheet]);

  // «عرض النتائج (العدد)»: count what the draft would show, debounced while the user is choosing.
  useEffect(() => {
    if (!sheetOpen) return;
    let alive = true;
    setLiveCount(null);
    const t = window.setTimeout(() => {
      countListings(draft).then(n => { if (alive) setLiveCount(n); }).catch(() => { if (alive) setLiveCount(null); });
    }, 300);
    return () => { alive = false; window.clearTimeout(t); };
  }, [sheetOpen, draft]);

  const set = <K extends keyof ListingFilters>(key: K, value: ListingFilters[K] | '') =>
    setDraft(prev => {
      const next: ListingFilters = { ...prev, [key]: value === '' ? undefined : value };
      if (key === 'make') next.model = undefined;
      return next;
    });

  const num = (v: string) => (v === '' ? undefined : Math.max(0, Math.floor(Number(v))) || undefined);

  const apply = (f: ListingFilters = draft) => {
    const qs = paramsFromFilters({ ...f, page: 1 }).toString();
    navigate(qs ? `/browse?${qs}` : '/browse');
    setOpen(false);
  };

  const clear = () => apply({ sort: draft.sort });

  // Keep a make/governorate from the URL selectable even if no active listing has it right now.
  const makeOptions = draft.make && !makes.includes(draft.make) ? [draft.make, ...makes] : makes;
  const modelOptions = draft.model && !models.includes(draft.model) ? [draft.model, ...models] : models;
  const govOptions = draft.city && !governorates.includes(draft.city) ? [draft.city, ...governorates] : governorates;

  const card = 'bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md md:p-sm lg:p-md';
  const wrapperClass = !mobileSheet
    ? card
    : sheetOpen
      ? `${card} max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[1001] max-md:max-h-[85dvh] max-md:overflow-y-auto max-md:rounded-b-none max-md:rounded-t-2xl max-md:shadow-2xl max-md:pt-0 max-md:pb-0`
      : `${card} max-md:hidden`;

  return (
    <>
    {mobileSheet && (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        className="filter-fab md:hidden fixed start-4 end-[5.5rem] z-40 min-h-12 rounded-full bg-on-background dark:bg-surface-container-high text-white dark:text-on-surface border-2 border-[#FFB800] shadow-lg flex items-center justify-center gap-xs font-label-lg"
      >
        <Icon name="tune" />
        فلترة وترتيب{appliedCount > 0 ? ` (${formatNumber(appliedCount)})` : ''}
      </button>
    )}
    {sheetOpen && (
      <div className="md:hidden fixed inset-0 z-[1000] bg-black/50" aria-hidden="true" onClick={() => setOpen(false)} />
    )}
    <div
      ref={sheetRef}
      className={wrapperClass}
      {...(sheetOpen ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'فلترة وترتيب', tabIndex: -1 } : {})}
    >
      {mobileSheet && (
        <div className="md:hidden sticky top-0 z-10 -mx-md px-md py-xs mb-sm bg-surface-white dark:bg-surface border-b border-border-light flex items-center justify-between">
          <span className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface">فلترة وترتيب</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق"
            className="w-11 h-11 -me-xs flex items-center justify-center rounded-full text-text-muted dark:text-on-surface-variant hover:bg-surface-container"
          >
            <Icon name="close" />
          </button>
        </div>
      )}
      {!mobileSheet && <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="md:hidden w-full min-h-11 flex items-center justify-between font-headline-sm text-headline-sm text-text-primary dark:text-on-surface"
      >
        <span className="flex items-center gap-xs">
          <Icon name="tune" />
          الفلاتر
        </span>
        <Icon name={open ? 'expand_less' : 'expand_more'} />
      </button>}
      <h2 className="hidden md:block font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-md">الفلاتر</h2>

      <form
        onSubmit={e => { e.preventDefault(); apply(); }}
        className={`${open ? 'flex' : 'hidden'} md:flex flex-col gap-md ${mobileSheet ? '' : 'mt-md'} md:mt-0`}
      >
        {mobileSheet && (
          <div className="md:hidden flex flex-col gap-xs">
            <label htmlFor="cf-sort" className={labelClass}>ترتيب حسب</label>
            <select id="cf-sort" value={draft.sort ?? 'newest'} onChange={e => set('sort', e.target.value as ListingSort)} className={selectClass}>
              {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-xs">
          <label htmlFor="cf-city" className={labelClass}>المحافظة</label>
          <select id="cf-city" value={draft.city ?? ''} onChange={e => set('city', e.target.value)} className={selectClass}>
            <option value="">كل المحافظات</option>
            {govOptions.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="cf-make" className={labelClass}>الماركة</label>
            <select id="cf-make" value={draft.make ?? ''} onChange={e => set('make', e.target.value)} className={selectClass}>
              <option value="">كل الماركات</option>
              {makeOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="cf-model" className={labelClass}>الموديل</label>
            <select
              id="cf-model"
              value={draft.model ?? ''}
              onChange={e => set('model', e.target.value)}
              disabled={!draft.make}
              className={`${selectClass} disabled:opacity-50`}
            >
              <option value="">{draft.make ? 'كل الموديلات' : 'اختر الماركة أولاً'}</option>
              {modelOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <span className={labelClass}>السعر (ل.س)</span>
          <div className="grid grid-cols-2 gap-xs">
            <input
              aria-label="السعر من"
              type="number"
              inputMode="numeric"
              min={0}
              dir="ltr"
              placeholder="من"
              value={draft.priceFrom ?? ''}
              onChange={e => set('priceFrom', num(e.target.value))}
              className={selectClass}
            />
            <input
              aria-label="السعر إلى"
              type="number"
              inputMode="numeric"
              min={0}
              dir="ltr"
              placeholder="إلى"
              value={draft.priceTo ?? ''}
              onChange={e => set('priceTo', num(e.target.value))}
              className={selectClass}
            />
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <span className={labelClass}>سنة الصنع</span>
          <div className="grid grid-cols-2 gap-xs">
            <select aria-label="سنة الصنع من" value={draft.yearFrom ?? ''} onChange={e => set('yearFrom', num(e.target.value))} className={selectClass}>
              <option value="">من</option>
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <select aria-label="سنة الصنع إلى" value={draft.yearTo ?? ''} onChange={e => set('yearTo', num(e.target.value))} className={selectClass}>
              <option value="">إلى</option>
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        <div className="border-t border-border-light pt-xs">
          <button
            type="button"
            onClick={() => setExtraOpen(o => !o)}
            aria-expanded={extraOpen}
            aria-controls="cf-extra"
            className="w-full min-h-11 flex items-center justify-between font-label-lg text-label-lg font-bold text-on-surface"
          >
            <span>فلاتر إضافية{extraCount > 0 ? ` (${formatNumber(extraCount)})` : ''}</span>
            <Icon name={extraOpen ? 'expand_less' : 'expand_more'} className="text-[20px]" />
          </button>
        </div>
        <div id="cf-extra" className={extraOpen ? 'flex flex-col gap-md' : 'hidden'}>
          <div className="flex flex-col gap-xs">
            <span className={labelClass}>حالة السيارة</span>
            <div className="flex flex-wrap gap-xs">
              {([['', 'الكل'], ...Object.entries(CONDITION_LABELS)] as [string, string][]).map(([code, label]) => (
                <button
                  key={code || 'all'}
                  type="button"
                  onClick={() => set('condition', code as ListingFilters['condition'] | '')}
                  className={`flex-auto min-h-11 px-xs py-2 border rounded-lg text-body-sm font-medium transition-colors ${
                    (draft.condition ?? '') === code
                      ? 'border-primary bg-primary-container dark:bg-primary-container/20 text-on-primary-container dark:text-primary'
                      : 'border-border-light text-text-muted dark:text-on-surface-variant hover:border-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cf-body" className={labelClass}>الفئة</label>
            <select id="cf-body" value={draft.bodyType ?? ''} onChange={e => set('bodyType', e.target.value as ListingFilters['bodyType'] | '')} className={selectClass}>
              <option value="">جميع الفئات</option>
              {Object.entries(BODY_TYPE_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cf-km" className={labelClass}>المسافة المقطوعة</label>
            <select id="cf-km" value={draft.kmMax ?? ''} onChange={e => set('kmMax', num(e.target.value))} className={selectClass}>
              <option value="">أي مسافة</option>
              {KM_MAX_OPTIONS.map(km => <option key={km} value={km}>حتى {formatNumber(km)} كم</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-xs">
            <div className="flex flex-col gap-xs">
              <label htmlFor="cf-fuel" className={labelClass}>نوع الوقود</label>
              <select id="cf-fuel" value={draft.fuel ?? ''} onChange={e => set('fuel', e.target.value)} className={selectClass}>
                <option value="">الكل</option>
                {FUEL_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-xs">
              <label htmlFor="cf-trans" className={labelClass}>ناقل الحركة</label>
              <select id="cf-trans" value={draft.transmission ?? ''} onChange={e => set('transmission', e.target.value)} className={selectClass}>
                <option value="">الكل</option>
                {TRANSMISSION_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cf-customs" className={labelClass}>وضع الجمارك</label>
            <select id="cf-customs" value={draft.customsStatus ?? ''} onChange={e => set('customsStatus', e.target.value as ListingFilters['customsStatus'] | '')} className={selectClass}>
              <option value="">الكل</option>
              {Object.entries(CUSTOMS_STATUS_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </div>

          {tagStats && tagStats.length > 0 && (
            <div className="flex flex-col gap-xs">
              <span className={labelClass}>الوسوم الشهيرة</span>
              <div className="flex flex-wrap gap-xs">
                <button type="button" onClick={() => set('tag', '')} className={chipClass(!draft.tag)}>الكل</button>
                {tagStats.slice(0, 12).map(({ tag, count }) => (
                  <button key={tag} type="button" onClick={() => set('tag', tag)} className={chipClass(draft.tag === tag)}>
                    {tag} <span className="opacity-60">({count})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {mobileSheet && (
          <div className="md:hidden sticky bottom-0 -mx-md px-md py-sm bg-surface-white dark:bg-surface border-t border-border-light flex gap-xs" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
            <button type="submit" className="flex-1 min-h-12 bg-primary-container text-on-primary-container rounded-lg font-label-lg hover:brightness-110 transition-all" aria-live="polite">
              عرض النتائج{liveCount !== null ? ` (${formatNumber(liveCount)})` : ''}
            </button>
            <button type="button" onClick={clear} className="min-h-12 px-md border border-border-light rounded-lg font-label-lg text-text-muted dark:text-on-surface-variant hover:border-primary transition-colors">
              مسح الكل
            </button>
          </div>
        )}
        <div className={`${mobileSheet ? 'hidden md:flex' : 'flex'} gap-xs mt-xs`}>
          <button type="submit" className="flex-1 min-h-11 bg-primary-container text-on-primary-container py-sm rounded-lg font-label-lg hover:brightness-110 transition-all">
            تطبيق الفلاتر
          </button>
          <button type="button" onClick={clear} className="min-h-11 px-md py-sm border border-border-light rounded-lg font-label-lg text-text-muted dark:text-on-surface-variant hover:border-primary transition-colors">
            مسح
          </button>
        </div>
      </form>
    </div>
    </>
  );
}
