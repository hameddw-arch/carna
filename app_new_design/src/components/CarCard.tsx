import { Link } from 'react-router-dom';
import { useFavorites } from '../hooks/useFavorites';
import { useExchangeRate } from '../hooks/useExchangeRate';
import { formatKm, formatPrice, formatPriceAlt } from '../lib/format';
import { useCompare } from '../hooks/useCompare';
import { addToCompare, removeFromCompare } from '../lib/compare';
import type { CarCardData } from '../lib/listingMapper';
import Icon from './Icon';
import { getOptimizedImageUrl, imageSrcSet } from '../lib/imageUrl';
import { PLACEHOLDER } from '../lib/queries/utils';

export type { CarCardData };

/** priority: the card is in the first screen of a list, so its image loads at once (LCP) instead of lazily. */
/** Badges come from live paid promotions (car.urgent / car.pinned, P2-03). */
/** layout «row» (/browse): photo beside the text at every width, more details, and a compare button. */
/** sponsored: a paid «native» ad in the results (P2-02); «ممول» is always shown. onOpen logs the click. */
export default function CarCard({ car, priority, sponsored, onOpen, layout = 'grid' }: { car: CarCardData; layout?: 'grid' | 'row'; priority?: boolean; sponsored?: boolean; onOpen?: () => void }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const rate = useExchangeRate();
  const compared = useCompare().includes(car.id);
  const fav = isFavorite(car.id);
  const alt = formatPriceAlt(car.price, car.currency, rate);

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite({
      id: car.id,
      title: car.title,
      year: car.year ?? 0,
      km: car.km,
      location: car.location,
      price: car.price ?? 0,
      currency: car.currency,
      image: car.image,
    });
  };

  const row = layout === 'row';
  const specs = [car.location, car.year, car.km != null ? formatKm(car.km) : null, ...(row ? [car.transmission, car.fuel, car.bodyType, car.paint] : [])].filter(Boolean);
  const terms = [car.isNegotiable && 'قابل للتفاوض', car.acceptsSwap && 'يقبل المقايضة'].filter(Boolean);
  // Only paid badges, and every one the seller paid for: urgent and pinned are bought separately.
  const badges = [car.urgent && 'مستعجل', car.pinned && 'مميز'].filter(Boolean);

  return (
    <article className={`relative flex bg-surface-white border border-border-light rounded-xl overflow-hidden ${row ? 'flex-row' : 'flex-col h-full'}`}>
      <Link to={`/car/${car.id}`} onClick={onOpen} tabIndex={-1} aria-hidden="true" className={`block relative aspect-[4/3] bg-surface-container overflow-hidden ${row ? 'w-[38%] md:w-[42%] max-w-72 shrink-0' : ''}`}>
        <img
          className={`w-full h-full object-cover ${row ? 'absolute inset-0' : ''}`}
          src={getOptimizedImageUrl(car.image, 600)}
          srcSet={imageSrcSet(car.image)}
          sizes={row ? '(min-width: 768px) 288px, 38vw' : '(min-width: 1024px) 320px, 50vw'}
          width={600}
          height={450}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={e => {
            const img = e.currentTarget;
            if (img.src.endsWith(PLACEHOLDER)) return;
            img.removeAttribute('srcset');
            img.src = PLACEHOLDER;
          }}
        />
        {(sponsored || badges.length > 0) && (
          <span className="absolute top-2 end-2 flex flex-col items-end gap-1 text-[12px] leading-5 font-bold">
            {sponsored && <span className="bg-[#101010] text-white px-2 py-0.5 rounded-lg">ممول</span>}
            {badges.map(b => <span key={b as string} className="bg-primary-container text-on-primary-container px-2 py-0.5 rounded-lg">{b}</span>)}
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={handleFavoriteClick}
        aria-label={fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
        aria-pressed={fav}
        className="absolute top-1 start-1 z-10 w-11 h-11 flex items-center justify-center group/fav"
      >
        <span className={`w-9 h-9 rounded-full bg-surface-white flex items-center justify-center transition-colors ${fav ? 'text-error' : 'text-on-surface group-hover/fav:text-error'}`}>
          <Icon name="favorite" className="text-[20px]" fill={fav} />
        </span>
      </button>
      <div className={`flex flex-col flex-1 min-w-0 gap-1 ${row ? 'p-3 md:p-sm lg:p-md' : 'p-3 md:p-sm'}`}>
        <h3 className={`${row ? 'text-[16px] leading-6 md:text-[18px] md:leading-7' : 'text-[15px] leading-6 md:text-[18px] md:leading-7'} font-bold text-text-primary`}>
          <Link to={`/car/${car.id}`} onClick={onOpen} className="line-clamp-2 hover:underline underline-offset-4">{car.title}</Link>
        </h3>
        <p className={`${row ? 'text-[18px] leading-7 md:text-[22px] md:leading-8' : 'text-[17px] leading-7 md:text-[22px] md:leading-8'} font-bold text-text-primary tabular-nums`}>
          {formatPrice(car.price, car.currency)}
        </p>
        {alt && <p className="hidden md:block text-body-sm text-text-muted tabular-nums">{alt}</p>}
        <p className={`mt-auto pt-1 ${row ? 'text-[13px] leading-5 md:text-[14px] md:leading-6 lg:text-[15px]' : 'text-[13px] leading-5 md:text-[14px] md:leading-6'} text-on-surface-variant tabular-nums`}>
          {specs.join(' · ')}
        </p>
        {terms.length > 0 && <p className="text-[13px] leading-5 text-text-muted">{terms.join(' · ')}</p>}
        {row && (
          <button
            type="button"
            aria-pressed={compared}
            aria-label={`مقارنة ${car.title}`}
            onClick={() => (compared ? removeFromCompare(car.id) : addToCompare(car.id))}
            className={`self-start -mb-2 min-h-11 inline-flex items-center gap-1 text-[14px] font-bold ${compared ? 'text-primary' : 'text-on-surface hover:text-primary'}`}
          >
            <Icon name={compared ? 'check' : 'compare'} className="text-[18px]" />
            مقارنة
          </button>
        )}
      </div>
    </article>
  );
}
