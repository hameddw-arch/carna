import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { SkeletonGrid } from '../components/ui/Skeletons';
import RentalCarCard from '../components/rentals/RentalCarCard';
import AdSlot from '../components/AdSlot';
import { FeaturedOffices, SponsoredRentalCarCard } from '../components/RentalAdSlots';
import { fetchGovernorates } from '../lib/queries/index';
import { fetchRentalCars, fetchRentalNativeAds, ALL_SERVICES, SERVICE_LABELS, type RentalCar, type RentalSearch, type RentalService } from '../lib/queries/rentals';
import { BODY_TYPE_LABELS } from '../lib/listingFields';
import { TRANSMISSION_OPTIONS } from '../lib/listingSearch';
import { COUNT, formatCount, formatSyp } from '../lib/format';
import { BTN_OUTLINE, CARD, FIELD, FIELD_LABEL, H1, LEAD, PAGE, TEXT_LINK } from '../components/ui/styles';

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
    <div className={PAGE}>
      <SEO
        title="تأجير السيارات في سوريا - كارنا"
        description="استأجر سيارتك من مكاتب تأجير في كل المحافظات السورية. أسعار يومية وأسبوعية وشهرية بالليرة السورية، مع سائق أو بدون سائق."
        url="/rent"
        type="website"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات' }]} className="mb-sm" />

      <section className="mb-sm">
        <h1 className={`${H1} mb-xs`}>استأجر سيارتك في سوريا</h1>
        <p className={`${LEAD} mb-md`}>
          قارن الأسعار اليومية بين مكاتب التأجير في محافظتك وتواصل مع المكتب مباشرة.
        </p>

        <form role="search" aria-label="البحث عن سيارة للإيجار" onSubmit={e => e.preventDefault()}
          className={`${CARD} p-sm md:p-md grid grid-cols-2 md:grid-cols-5 gap-sm`}>
          <label className="col-span-2 md:col-span-1">
            <span className={FIELD_LABEL}>المحافظة</span>
            <select className={FIELD} value={search.governorate ?? ''} onChange={e => set('gov', e.target.value)}>
              <option value="">كل المحافظات</option>
              {governorates.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label>
            <span className={FIELD_LABEL}>تاريخ الاستلام</span>
            <input type="date" className={`${FIELD} px-2`} min={today} value={from} onChange={e => set('from', e.target.value)} />
          </label>
          <label>
            <span className={FIELD_LABEL}>تاريخ الإرجاع</span>
            <input type="date" className={`${FIELD} px-2`} min={from || today} value={to} onChange={e => set('to', e.target.value)} />
          </label>
          <fieldset className="col-span-2 md:col-span-1">
            <legend className={FIELD_LABEL}>السائق</legend>
            <div className="grid grid-cols-3 gap-1">
              {([['', 'الكل'], ['with', 'مع سائق'], ['without', 'بدون']] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={(search.driver ?? '') === v} onClick={() => set('driver', v)}
                  className={`min-h-12 rounded-lg border text-[14px] leading-5 ${(search.driver ?? '') === v ? 'bg-primary-container text-on-primary-container border-primary-container font-bold' : 'border-border-light bg-surface-white text-on-surface hover:border-outline'}`}>
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" onClick={() => setShowFilters(s => !s)} aria-expanded={showFilters}
            className="col-span-2 md:col-span-1 self-end min-h-12 rounded-lg border border-border-light bg-surface-white text-on-surface hover:border-outline flex items-center justify-center gap-xs text-label-lg">
            <Icon name="tune" /> فلاتر{filterCount > 0 ? ` (${filterCount})` : ''}
          </button>

          {showFilters && (
            <div className="col-span-2 md:col-span-5 grid grid-cols-2 md:grid-cols-5 gap-sm pt-sm border-t border-border-light">
              <label>
                <span className={FIELD_LABEL}>نوع الهيكل</span>
                <select className={FIELD} value={search.body ?? ''} onChange={e => set('body', e.target.value)}>
                  <option value="">الكل</option>
                  {Object.entries(BODY_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>
                <span className={FIELD_LABEL}>ناقل الحركة</span>
                <select className={FIELD} value={search.transmission ?? ''} onChange={e => set('trans', e.target.value)}>
                  <option value="">الكل</option>
                  {TRANSMISSION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label>
                <span className={FIELD_LABEL}>عدد المقاعد</span>
                <select className={FIELD} value={search.seats ?? ''} onChange={e => set('seats', e.target.value)}>
                  <option value="">الكل</option>
                  {SEAT_OPTIONS.map(s => <option key={s} value={s}>{s} أو أكثر</option>)}
                </select>
              </label>
              <label>
                <span className={FIELD_LABEL}>أعلى سعر يومي</span>
                <select className={FIELD} value={search.maxPrice ?? ''} onChange={e => set('max', e.target.value)}>
                  <option value="">بلا حد</option>
                  {PRICE_OPTIONS.map(p => <option key={p} value={p}>{formatSyp(p)}</option>)}
                </select>
              </label>
              <label className="col-span-2 md:col-span-1">
                <span className={FIELD_LABEL}>خدمة المكتب</span>
                <select className={FIELD} value={search.service ?? ''} onChange={e => set('service', e.target.value)}>
                  <option value="">الكل</option>
                  {ALL_SERVICES.map(s => <option key={s} value={s}>{SERVICE_LABELS[s]}</option>)}
                </select>
              </label>
            </div>
          )}
        </form>
      </section>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-lg mb-lg">
        <Link to="/rent/expats" className={TEXT_LINK}>
          قادم من الخارج؟ استلم سيارتك من المطار
        </Link>
        <Link to="/rent/register" className={TEXT_LINK}>
          سجّل مكتب التأجير الخاص بك
        </Link>
      </div>

      <FeaturedOffices placement="rent_featured" governorate={search.governorate} className="mb-lg" />

      <section aria-live="polite">
        {error ? (
          <LoadError onRetry={() => setAttempt(a => a + 1)} />
        ) : cars === null ? (
          <SkeletonGrid count={6} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md" />
        ) : cars.length === 0 ? (
          <div className={`${CARD} p-md md:p-lg`}>
            {filterCount > 0 || search.governorate || search.driver ? (
              <>
                <p className="text-[22px] leading-8 font-bold text-text-primary mb-xs">لا توجد سيارات مطابقة حالياً</p>
                <p className="text-body-md text-on-surface-variant">جرّب محافظة أخرى أو خفّف الفلاتر.</p>
              </>
            ) : (
              <>
                <p className="text-[22px] leading-8 font-bold text-text-primary mb-xs">لا توجد سيارات للإيجار بعد</p>
                <p className="text-body-md text-on-surface-variant max-w-[52ch] mb-md">هل لديك مكتب تأجير؟ سجّله واعرض سياراتك هنا.</p>
                <Link to="/rent/register" className={BTN_OUTLINE}>سجّل مكتبك</Link>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="text-[16px] leading-6 font-bold text-on-surface tabular-nums mb-sm">{cars.length === 2 ? 'سيارتان متاحتان' : `${formatCount(cars.length, COUNT.car)} متاحة`}</p>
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
