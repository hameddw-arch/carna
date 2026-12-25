import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CarCard from '../components/CarCard';
import { SponsoredCarCard } from '../components/AdSlot';
import { fetchNativeAds } from '../lib/queries/promotions';
import CarFilters from '../components/CarFilters';
import CarSearchBox from '../components/CarSearchBox';
import BodyTypeGrid from '../components/BodyTypeGrid';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import { fetchListings, fetchGovernorates, fetchTagStats, LISTINGS_PAGE_SIZE } from '../lib/queries/index';
import SaveSearchButton from '../components/SaveSearchButton';
import { activeFilterEntries, filtersFromParams, paramsFromFilters, SORT_OPTIONS } from '../lib/listingSearch';
import type { ListingSort } from '../lib/queries/listings';
import { formatNumber } from '../lib/format';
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

  const hasFilters = activeFilterEntries(filters).length > 0;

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
      <section className="pt-sm pb-lg md:pb-xl px-margin-mobile md:px-margin-desktop bg-surface-white dark:bg-surface border-b border-border-light">
        <div className="max-w-container-max mx-auto flex flex-col gap-lg">
          <CarSearchBox className="w-full max-w-2xl" />
          <div>
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-md text-start">تصفح حسب نوع الهيكل</h2>
            <BodyTypeGrid active={filters.bodyType} />
          </div>
        </div>
      </section>

      <section className="py-lg md:py-xl max-md:pb-24 px-margin-mobile md:px-margin-desktop bg-surface-container-low dark:bg-surface">
        <div className="max-w-container-max mx-auto">
          <div className="flex flex-wrap gap-sm justify-between items-center mb-lg">
            <div>
              <h1 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">
                {hasFilters ? 'نتائج البحث' : 'جميع السيارات المعروضة'}
              </h1>
              {!loading && !error && (
                <p className="mt-1 font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant" aria-live="polite">
                  {total === 0 ? 'لا توجد نتائج' : `${formatNumber(total)} سيارة`}
                </p>
              )}
            </div>
            {hasFilters && <SaveSearchButton filters={filters} />}
            <label className="hidden md:flex items-center gap-xs font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant">
              <span>ترتيب حسب:</span>
              <select
                value={filters.sort ?? 'newest'}
                onChange={e => go({ sort: e.target.value as ListingSort, page: 1 })}
                className="min-h-11 bg-transparent border-none focus:ring-0 font-bold text-primary"
              >
                {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-col md:flex-row gap-lg">
            <aside className="w-full md:w-1/4 flex flex-col gap-sm max-md:contents">
              <CarFilters governorates={dbGovernorates} tagStats={tagStats} mobileSheet />
            </aside>
            <main className="w-full md:w-3/4">
              {loading ? (
                <SkeletonGrid className="grid grid-cols-2 lg:grid-cols-3 gap-sm md:gap-md" />
              ) : error ? (
                <LoadError onRetry={() => setRetry(r => r + 1)} />
              ) : cars.length === 0 ? (
                <div className="flex flex-col items-center justify-center bg-surface-white dark:bg-surface border border-border-light rounded-lg py-xl px-md">
                  <Icon name="search_off" className="text-[64px] text-text-muted dark:text-on-surface-variant opacity-50 mb-sm" />
                  <h3 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-xs">لا توجد سيارات مطابقة</h3>
                  <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant text-center max-w-[384px] mb-md">
                    حاول تغيير خيارات الفلترة أو التوسّع في نطاق البحث لرؤية المزيد من النتائج.
                  </p>
                  {hasFilters && (
                    <button onClick={() => setSearchParams(new URLSearchParams())} className="bg-primary-container text-on-primary-container px-lg py-xs rounded-lg font-label-lg">
                      مسح جميع الفلاتر
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <h2 className="sr-only">قائمة السيارات</h2>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-sm md:gap-md">
                    {cars.map((car, i) => {
                      // A sponsored card goes before real result #3 and #10 (if the list is that long).
                      const ad = i === 2 ? nativeAds[0] : i === 9 ? nativeAds[1] : undefined;
                      return (
                        <Fragment key={car.id}>
                          {ad && <SponsoredCarCard promotionId={ad.promotionId} car={ad.car} governorate={filters.city} />}
                          <CarCard car={car} priority={i < 3} />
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
                        className="min-h-11 px-xl border border-primary text-primary rounded-lg font-label-lg hover:bg-primary-container/10 dark:hover:bg-primary-container/10 transition-all disabled:opacity-60"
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
    </>
  );
}
