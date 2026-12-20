import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import SponsoredLabel from './SponsoredLabel';
import RentalCarCard from './rentals/RentalCarCard';
import type { RentalCar } from '../lib/queries/rentals';
import { useImpression } from '../lib/adTracking';
import { fetchFeaturedOffices, logAdEvent, type AdPick } from '../lib/queries/promotions';

// P3-04 rental ad slots. Kept apart from AdSlot, which the home page loads eagerly,
// so the rental code stays out of the first chunk.

/** P3-04: a sponsored rental car inside the /rent grid (placement rent_results_native). */
export function SponsoredRentalCarCard({ promotionId, car, query, governorate }: { promotionId: string; car: RentalCar; query?: string; governorate?: string | null }) {
  const ref = useImpression(promotionId, 'rent_results_native', governorate);
  return (
    <div ref={ref}>
      <RentalCarCard car={car} query={query} sponsored onOpen={() => logAdEvent(promotionId, 'click', 'rent_results_native', governorate)} />
    </div>
  );
}

function FeaturedOffice({ ad, placement, governorate }: { ad: AdPick; placement: 'rent_featured' | 'expats_featured'; governorate?: string | null }) {
  const ref = useImpression(ad.promotion_id, placement, governorate);
  return (
    <li><div ref={ref}>
      <Link
        to={`/rent/office/${ad.office_slug}`}
        onClick={() => logAdEvent(ad.promotion_id, 'click', placement, governorate)}
        className="flex items-center gap-sm p-sm rounded-xl border border-border-light bg-surface-white hover:border-accent-yellow transition-colors min-h-16"
      >
        <span className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center overflow-hidden shrink-0">
          {ad.office_logo
            ? <img src={ad.office_logo} alt="" loading="lazy" className="w-full h-full object-cover" />
            : <Icon name="storefront" className="text-[24px] text-tertiary" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-xs font-label-lg text-label-lg font-bold truncate">
            <span className="truncate">{ad.office_name}</span>
            {ad.office_verified && <Icon name="verified" className="text-[16px] text-accent-yellow shrink-0" label="مكتب موثّق" />}
          </span>
          <span className="flex items-center gap-0.5 font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">
            <Icon name="location_on" className="text-[14px]" />{ad.office_governorate}
          </span>
        </span>
        <SponsoredLabel className="shrink-0" />
      </Link>
    </div></li>
  );
}

/**
 * P3-04: offices with a live «ظهور موسمي» (seasonal_featured) campaign, on /rent and /rent/expats.
 * Nothing at all when no office has one — no «أعلن هنا» here, like the native slots.
 */
export function FeaturedOffices({ placement, governorate, className = '' }: { placement: 'rent_featured' | 'expats_featured'; governorate?: string | null; className?: string }) {
  const [ads, setAds] = useState<AdPick[]>([]);
  useEffect(() => {
    let alive = true;
    setAds([]);
    fetchFeaturedOffices(placement, governorate).then(a => { if (alive) setAds(a); });
    return () => { alive = false; };
  }, [placement, governorate]);
  if (!ads.length) return null;
  return (
    <section className={className} aria-label="مكاتب مميزة">
      <h2 className="font-headline-sm text-headline-sm mb-sm">مكاتب مميزة</h2>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-sm">
        {ads.map(ad => <FeaturedOffice key={ad.promotion_id} ad={ad} placement={placement} governorate={governorate} />)}
      </ul>
    </section>
  );
}
