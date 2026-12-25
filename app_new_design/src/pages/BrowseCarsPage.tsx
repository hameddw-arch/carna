import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CompareBar from '../components/CompareBar';
import CarCard from '../components/CarCard';
import { SponsoredCarCard } from '../components/AdSlot';
import { fetchNativeAds } from '../lib/queries/promotions';
import CarFilters from '../components/CarFilters';
import CarSearchBox from '../components/CarSearchBox';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import { fetchListings, fetchGovernorates, fetchTagStats, LISTINGS_PAGE_SIZE } from '../lib/queries/index';
import SaveSearchButton from '../components/SaveSearchButton';
import { activeFilterEntries, filterChips, filtersFromParams, paramsFromFilters, SORT_OPTIONS, type FilterChip } from '../lib/listingSearch';
import { countListings, type ListingSort } from '../lib/queries/listings';
import { formatNumber, COUNT, formatCount } from '../lib/format';
import { usePageView, trackFilter, trackSearch } from '../hooks/useAnalytics';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import { localBusinessSchema } from '../lib/schemas';
import Icon from '../components/Icon';
import { SkeletonGrid } from '../components/ui/Skeletons';
import LoadError from '../components/ui/LoadError';

export default function BrowseCarsPage() {
  usePageView('/browse');

  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(paramsKey)), [paramsKey]);

  const [cars, setCars] = useState<CarCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  // «مشاهدة المزيد»: pages appended after the one in the URL.
  const [lastPage, setLastPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [tagStats, setTagStats] = useState<Array<{ tag: string; count: number }>>([]);
  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);
  // P2-02: up to two sponsored listings, shown at grid positions 3 and 10.
  const [nativeAds, setNativeAds] = useState<{ promotionId: string; car: CarCardData }[]>([]);
  // Nothing found: the one filter whose removal brings back the most cars.
  const [widen, setWiden] = useState<{ chip: FilterChip; count: number } | null>(null);
  const lastTracked = useRef('');

  useEffect(() => {
    // Filter options only: on failure the filters show without counts/governorates, the list still loads.
    fetchTagStats().then(setTagStats).catch(() => setTagStats([]));
    fetchGovernorates().then(data => {
      setDbGovernorates(data.filter(g => g.is_active).map(g => g.name));
    }).catch(() => setDbGovernorates([]));
  }, []);

  // Sponsored listings follow the chosen governorate and make. A failure just shows no ads.
  useEffect(() => {
    let alive = true;
    fetchNativeAds(filters.city, filters.make)
      .then(ads => { if (alive) setNativeAds(ads.map(a => ({ promotionId: a.promotionId, car: toCarCard(a.row) }))); })
      .catch(() => { if (alive) setNativeAds([]); });
    return () => { alive = false; };
  }, [filters.city, filters.make]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    setMoreError(false);
    setLastPage(filters.page ?? 1);
    fetchListings(filters, { pinnedFirst: true })
      .then(({ rows, total }) => {
        if (!alive) return;
        // A page past the end (old link, or listings sold since): jump to the last real page.
        const lastPage = Math.max(1, Math.ceil(total / LISTINGS_PAGE_SIZE));
        if (!rows.length && total > 0 && (filters.page ?? 1) > lastPage) {
          setSearchParams(paramsFromFilters({ ...filters, page: lastPage }), { replace: true });
          return;
        }
        setCars(rows.map(toCarCard));
        setTotal(total);

        // One applied combination counts as one search, logged with its real result count
        // so the admin can see searches that find nothing. Page/sort changes are not new searches.
        const active = activeFilterEntries(filters);
        const key = active.map(([k, v]) => `${k}=${v}`).join(' · ');
        if (key && key !== lastTracked.current) {
          lastTracked.current = key;
          active.forEach(([k, v]) => trackFilter(k, v).catch(console.warn));
          trackSearch(key, total).catch(console.warn);
        }
      })
      .catch(err => {
        console.error(err);
        if (alive) { setCars([]); setTotal(0); setError(true); }
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [filters, setSearchParams, retry]);

  const page = filters.page ?? 1;
  const pageCount = Math.max(1, Math.ceil(total / LISTINGS_PAGE_SIZE));
  const hasMore = lastPage < pageCount;
  // Cars before the URL's page are not on screen when the visitor arrived on ?page=N.
  const shownUntil = Math.min(total, (page - 1) * LISTINGS_PAGE_SIZE + cars.length);

  const loadMore = () => {
    const next = lastPage + 1;
    setLoadingMore(true);
    setMoreError(false);
    fetchListings({ ...filters, page: next }, { pinnedFirst: true })
      .then(({ rows, total }) => {
        const seen = new Set(cars.map(c => c.id));
        // A listing published meanwhile shifts the pages by one; skip what is already shown.
        setCars(prev => [...prev, ...rows.map(toCarCard).filter(c => !seen.has(c.id))]);
        setTotal(total);
        setLastPage(next);
      })
      .catch(() => setMoreError(true))
      .finally(() => setLoadingMore(false));
  };

  const go = (changes: Partial<typeof filters>) => {
    setSearchParams(paramsFromFilters({ ...filters, ...changes }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const chips = filterChips(filters);
  const hasFilters = chips.length > 0;
  const clearAll = () => setSearchParams(paramsFromFilters({ sort: filters.sort }));
  const nothingFound = !loading && !error && cars.length === 0;

  useEffect(() => {
    setWiden(null);
    const tries = filterChips(filters);
    // With a single filter, «مسح الفلاتر» already does this.
    if (!nothingFound || tries.length < 2) return;
    let alive = true;
    Promise.all(tries.map(chip => countListings({ ...filters, ...chip.remove }).then(count => ({ chip, count }))))
      .then(found => {
        const best = found.reduce((a, b) => (b.count > a.count ? b : a));
        if (alive && best.count > 0) setWiden(best);
      })
      .catch(console.warn);
    return () => { alive = false; };
  }, [nothingFound, filters]);

  return (
    <>
      <SEO
        title="تصفح وابحث عن السيارات - كارنا"
        description="تصفح السيارات المستعملة والجديدة في سوريا. ابحث حسب الماركة، الموديل، السعر، الحالة والمحافظة، وشاهد صور وتفاصيل كل سيارة."
        image="/carna-logo.svg"
        url="/browse"
        type="website"
        jsonLd={localBusinessSchema()}
      />
      <div className="px-margin-mobile md:px-margin-desktop pt-xs bg-surface-white dark:bg-surface">
        <div className="max-w-container-max mx-auto">
          <Breadcrumb className="mb-0" items={[
            { label: 'الرئيسية', href: '/' },
            { label: 'تصفح السيارات' }
          ]} />
        </div>
      </div>
      <section className="min-h-[80vh] pt-sm pb-lg md:pb-xl max-md:pb-24 px-margin-mobile md:px-margin-desktop bg-surface-container-low dark:bg-surface">
        <div className="max-w-container-max mx-auto">
          {/* From 1280px the header has this same box. */}
          <CarSearchBox className="w-full max-w-2xl mb-md xl:hidden" />
          <h1 className="text-[28px] leading-9 md:text-[32px] md:leading-10 font-bold text-text-primary mb-sm">
            {hasFilters ? 'نتائج البحث' : 'جميع السيارات المعروضة'}
          </h1>
          <div className="flex flex-col md:flex-row gap-lg">
            <aside className="md:w-60 lg:w-72 md:shrink-0 max-md:contents">
              <CarFilters governorates={dbGovernorates} tagStats={tagStats} mobileSheet />
            </aside>
            <main className="flex-1 min-w-0">
              <div className="flex flex-wrap gap-sm justify-between items-center mb-sm min-h-11">
                <p className="text-[16px] leading-6 font-bold text-on-surface tabular-nums" aria-live="polite">
                  {loading ? 'جاري التحميل...' : error ? '' : total === 0 ? 'لا توجد نتائج' : formatCount(total, COUNT.car)}
                </p>
                <label className="hidden md:flex items-center gap-xs text-[14px] text-on-surface-variant">
                  <span>ترتيب حسب</span>
                  <select
                    value={filters.sort ?? 'newest'}
                    onChange={e => go({ sort: e.target.value as ListingSort, page: 1 })}
                    className="min-h-11 rounded-lg border-border-light bg-surface-white text-[14px] font-bold text-on-surface focus:ring-accent-yellow focus:border-accent-yellow"
                  >
                    {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              </div>
              {hasFilters && (
                <div className="flex flex-col gap-sm mb-md">
                  <ul aria-label="الفلاتر المطبقة" className="flex flex-wrap items-center gap-xs">
                    {chips.map(chip => (
                      <li key={chip.key} className="max-w-full">
                        <button
                          type="button"
                          onClick={() => go({ ...chip.remove, page: 1 })}
                          aria-label={`إزالة الفلتر: ${chip.label}`}
                          className="max-w-full min-h-11 ps-3 pe-2 inline-flex items-center gap-1 rounded-lg border border-border-light bg-surface-white text-[14px] text-on-surface hover:border-primary transition-colors"
                        >
                          <span className="truncate">{chip.label}</span>
                          <Icon name="close" className="text-[16px] text-on-surface-variant" />
                        </button>
                      </li>
                    ))}
                    <li>
                      <button type="button" onClick={clearAll} className="min-h-11 px-xs text-[14px] font-bold text-primary underline underline-offset-4">
                        مسح الكل
                      </button>
                    </li>
                  </ul>
                  <div className="md:self-start"><SaveSearchButton filters={filters} /></div>
                </div>
              )}
              {loading ? (
                <SkeletonGrid carRow className="grid grid-cols-1 gap-sm" />
              ) : error ? (
                <LoadError onRetry={() => setRetry(r => r + 1)} />
              ) : cars.length === 0 ? (
                <div className="bg-surface-white border border-border-light rounded-xl p-md md:p-lg">
                  <h2 className="text-[22px] leading-8 font-bold text-text-primary mb-xs">لا توجد سيارات مطابقة</h2>
                  <p className="text-body-md text-on-surface-variant max-w-[52ch]">
                    {hasFilters
                      ? 'لا يوجد إعلان يجمع كل الفلاتر التي اخترتها حالياً.'
                      : 'لا توجد سيارات معروضة حالياً. عد لاحقاً أو انشر إعلانك.'}
                  </p>
                  {hasFilters && (
                    <div className="mt-md flex flex-wrap gap-sm">
                      {widen && (
                        <button type="button" onClick={() => go({ ...widen.chip.remove, page: 1 })} className="min-h-11 px-md py-xs rounded-lg bg-primary-container text-on-primary-container font-bold text-[15px]">
                          ابحث بدون «{widen.chip.label.replace(/[«»]/g, '')}» ({formatCount(widen.count, COUNT.car)})
                        </button>
                      )}
                      <button type="button" onClick={clearAll} className={`min-h-11 px-md py-xs rounded-lg font-bold text-[15px] ${widen ? 'border border-border-light text-on-surface hover:border-primary' : 'bg-primary-container text-on-primary-container'}`}>
                        مسح الفلاتر
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <h2 className="sr-only">قائمة السيارات</h2>
                  <div className="grid grid-cols-1 gap-sm">
                    {cars.map((car, i) => {
                      // A sponsored card goes before real result #3 and #10 (if the list is that long).
                      const ad = i === 2 ? nativeAds[0] : i === 9 ? nativeAds[1] : undefined;
                      return (
                        <Fragment key={car.id}>
                          {ad && <SponsoredCarCard layout="row" promotionId={ad.promotionId} car={ad.car} governorate={filters.city} />}
                          <CarCard car={car} layout="row" priority={i < 2} />
                        </Fragment>
                      );
                    })}
                  </div>
                  <div className="mt-xl flex flex-col items-center gap-sm">
                    <p className="font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant">
                      عرض {formatNumber(shownUntil)} من أصل {formatNumber(total)}
                    </p>
                    {moreError ? (
                      <LoadError onRetry={loadMore} className="w-full" />
                    ) : hasMore && (
                      <button
                        type="button"
                        onClick={loadMore}
                        disabled={loadingMore}
                        className="min-h-11 px-xl border border-primary text-primary rounded-lg font-label-lg hover:bg-primary-container/10 transition-colors disabled:opacity-60"
                      >
                        {loadingMore ? 'جاري التحميل...' : 'مشاهدة المزيد'}
                      </button>
                    )}
                    {page > 1 && (
                      <button type="button" onClick={() => go({ page: 1 })} className="min-h-11 px-md font-label-lg text-primary hover:underline">
                        العودة إلى أول النتائج
                      </button>
                    )}
                  </div>
                </>
              )}
            </main>
          </div>
        </div>
      </section>
      <CompareBar />
    </>
  );
}
