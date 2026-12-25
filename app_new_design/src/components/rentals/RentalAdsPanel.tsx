import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import { formatSyp, COUNT, formatCount } from '../../lib/format';
import { arDate, promotionErrorText } from '../../lib/promotionErrors';
import {
  fetchMyLiveRentalCampaigns, fetchRentalPromotionPrices, isBuyable, purchaseRentalPromotion,
  type LiveRentalCampaign, type PromotionPrice, type RentalPromotionType,
} from '../../lib/queries/promotions';
import type { RentalCar } from '../../lib/queries/rentals';

/**
 * «الإعلانات» tab of /rent/dashboard (migration 43). Prices come from
 * promotion_prices as the admin sets them; a disabled type says so instead of
 * showing a number. The server checks the office, the car, the price and the
 * balance, and charges the wallet.
 */
export default function RentalAdsPanel({ userId, approved, cars }: { userId: string; approved: boolean; cars: RentalCar[] }) {
  const [prices, setPrices] = useState<PromotionPrice[] | null>(null);
  const [live, setLive] = useState<LiveRentalCampaign[]>([]);
  const [loadError, setLoadError] = useState(false);
  const activeCars = cars.filter(c => c.is_active);
  const [carId, setCarId] = useState<string>('');
  const [busy, setBusy] = useState<RentalPromotionType | null>(null);
  const [error, setError] = useState<{ text: string; toWallet?: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [p, l] = await Promise.all([fetchRentalPromotionPrices(), fetchMyLiveRentalCampaigns(userId)]);
      setPrices(p);
      setLive(l);
    } catch (err) {
      console.error('rental ads load failed:', err);
      setLoadError(true);
    }
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  const selectedCar = activeCars.some(c => c.id === carId) ? carId : (activeCars[0]?.id ?? '');
  const price = (t: RentalPromotionType) => prices?.find(p => p.type === t);
  const officeLive = live.find(l => l.type === 'seasonal_featured');
  const carLive = (id: string) => live.find(l => l.type === 'native' && l.rental_car_id === id);
  const carName = (id: string | null) => { const c = cars.find(x => x.id === id); return c ? `${c.make} ${c.model}` : '—'; };

  async function buy(type: RentalPromotionType) {
    const p = price(type);
    if (!isBuyable(p)) return;
    const running = type === 'native' ? carLive(selectedCar) : officeLive;
    const what = type === 'native' ? `ترويج ${carName(selectedCar)}` : 'إبراز مكتبك';
    // Price shown for confirmation only; the server charges the price stored in promotion_prices.
    if (!window.confirm(`خصم ${formatSyp(p.price_syp)} من محفظتك مقابل ${what} لمدة ${formatCount(p.duration_days, COUNT.day, true)}${running ? ' تضاف إلى المدة الحالية' : ''}؟`)) return;
    setBusy(type);
    setError(null);
    setDone(null);
    try {
      const res = await purchaseRentalPromotion(type, type === 'native' ? selectedCar : null);
      setDone(`تم التفعيل حتى ${arDate(res.ends_at)}. رصيدك الآن ${formatSyp(res.balance)}.`);
      await load();
    } catch (err) {
      setError(promotionErrorText(err));
    } finally {
      setBusy(null);
    }
  }

  if (loadError) {
    return (
      <p role="alert" className="p-md rounded-xl bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200">
        تعذّر تحميل أسعار الإعلانات. <button className="underline font-bold min-h-11" onClick={load}>إعادة المحاولة</button>
      </p>
    );
  }
  if (prices === null) return <div className="h-48 bg-surface-container rounded-xl animate-pulse" aria-busy="true" />;

  const priceLine = (p: PromotionPrice | undefined) => isBuyable(p)
    ? <p className="font-bold">{formatSyp(p.price_syp)} <span className="font-normal text-text-muted dark:text-on-surface-variant">/ {formatCount(p.duration_days, COUNT.day)}</span></p>
    : <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">غير متاح الآن. لم يحدّد فريق كارنا سعر هذا الإعلان بعد.</p>;

  const buyBtn = (type: RentalPromotionType, disabled: boolean) => {
    const p = price(type);
    return (
      <button onClick={() => buy(type)} disabled={disabled || !approved || !isBuyable(p) || busy !== null}
        className="min-h-11 px-lg inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-50">
        <Icon name="account_balance_wallet" />
        {busy === type ? 'جاري الدفع...' : isBuyable(p) ? `ادفع ${formatSyp(p.price_syp)} من المحفظة` : 'غير متاح'}
      </button>
    );
  };

  return (
    <div className="space-y-md">
      <p className="font-body-md text-body-md">
        روّج مكتبك وسياراتك لمن يبحث عن سيارة للإيجار. الدفع من المحفظة بالليرة السورية، ويظهر الإعلان فوراً بشارة «ممول».
      </p>
      {!approved && (
        <p role="status" className="p-sm rounded-lg bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200 font-body-sm text-body-sm">
          الإعلانات متاحة بعد موافقة فريق كارنا على المكتب.
        </p>
      )}
      {done && <p role="status" className="p-sm rounded-lg bg-green-50 text-green-900 dark:bg-green-900/30 dark:text-green-200 font-body-sm text-body-sm">{done}</p>}
      {error && (
        <div role="alert" className="p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">
          {error.text}
          {error.toWallet && <Link to="/wallet" className="block mt-1 font-bold underline">اشحن المحفظة</Link>}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-sm">
        <section aria-labelledby="ad-office" className="bg-surface-white border border-border-light rounded-xl p-md flex flex-col gap-sm" data-testid="rental-ad-office">
          <h2 id="ad-office" className="font-headline-sm text-headline-sm font-bold flex items-center gap-xs"><Icon name="add_business" className="text-primary" /> مكتب مميز</h2>
          <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">
            يظهر مكتبك في قسم «مكاتب مميزة» أعلى صفحة التأجير وصفحة المغتربين، في كل المحافظات.
          </p>
          {priceLine(price('seasonal_featured'))}
          {officeLive && <p className="font-body-sm text-body-sm font-bold">مفعّل حتى {arDate(officeLive.ends_at)}. الشراء يمدد المدة.</p>}
          <div className="mt-auto">{buyBtn('seasonal_featured', false)}</div>
        </section>

        <section aria-labelledby="ad-car" className="bg-surface-white border border-border-light rounded-xl p-md flex flex-col gap-sm" data-testid="rental-ad-car">
          <h2 id="ad-car" className="font-headline-sm text-headline-sm font-bold flex items-center gap-xs"><Icon name="directions_car" className="text-primary" /> سيارة ممولة</h2>
          <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">
            تظهر سيارتك بين نتائج البحث في صفحة التأجير بشارة «ممول». إذا أوقفت السيارة يتوقف ظهور إعلانها.
          </p>
          {priceLine(price('native'))}
          {activeCars.length === 0 ? (
            <p className="font-body-sm text-body-sm">لا توجد سيارات معروضة. فعّل سيارة من تبويب «السيارات» أولاً.</p>
          ) : (
            <label className="flex flex-col gap-xs font-body-sm text-body-sm font-bold">
              السيارة
              <select value={selectedCar} onChange={e => setCarId(e.target.value)} disabled={busy !== null}
                className="min-h-11 px-sm rounded-lg border border-border-light bg-surface-white font-normal">
                {activeCars.map(c => (
                  <option key={c.id} value={c.id}>{c.make} {c.model} {c.year ?? ''}{carLive(c.id) ? ` (ممولة حتى ${arDate(carLive(c.id)!.ends_at)})` : ''}</option>
                ))}
              </select>
            </label>
          )}
          {selectedCar && carLive(selectedCar) && <p className="font-body-sm text-body-sm font-bold">هذه السيارة ممولة حتى {arDate(carLive(selectedCar)!.ends_at)}. الشراء يمدد المدة.</p>}
          <div className="mt-auto">{buyBtn('native', !selectedCar)}</div>
        </section>
      </div>

      {live.length > 0 && (
        <section aria-label="حملاتك الجارية" className="bg-surface-white border border-border-light rounded-xl p-md">
          <h2 className="font-bold mb-xs">حملاتك الجارية</h2>
          <ul className="space-y-xs font-body-sm text-body-sm">
            {live.map(l => (
              <li key={l.id} className="flex flex-wrap justify-between gap-xs">
                <span>{l.type === 'native' ? `سيارة ممولة: ${carName(l.rental_car_id)}` : 'مكتب مميز'}</span>
                <span>حتى {arDate(l.ends_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link to="/dashboard/ads" className="min-h-11 inline-flex items-center gap-xs font-bold underline">
        <Icon name="analytics" /> إحصاءات الظهور والنقرات والتجديد في «حملاتي الإعلانية»
      </Link>
    </div>
  );
}
