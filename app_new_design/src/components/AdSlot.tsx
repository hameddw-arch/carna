import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import CarCard from './CarCard';
import RentalCarCard from './rentals/RentalCarCard';
import type { CarCardData } from '../lib/listingMapper';
import type { RentalCar } from '../lib/queries/rentals';
import { fetchAdPicks, fetchFeaturedOffices, logAdEvent, rememberAdSource, type AdPick, type AdPlacement } from '../lib/queries/promotions';

/** Where «أعلن هنا» leads (P2-07). */
export const ADVERTISE_PATH = '/advertise';

/**
 * One `impression` when half of the ad is on screen, once per mount (= per page view).
 * P2-02: IntersectionObserver at 50%.
 */
function useImpression(promotionId: string | null | undefined, page: string, governorate?: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !promotionId) return;
    let sent = false;
    const io = new IntersectionObserver(entries => {
      if (!sent && entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.5)) {
        sent = true;
        logAdEvent(promotionId, 'impression', page, governorate);
        io.disconnect();
      }
    }, { threshold: [0.5] });
    io.observe(el);
    return () => io.disconnect();
  }, [promotionId, page, governorate]);
  return ref;
}

function SponsoredLabel({ className = '' }: { className?: string }) {
  return (
    <span className={`bg-secondary text-on-secondary dark:bg-blue-600 dark:text-white px-sm py-0.5 rounded text-[12px] font-bold ${className}`}>
      ممول
    </span>
  );
}

/** A click on an ad that opens a car or workshop page: calls/WhatsApp there count for the ad (P2-04). */
function clickAd(promotionId: string, placement: AdPlacement, href: string | null, governorate?: string | null) {
  logAdEvent(promotionId, 'click', placement, governorate);
  const m = href?.match(/^\/(car|workshop)\/([0-9a-f-]{36})/i);
  if (m) rememberAdSource(m[1] === 'car' ? 'listing' : 'service', m[2], promotionId);
}

/** Internal paths stay in the app; https links open in a new tab, marked sponsored. */
function AdLink({ href, onClick, className, children }: { href: string | null; onClick: () => void; className: string; children: ReactNode }) {
  if (!href) return <div className={className}>{children}</div>;
  if (href.startsWith('/')) return <Link to={href} onClick={onClick} className={className}>{children}</Link>;
  return <a href={href} onClick={onClick} target="_blank" rel="noopener noreferrer sponsored" className={className}>{children}</a>;
}

/** The internal fallback when no campaign fits: «أعلن هنا». Never labelled «ممول». */
function HouseAd({ compact, rent }: { compact?: boolean; rent?: boolean }) {
  return (
    <Link
      to={ADVERTISE_PATH}
      className={`w-full ${compact ? 'min-h-24 py-sm' : 'h-32 md:h-48'} bg-surface-container-highest dark:bg-surface rounded-xl flex items-center justify-between gap-sm px-lg overflow-hidden relative border border-border-light shadow-sm hover:border-accent-yellow transition-colors`}
    >
      <div className="z-10 text-start">
        <p className={`${compact ? 'font-headline-sm text-headline-sm' : 'font-headline-md text-headline-md'} text-text-primary dark:text-on-surface mb-xs`}>{rent ? 'أعلن هنا لمن يبحث عن سيارة للإيجار' : 'أعلن هنا لمن يبحث عن سيارة أو ورشة'}</p>
        <p className="font-body-md text-body-md text-tertiary dark:text-on-surface-variant">{rent ? 'اعرض مكتب التأجير الخاص بك أمام الزوار والمغتربين.' : 'روّج لورشتك أو قطع غيارك بأقل التكاليف.'}</p>
      </div>
      <span className={`${compact ? 'flex' : 'hidden md:flex'} z-10 shrink-0 items-center bg-accent-yellow text-black font-bold rounded-lg px-md min-h-11`}>أعلن هنا</span>
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary via-transparent to-transparent"></div>
    </Link>
  );
}

