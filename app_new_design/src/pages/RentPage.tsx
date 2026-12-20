import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { SkeletonGrid } from '../components/ui/Skeletons';
import RentalCarCard from '../components/rentals/RentalCarCard';
import AdSlot, { FeaturedOffices, SponsoredRentalCarCard } from '../components/AdSlot';
import { fetchRentalNativeAds } from '../lib/queries/promotions';
import { fetchGovernorates } from '../lib/queries/index';
import { fetchRentalCars, ALL_SERVICES, SERVICE_LABELS, type RentalCar, type RentalSearch, type RentalService } from '../lib/queries/rentals';
import { BODY_TYPE_LABELS } from '../lib/listingFields';
import { TRANSMISSION_OPTIONS } from '../lib/listingSearch';
import { formatSyp } from '../lib/format';

const selectCls = 'w-full bg-surface border border-border-light rounded-lg p-sm min-h-11 font-body-md text-body-md focus:border-accent-yellow outline-none';
const PRICE_OPTIONS = [100000, 200000, 350000, 500000, 1000000];
const SEAT_OPTIONS = [4, 5, 7, 9];

/** Every search field lives in the URL so a search can be shared and survives the back button. */
function readSearch(p: URLSearchParams): RentalSearch {
  const n = (k: string) => { const v = Number(p.get(k)); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const driver = p.get('driver');
  const service = p.get('service');
  return {
    governorate: p.get('gov') || undefined,
    driver: driver === 'with' || driver === 'without' ? driver : undefined,
    body: p.get('body') || undefined,
    transmission: p.get('trans') || undefined,
    seats: n('seats'),
    maxPrice: n('max'),
    service: service && (ALL_SERVICES as string[]).includes(service) ? service as RentalService : undefined,
  };
}

export default function RentPage() {
  const [params, setParams] = useSearchParams();
  const search = useMemo(() => readSearch(params), [params]);
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const [cars, setCars] = useState<RentalCar[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [governorates, setGovernorates] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [nativeAds, setNativeAds] = useState<{ promotionId: string; car: RentalCar }[]>([]);

  useEffect(() => {
    fetchGovernorates(true).then(g => setGovernorates(g.map((x: { name: string }) => x.name))).catch(() => setGovernorates([]));
  }, []);

  useEffect(() => {
    let alive = true;
    setCars(null);
    setError(false);
    fetchRentalCars(search)
      .then(c => { if (alive) setCars(c); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [search, attempt]);

  // P3-04: sponsored cars follow the chosen governorate. A failure just shows none.
  useEffect(() => {
    let alive = true;
    fetchRentalNativeAds(search.governorate)
      .then(a => { if (alive) setNativeAds(a); })
      .catch(() => { if (alive) setNativeAds([]); });
    return () => { alive = false; };
  }, [search.governorate]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key === 'from' && value && to && to < value) next.set('to', value);
    setParams(next, { replace: true });
  };
  const dateQuery = from || to ? `?${new URLSearchParams({ ...(from && { from }), ...(to && { to }), ...(search.driver && { driver: search.driver }) })}` : '';
  const today = new Date().toISOString().slice(0, 10);
  const filterCount = [search.body, search.transmission, search.seats, search.maxPrice, search.service].filter(Boolean).length;

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO
        title="تأجير السيارات في سوريا - كارنا"
        description="استأجر سيارتك من مكاتب تأجير في كل المحافظات السورية. أسعار يومية وأسبوعية وشهرية بالليرة السورية، مع سائق أو بدون سائق."
        url="/rent"
        type="website"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات' }]} />

      <section className="mb-lg">
        <h1 className="font-headline-lg text-headline-lg mb-xs">استأجر سيارتك من مكاتب موثوقة في سوريا</h1>
        <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant mb-md">
          قارن الأسعار اليومية بين مكاتب التأجير في محافظتك وتواصل مع المكتب مباشرة.
        </p>

        <form role="search" aria-label="البحث عن سيارة للإيجار" onSubmit={e => e.preventDefault()}
          className="bg-surface-white border border-border-light rounded-xl p-md grid grid-cols-2 md:grid-cols-5 gap-sm">
          <label className="col-span-2 md:col-span-1">
            <span className="block font-label-md text-label-md mb-1">المحافظة</span>
            <select className={selectCls} value={search.governorate ?? ''} onChange={e => set('gov', e.target.value)}>
              <option value="">كل المحافظات</option>
              {governorates.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label>
            <span className="block font-label-md text-label-md mb-1">تاريخ الاستلام</span>
            <input type="date" className={selectCls} min={today} value={from} onChange={e => set('from', e.target.value)} />
          </label>
          <label>
            <span className="block font-label-md text-label-md mb-1">تاريخ الإرجاع</span>
            <input type="date" className={selectCls} min={from || today} value={to} onChange={e => set('to', e.target.value)} />
          </label>
          <fieldset className="col-span-2 md:col-span-1">
            <legend className="block font-label-md text-label-md mb-1">السائق</legend>
            <div className="grid grid-cols-3 gap-1">
              {([['', 'الكل'], ['with', 'مع سائق'], ['without', 'بدون']] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={(search.driver ?? '') === v} onClick={() => set('driver', v)}
                  className={`min-h-11 rounded-lg border text-body-sm font-body-sm ${(search.driver ?? '') === v ? 'bg-accent-yellow text-black border-accent-yellow font-bold' : 'border-border-light bg-surface'}`}>
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" onClick={() => setShowFilters(s => !s)} aria-expanded={showFilters}
            className="col-span-2 md:col-span-1 self-end min-h-11 rounded-lg border border-border-light bg-surface flex items-center justify-center gap-xs font-label-lg text-label-lg">
            <Icon name="tune" /> فلاتر{filterCount > 0 ? ` (${filterCount})` : ''}
          </button>

          {showFilters && (
            <div className="col-span-2 md:col-span-5 grid grid-cols-2 md:grid-cols-5 gap-sm pt-sm border-t border-border-light">
              <label>
                <span className="block font-label-md text-label-md mb-1">نوع الهيكل</span>
                <select className={selectCls} value={search.body ?? ''} onChange={e => set('body', e.target.value)}>
                  <option value="">الكل</option>
                  {Object.entries(BODY_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>
                <span className="block font-label-md text-label-md mb-1">ناقل الحركة</span>
                <select className={selectCls} value={search.transmission ?? ''} onChange={e => set('trans', e.target.value)}>
                  <option value="">الكل</option>
                  {TRANSMISSION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label>
                <span className="block font-label-md text-label-md mb-1">عدد المقاعد</span>
                <select className={selectCls} value={search.seats ?? ''} onChange={e => set('seats', e.target.value)}>
                  <option value="">الكل</option>
                  {SEAT_OPTIONS.map(s => <option key={s} value={s}>{s} أو أكثر</option>)}
                </select>
              </label>
              <label>
                <span className="block font-label-md text-label-md mb-1">أعلى سعر يومي</span>
                <select className={selectCls} value={search.maxPrice ?? ''} onChange={e => set('max', e.target.value)}>
                  <option value="">بلا حد</option>
                  {PRICE_OPTIONS.map(p => <option key={p} value={p}>{formatSyp(p)}</option>)}
                </select>
              </label>
              <label className="col-span-2 md:col-span-1">
                <span className="block font-label-md text-label-md mb-1">خدمة المكتب</span>
                <select className={selectCls} value={search.service ?? ''} onChange={e => set('service', e.target.value)}>
                  <option value="">الكل</option>
                  {ALL_SERVICES.map(s => <option key={s} value={s}>{SERVICE_LABELS[s]}</option>)}
                </select>
              </label>
            </div>
          )}
        </form>
      </section>

      <div className="flex flex-wrap gap-sm mb-lg">
        <Link to="/rent/expats" className="flex items-center gap-xs min-h-11 px-md rounded-full border border-border-light bg-surface-white font-label-lg text-label-lg hover:border-accent-yellow">
          <Icon name="location_city" className="text-[18px]" /> قادم من الخارج؟ استلم سيارتك من المطار
        </Link>
        <Link to="/rent/register" className="flex items-center gap-xs min-h-11 px-md rounded-full border border-border-light bg-surface-white font-label-lg text-label-lg hover:border-accent-yellow">
          <Icon name="add_business" className="text-[18px]" /> سجّل مكتب التأجير الخاص بك
        </Link>
      </div>

      <FeaturedOffices placement="rent_featured" governorate={search.governorate} className="mb-lg" />

      <section aria-live="polite">
        {error ? (
          <LoadError onRetry={() => setAttempt(a => a + 1)} />
        ) : cars === null ? (
          <SkeletonGrid count={6} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md" />
        ) : cars.length === 0 ? (
          <div className="text-center py-xl bg-surface-white border border-border-light rounded-xl">
            <Icon name="search_off" className="text-4xl text-text-muted mb-sm" />
            <p className="font-body-lg text-body-lg mb-xs">لا توجد سيارات مطابقة حالياً</p>
            <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">جرّب محافظة أخرى أو خفّف الفلاتر.</p>
          </div>
        ) : (
          <>
            <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-sm">{cars.length} سيارة متاحة</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md">
              {cars.map((c, i) => {
                // A sponsored car goes before real result #3 and #10 (if the list is that long).
                const ad = i === 2 ? nativeAds[0] : i === 9 ? nativeAds[1] : undefined;
                return (
                  <Fragment key={c.id}>
                    {ad && <SponsoredRentalCarCard promotionId={ad.promotionId} car={ad.car} query={dateQuery} governorate={search.governorate} />}
                    <RentalCarCard car={c} query={dateQuery} />
                  </Fragment>
                );
              })}
            </div>
          </>
        )}
      </section>

      <AdSlot placement="rent_home_banner" governorate={search.governorate} className="mt-xl" />
    </div>
  );
}
