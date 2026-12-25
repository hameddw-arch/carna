import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import SponsoredLabel from './SponsoredLabel';
import { useImpression } from '../lib/adTracking';
import CarCard from './CarCard';
import type { CarCardData } from '../lib/listingMapper';
import { fetchGoldInspectionWorkshop, type InspectionWorkshop } from '../lib/queries/services';
import { fetchAdPicks, logAdEvent, rememberAdSource, type AdPick, type AdPlacement } from '../lib/queries/promotions';

/** Where «أعلن هنا» leads (P2-07). */
export const ADVERTISE_PATH = '/advertise';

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
      className={`w-full ${compact ? 'min-h-24 py-sm' : 'min-h-32 py-sm'} bg-surface-container-high dark:bg-surface rounded-xl flex items-center justify-between gap-sm px-sm md:px-lg border border-border-light hover:border-outline transition-colors`}
    >
      <div className="text-start">
        <p className={`${compact ? 'font-headline-sm text-headline-sm' : 'text-[18px] leading-7 md:text-headline-md font-bold'} text-text-primary dark:text-on-surface mb-1`}>{rent ? 'أعلن هنا لمن يبحث عن سيارة للإيجار' : 'أعلن هنا لمن يبحث عن سيارة أو ورشة'}</p>
        <p className="text-body-sm md:text-body-md text-on-surface-variant">{rent ? 'اعرض مكتب التأجير الخاص بك أمام الزوار والمغتربين.' : 'روّج لورشتك أو قطع غيارك بأقل التكاليف.'}</p>
      </div>
      <span className={`flex shrink-0 items-center bg-accent-yellow text-black font-bold rounded-lg px-md min-h-11`}>أعلن هنا</span>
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

function InspectionWorkshopLink({ workshop: w, onClick }: {
  workshop: { service_id: string | null; service_name: string | null; service_city: string | null; service_logo: string | null };
  onClick?: () => void;
}) {
  return (
    <Link
      to={`/workshop/${w.service_id}`}
      onClick={onClick}
      className="flex items-center gap-sm p-sm rounded-lg border border-border-light bg-surface-white hover:border-primary transition-colors"
    >
      <span className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center overflow-hidden shrink-0">
        {w.service_logo
          ? <img src={w.service_logo} alt="" loading="lazy" className="w-full h-full object-cover" />
          : <Icon name="car_repair" className="text-[24px] text-tertiary" />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-body-sm text-body-sm text-tertiary">افحص السيارة في {w.service_city}</span>
        <span className="block font-label-lg text-label-lg font-bold text-on-surface truncate">{w.service_name}</span>
      </span>
      <SponsoredLabel className="shrink-0" />
    </Link>
  );
}

function InspectionAd({ ad, governorate }: { ad: AdPick; governorate?: string | null }) {
  const ref = useImpression(ad.promotion_id, 'inspection_flow', governorate);
  return (
    <div ref={ref}>
      <InspectionWorkshopLink
        workshop={ad}
        onClick={() => clickAd(ad.promotion_id, 'inspection_flow', `/workshop/${ad.service_id}`, governorate)}
      />
    </div>
  );
}

/** No campaign fits: a gold-plan workshop in the governorate, or nothing (migration 47). */
function GoldInspection({ governorate, className }: { governorate: string; className: string }) {
  const [workshop, setWorkshop] = useState<InspectionWorkshop | null>(null);
  useEffect(() => {
    let alive = true;
    setWorkshop(null);
    void fetchGoldInspectionWorkshop(governorate).then(w => { if (alive) setWorkshop(w); });
    return () => { alive = false; };
  }, [governorate]);
  return workshop ? <div className={className}><InspectionWorkshopLink workshop={workshop} /></div> : null;
}

/**
 * P2-02: one ad slot. The campaign comes from pick_promotion (migration 31),
 * uniformly random among the eligible ones. Banner slots fall back to «أعلن هنا»;
 * the inspection slot falls back to a gold-plan workshop there, or shows nothing.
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
    if (ad) return <div className={className}><InspectionAd ad={ad} governorate={governorate} /></div>;
    return ad === null && governorate ? <GoldInspection governorate={governorate} className={className} /> : null;
  }
  return (
    <div className={className} aria-label="إعلان">
      {ad === undefined
        ? <div className={`w-full ${compact ? 'min-h-24' : 'h-32'} rounded-xl bg-surface-container-high dark:bg-surface animate-pulse`} />
        : ad
          ? <Banner ad={ad} placement={placement} governorate={governorate} compact={compact} />
          : <HouseAd compact={compact} rent={placement === 'rent_home_banner'} />}
    </div>
  );
}

/** A sponsored listing inside the results grid (placement results_native). */
export function SponsoredCarCard({ promotionId, car, governorate, layout }: { promotionId: string; car: CarCardData; layout?: 'grid' | 'row'; governorate?: string | null }) {
  const ref = useImpression(promotionId, 'results_native', governorate);
  return (
    <div ref={ref}>
      <CarCard car={car} layout={layout} sponsored onOpen={() => clickAd(promotionId, 'results_native', `/car/${car.id}`, governorate)} />
    </div>
  );
}
