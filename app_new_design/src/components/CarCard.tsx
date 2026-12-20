import { Link } from 'react-router-dom';
import { useFavorites } from '../hooks/useFavorites';
import { useExchangeRate } from '../hooks/useExchangeRate';
import { formatKm, formatNumber, formatPrice, formatPriceAlt } from '../lib/format';
import type { CarCardData } from '../lib/listingMapper';
import Icon from './Icon';
import { getOptimizedImageUrl, imageSrcSet } from '../lib/imageUrl';

export type { CarCardData };

/** priority: the card is in the first screen of a list, so its image loads at once (LCP) instead of lazily. */
/** Badges come from live paid promotions (car.urgent / car.pinned, P2-03). */
/** sponsored: a paid «native» ad in the results (P2-02); «ممول» is always shown. onOpen logs the click. */
export default function CarCard({ car, priority, sponsored, onOpen }: { car: CarCardData; priority?: boolean; sponsored?: boolean; onOpen?: () => void }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const rate = useExchangeRate();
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

  return (
    <div className="bg-surface-white border border-border-light rounded-lg overflow-hidden relative group hover:border-accent-yellow transition-all">

      {(sponsored || car.urgent || car.pinned) && (
        <div className="absolute top-0 end-0 z-10 flex flex-col items-end">
          {sponsored && (
            <div className="bg-secondary text-on-secondary dark:bg-blue-600 dark:text-white px-sm py-1 font-label-sm text-label-sm shadow-sm">ممول</div>
          )}
          {car.pinned && (
            <div className="flex items-center gap-1 bg-text-primary text-accent-yellow dark:bg-black px-sm py-1 font-label-sm text-label-sm shadow-sm">
              <Icon name="star" className="text-[14px]" fill />
              مميز
            </div>
          )}
          {car.urgent && (
            <div className="bg-accent-yellow text-black px-sm py-1 font-label-sm text-label-sm shadow-sm">مستعجل</div>
          )}
        </div>
      )}
      <button
        onClick={handleFavoriteClick}
        aria-label={fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
        className="absolute top-2 start-2 z-10 w-11 h-11 bg-surface-white/80 backdrop-blur rounded-full flex items-center justify-center text-on-surface hover:text-primary transition-colors shadow-sm"
      >
        <Icon name="favorite" className="text-[20px]" fill={fav} />
      </button>
      <Link to={`/car/${car.id}`} onClick={onOpen} className="block h-28 md:h-48 overflow-hidden relative">
        <img
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          src={getOptimizedImageUrl(car.image, 600)}
          srcSet={imageSrcSet(car.image)}
          sizes="(min-width: 1024px) 320px, 50vw"
          width={600}
          height={450}
          alt={car.title}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
        />
        {(car.isNegotiable || car.acceptsSwap) && (
          <div className="absolute bottom-1 start-1 md:bottom-2 md:start-2 flex flex-wrap gap-1">
            {car.isNegotiable && (
              <span className="bg-black/70 text-white text-[10px] md:text-[11px] font-bold px-1.5 md:px-2 py-0.5 rounded">قابل للتفاوض</span>
            )}
            {car.acceptsSwap && (
              <span className="bg-black/70 text-white text-[10px] md:text-[11px] font-bold px-1.5 md:px-2 py-0.5 rounded">مقايضة</span>
            )}
          </div>
        )}
      </Link>
      <div className="p-xs md:p-sm">
        <Link to={`/car/${car.id}`} onClick={onOpen} className="flex items-center min-h-11 mb-xs hover:opacity-80 transition-opacity">
          <h3 className="font-label-lg text-label-lg md:font-headline-sm md:text-headline-sm text-text-primary line-clamp-2 md:line-clamp-none">{car.title}</h3>
        </Link>
        <p className="font-label-lg text-label-lg md:font-headline-sm md:text-headline-sm text-primary dark:text-primary-fixed-dim font-bold" dir="ltr" style={{ textAlign: 'right' }}>
          {formatPrice(car.price, car.currency)}
        </p>
        {alt && <p className="hidden md:block text-body-sm text-text-muted" dir="ltr" style={{ textAlign: 'right' }}>{alt}</p>}
        <div className="flex flex-wrap items-center gap-x-sm gap-y-1 md:gap-sm text-secondary mt-xs md:mt-sm">
          {car.location && (
            <div className="flex items-center gap-1">
              <Icon name="location_on" className="text-[14px] md:text-[18px]" />
              <span className="text-[12px] md:font-body-sm md:text-body-sm text-text-muted">{car.location}</span>
            </div>
          )}
          {car.year != null && (
            <div className="flex items-center gap-1">
              <Icon name="calendar_today" className="text-[14px] md:text-[18px]" />
              <span className="text-[12px] md:font-body-sm md:text-body-sm text-text-muted">{car.year}</span>
            </div>
          )}
          {car.km != null && (
            <div className="flex items-center gap-1">
              <Icon name="speed" className="text-[14px] md:text-[18px]" />
              <span className="text-[12px] md:font-body-sm md:text-body-sm text-text-muted">{formatKm(car.km)}</span>
            </div>
          )}
          {car.viewCount !== undefined && (
            <div className="hidden md:flex items-center gap-1">
              <Icon name="visibility" className="text-[14px] md:text-[18px]" />
              <span className="text-[12px] md:font-body-sm md:text-body-sm text-text-muted">{formatNumber(car.viewCount)} مشاهدة</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
