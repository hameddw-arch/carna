import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { ListingFilters } from '../lib/queries/listings';
import { fetchDistinctMakes, fetchDistinctModels } from '../lib/queries/listings';
import {
  FUEL_OPTIONS,
  KM_MAX_OPTIONS,
  TRANSMISSION_OPTIONS,
  filtersFromParams,
  paramsFromFilters,
  yearOptions,
} from '../lib/listingSearch';
import { BODY_TYPE_LABELS, CONDITION_LABELS, CUSTOMS_STATUS_LABELS } from '../lib/listingFields';
import { CURRENCY_LABELS, formatNumber, type Currency } from '../lib/format';

interface CarFiltersProps {
  governorates: string[];
  /** Popular tags with counts, shown as chips (browse page only). */
  tagStats?: { tag: string; count: number }[];
}

const selectClass =
  'border border-border-light dark:border-border-light bg-surface-white dark:bg-surface dark:text-on-surface rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow';
const labelClass = 'font-label-sm text-label-sm text-text-muted dark:text-on-surface-variant';
const chipClass = (active: boolean) =>
  `px-md py-xs border rounded-full font-label-sm transition-colors ${
    active
      ? 'border-primary dark:border-yellow-400 bg-primary-container dark:bg-yellow-500/20 text-primary dark:text-yellow-400'
      : 'border-border-light text-text-muted dark:text-on-surface-variant hover:border-primary dark:hover:border-yellow-400'
  }`;

const YEARS = yearOptions();

/**
 * P1-03: one filter panel for the home page and /browse. The URL is the source of truth:
 * "تطبيق" always lands on /browse with the chosen filters, so a search can be shared or bookmarked.
 */
export default function CarFilters({ governorates, tagStats }: CarFiltersProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const paramsKey = pathname === '/browse' ? searchParams.toString() : '';

  const [draft, setDraft] = useState<ListingFilters>(() => (paramsKey ? filtersFromParams(searchParams) : { sort: 'newest' }));
  const [makes, setMakes] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  // Back/forward or a link changed the URL: show what is actually applied.
  useEffect(() => {
    setDraft(paramsKey ? filtersFromParams(new URLSearchParams(paramsKey)) : { sort: 'newest' });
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

  return (
    <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="md:hidden w-full flex items-center justify-between font-headline-sm text-headline-sm text-text-primary dark:text-on-surface"
      >
        <span className="flex items-center gap-xs">
          <span className="material-symbols-outlined">tune</span>
          الفلاتر
        </span>
        <span className="material-symbols-outlined">{open ? 'expand_less' : 'expand_more'}</span>
      </button>
      <h3 className="hidden md:block font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-md">الفلاتر</h3>

      <form
        onSubmit={e => { e.preventDefault(); apply(); }}
        className={`${open ? 'flex' : 'hidden'} md:flex flex-col gap-md mt-md md:mt-0`}
      >
        <div className="flex flex-col gap-xs">
          <span className={labelClass}>حالة السيارة</span>
          <div className="flex gap-xs">
            {([['', 'الكل'], ...Object.entries(CONDITION_LABELS)] as [string, string][]).map(([code, label]) => (
              <button
                key={code || 'all'}
                type="button"
                onClick={() => set('condition', code as ListingFilters['condition'] | '')}
                className={`flex-1 py-2 border rounded-lg font-label-lg transition-colors ${
                  (draft.condition ?? '') === code
                    ? 'border-primary dark:border-yellow-400 bg-primary-container dark:bg-yellow-500/20 text-primary dark:text-yellow-400'
                    : 'border-border-light text-text-muted dark:text-on-surface-variant hover:border-primary dark:hover:border-yellow-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="cf-city" className={labelClass}>المحافظة</label>
          <select id="cf-city" value={draft.city ?? ''} onChange={e => set('city', e.target.value)} className={selectClass}>
            <option value="">كل المحافظات</option>
            {govOptions.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-xs">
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
          <label htmlFor="cf-body" className={labelClass}>الفئة</label>
          <select id="cf-body" value={draft.bodyType ?? ''} onChange={e => set('bodyType', e.target.value as ListingFilters['bodyType'] | '')} className={selectClass}>
            <option value="">جميع الفئات</option>
            {Object.entries(BODY_TYPE_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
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

        <div className="flex flex-col gap-xs">
          <span className={labelClass}>السعر</span>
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
          <select aria-label="عملة السعر" value={draft.currency ?? ''} onChange={e => set('currency', e.target.value as Currency | '')} className={selectClass}>
            <option value="">كل العملات</option>
            {(Object.entries(CURRENCY_LABELS) as [Currency, string][]).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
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

        <div className="flex gap-xs mt-xs">
          <button type="submit" className="flex-1 bg-primary dark:bg-yellow-500 text-on-primary dark:text-black py-sm rounded-lg font-label-lg hover:brightness-110 transition-all">
            تطبيق الفلاتر
          </button>
          <button type="button" onClick={clear} className="px-md py-sm border border-border-light rounded-lg font-label-lg text-text-muted dark:text-on-surface-variant hover:border-primary dark:hover:border-yellow-400 transition-colors">
            مسح
          </button>
        </div>
      </form>
    </div>
  );
}