function Banner({ ad, placement, governorate, compact }: { ad: AdPick; placement: AdPlacement; governorate?: string | null; compact?: boolean }) {
  const ref = useImpression(ad.promotion_id, placement, governorate);
  const click = () => clickAd(ad.promotion_id, placement, ad.link_url, governorate);
  return (
    <div ref={ref}>
      <AdLink
        href={ad.link_url}
        onClick={click}
        className={`block w-full relative overflow-hidden rounded-xl border border-border-light bg-surface-container-highest dark:bg-surface shadow-sm ${ad.creative_url ? '' : compact ? 'min-h-24' : 'h-32 md:h-48'}`}
      >
        {ad.creative_url ? (
          <img src={ad.creative_url} alt={ad.headline_ar ?? 'إعلان ممول'} loading="lazy" decoding="async" className={`w-full object-cover ${compact ? 'aspect-[3/1]' : 'aspect-[3/1] md:aspect-[5/1]'}`} />
        ) : null}
        {ad.headline_ar && (
          <p className={`${ad.creative_url ? 'absolute bottom-0 inset-x-0 bg-black/60 text-white px-md py-xs font-label-lg text-label-lg' : 'h-full flex items-center px-lg pt-lg font-headline-md text-headline-md text-text-primary dark:text-on-surface'}`}>
            {ad.headline_ar}
          </p>
        )}
        <SponsoredLabel className="absolute top-2 start-2" />
      </AdLink>
    </div>
  );
}

function InspectionAd({ ad, governorate }: { ad: AdPick; governorate?: string | null }) {
  const ref = useImpression(ad.promotion_id, 'inspection_flow', governorate);
  return (
    <div ref={ref}>
      <Link
        to={`/workshop/${ad.service_id}`}
        onClick={() => clickAd(ad.promotion_id, 'inspection_flow', `/workshop/${ad.service_id}`, governorate)}
        className="flex items-center gap-sm p-sm rounded-lg border border-border-light bg-surface-white hover:border-primary transition-colors"
      >
        <span className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center overflow-hidden shrink-0">
          {ad.service_logo
            ? <img src={ad.service_logo} alt="" loading="lazy" className="w-full h-full object-cover" />
            : <Icon name="car_repair" className="text-[24px] text-tertiary" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-body-sm text-body-sm text-tertiary">افحص السيارة في {ad.service_city}</span>
          <span className="block font-label-lg text-label-lg font-bold text-on-surface truncate">{ad.service_name}</span>
        </span>
        <SponsoredLabel className="shrink-0" />
      </Link>
    </div>
  );
}

/**
 * P2-02: one ad slot. The campaign comes from pick_promotion (migration 31),
 * uniformly random among the eligible ones. Banner slots fall back to «أعلن هنا»;
 * the inspection slot shows nothing when no workshop has bought priority there.
 */
export default function AdSlot({
  placement,
  governorate,
  make,
  className = '',
}: {
  placement: Exclude<AdPlacement, 'results_native' | 'rent_results_native' | 'rent_featured' | 'expats_featured'>;
  governorate?: string | null;
  make?: string | null;
  className?: string;
}) {
  const [ad, setAd] = useState<AdPick | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    setAd(undefined);
    fetchAdPicks(placement, { governorate, make }).then(p => { if (alive) setAd(p[0] ?? null); });
    return () => { alive = false; };
  }, [placement, governorate, make]);

  const compact = placement === 'car_detail_targeted';

  if (placement === 'inspection_flow') {
    return ad ? <div className={className}><InspectionAd ad={ad} governorate={governorate} /></div> : null;
  }
  return (
    <div className={className} aria-label="إعلان">
      {ad === undefined
        ? <div className={`w-full ${compact ? 'min-h-24' : 'h-32 md:h-48'} rounded-xl bg-surface-container-highest dark:bg-surface animate-pulse`} />
        : ad
          ? <Banner ad={ad} placement={placement} governorate={governorate} compact={compact} />
          : <HouseAd compact={compact} rent={placement === 'rent_home_banner'} />}
    </div>
  );
}

/** A sponsored listing inside the results grid (placement results_native). */
export function SponsoredCarCard({ promotionId, car, governorate }: { promotionId: string; car: CarCardData; governorate?: string | null }) {
  const ref = useImpression(promotionId, 'results_native', governorate);
  return (
    <div ref={ref}>
      <CarCard car={car} sponsored onOpen={() => clickAd(promotionId, 'results_native', `/car/${car.id}`, governorate)} />
    </div>
  );
}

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
