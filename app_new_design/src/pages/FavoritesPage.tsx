import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import { useFavorites } from '../hooks/useFavorites';
import { formatKm, formatPrice } from '../lib/format';
import { fetchListingsByIds } from '../lib/queries/index';
import { PLACEHOLDER } from '../lib/queries/utils';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import Icon from '../components/Icon';
import { BTN_PRIMARY, BTN_OUTLINE, CARD, H1, H2, LEAD } from '../components/ui/styles';

const MAX_COMPARE = 3; // the comparison page shows up to three cars
import SavedSearchesSection from '../components/SavedSearchesSection';

export default function FavoritesPage() {
  const { favorites, removeFavorite, status, refresh } = useFavorites();
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Map<string, CarCardData>>(new Map());
  const favIds = useMemo(() => favorites.map(f => f.id).sort().join(','), [favorites]);

  // The tab may have been open since before a car was saved on another device.
  useEffect(() => { refresh(); }, [refresh]);

  // Show the listing as it is now (price, currency, km) rather than the copy saved when it was favorited.
  useEffect(() => {
    if (!favIds) { setFresh(new Map()); return; }
    let alive = true;
    fetchListingsByIds(favIds.split(','))
      .then(rows => { if (alive) setFresh(new Map(rows.map(r => [r.id, toCarCard(r)]))); })
      .catch(console.error);
    return () => { alive = false; };
  }, [favIds]);

  const toggleCompare = (id: string) => {
    setCompareIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else if (newSet.size < MAX_COMPARE) newSet.add(id);
      return newSet;
    });
  };

  const clearCompare = () => setCompareIds(new Set());
  // A car removed from favourites must not stay in the comparison.
  const chosen = favorites.filter(f => compareIds.has(f.id)).map(f => f.id);
  const compareCount = chosen.length;

  return (
    <DashboardLayout>
      {/* Main Content Area */}
      <main className="flex-1 py-md md:py-lg px-margin-mobile md:px-md lg:px-xl w-full">
        <header className="mb-lg">
          <h1 className={H1}>المفضلة</h1>
          {favorites.length > 0 && (
            <p className={LEAD}>عدد السيارات المحفوظة: {favorites.length}. اختر سيارتين أو ثلاثاً للمقارنة بينها.</p>
          )}
        </header>

        {favorites.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-lg">
            {favorites.map((car) => (
              <article key={car.id} className="bg-surface-white border border-border-light rounded-xl overflow-hidden flex flex-col relative">
                <div className="relative aspect-video">
                  <Link to={`/car/${car.id}`} className="block w-full h-full"><img alt={car.title} className="w-full h-full object-cover" src={car.image || PLACEHOLDER} onError={e => { if (!e.currentTarget.src.endsWith(PLACEHOLDER)) e.currentTarget.src = PLACEHOLDER; }} /></Link>
                  <button 
                    onClick={() => removeFavorite(car.id)}
                    aria-label={`إزالة ${car.title} من المفضلة`}
                    className="absolute top-3 left-3 w-11 h-11 bg-surface-white border border-border-light rounded-full flex items-center justify-center text-error"
                  >
                    <Icon name="delete" />
                  </button>
                </div>
                <div className="p-md flex-1 flex flex-col">
                  <div className="flex justify-between items-start mb-2">
                    <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface leading-tight"><Link to={`/car/${car.id}`} className="hover:underline">{car.title}</Link></h2>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-md">
                    <span className="bg-surface-container px-2 py-1 rounded text-body-sm text-tertiary flex items-center gap-1">
                      <Icon name="calendar_today" className="text-[16px]" /> {car.year}
                    </span>
                    <span className="bg-surface-container px-2 py-1 rounded text-body-sm text-tertiary flex items-center gap-1">
                      <Icon name="speed" className="text-[16px]" /> {formatKm(fresh.get(car.id)?.km ?? car.km ?? car.mileage)}
                    </span>
                    <span className="bg-surface-container px-2 py-1 rounded text-body-sm text-tertiary flex items-center gap-1">
                      <Icon name="location_on" className="text-[16px]" /> {car.location}
                    </span>
                  </div>
                  <div className="mt-auto pt-md border-t border-border-light flex justify-between items-center">
                    <div>
                      <p className="text-label-sm text-tertiary">السعر</p>
                      <p className="font-headline-sm text-headline-sm font-bold text-on-surface">{fresh.get(car.id) ? formatPrice(fresh.get(car.id)!.price, fresh.get(car.id)!.currency) : (car.currency ? formatPrice(car.price, car.currency) : '—')}</p>
                    </div>
                    <label className="min-h-11 flex items-center gap-2 cursor-pointer group">
                      <span className="text-body-sm text-tertiary group-hover:text-primary transition-colors">مقارنة</span>
                      <input 
                        className="w-5 h-5 rounded border-border-light text-primary focus:ring-primary" 
                        type="checkbox"
                        checked={compareIds.has(car.id)}
                        disabled={!compareIds.has(car.id) && compareCount >= MAX_COMPARE}
                        onChange={() => toggleCompare(car.id)}
                      />
                    </label>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : status === 'loading' ? (
          <p role="status" className={LEAD}>جارٍ تحميل المفضلة…</p>
        ) : status === 'error' ? (
          <div role="alert" className={`${CARD} p-lg flex flex-col items-center text-center gap-sm`}>
            <p className={LEAD}>تعذّر تحميل المفضلة. تحقق من الاتصال ثم حاول مرة أخرى.</p>
            <button type="button" onClick={refresh} className={BTN_OUTLINE}>إعادة المحاولة</button>
          </div>
        ) : (
          <div className={`${CARD} p-lg flex flex-col items-center text-center gap-sm`}>
            <Icon name="favorite_border" className="text-[40px] text-on-surface-variant" />
            <h2 className={H2}>لا توجد سيارات محفوظة</h2>
            <p className={LEAD}>اضغط علامة القلب على أي سيارة لتجدها هنا لاحقاً.</p>
            <Link to="/browse" className={BTN_PRIMARY}>تصفح السيارات</Link>
          </div>
        )}

        <SavedSearchesSection />
      </main>

      {compareCount > 1 && (
        <div role="region" aria-label="مقارنة السيارات" className="sticky bottom-0 z-40 bg-surface-white border-t border-border-light px-margin-mobile md:px-md py-sm flex flex-wrap items-center justify-between gap-sm">
          <p className="text-body-md font-medium text-text-primary">{compareCount === 2 ? 'سيارتان للمقارنة' : `${compareCount} سيارات للمقارنة`}</p>
          <div className="flex items-center gap-sm">
            <button type="button" onClick={clearCompare} className="min-h-11 px-sm text-label-lg text-on-surface-variant hover:text-text-primary">إلغاء</button>
            <Link to={`/compare?ids=${chosen.join(',')}`} className={BTN_PRIMARY}>قارن الآن</Link>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
