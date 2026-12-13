import { Link } from 'react-router-dom';
import { useFavorites } from '../hooks/useFavorites';
import { useExchangeRate } from '../hooks/useExchangeRate';
import { formatKm, formatNumber, formatPrice, formatPriceAlt } from '../lib/format';
import type { CarCardData } from '../lib/listingMapper';
import Icon from './Icon';
import { getOptimizedImageUrl, imageSrcSet } from '../lib/imageUrl';

export type { CarCardData };

export default function CarCard({ car, urgent }: { car: CarCardData; urgent?: boolean }) {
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

      {urgent && (
        <div className="absolute top-0 end-0 z-10">
          <div className="bg-accent-yellow text-text-primary px-sm py-1 font-label-sm text-label-sm shadow-sm">مستعجل</div>
        </div>
      )}
      <button
        onClick={handleFavoriteClick}
        aria-label={fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
        className="absolute top-2 start-2 z-10 w-8 h-8 bg-surface-white/80 backdrop-blur rounded-full flex items-center justify-center text-on-surface hover:text-primary transition-colors shadow-sm"
      >
        <Icon name="favorite" className="text-[20px]" fill={fav} />
      </button>
      <Link to={`/car/${car.id}`} className="block h-48 overflow-hidden relative">
        <img
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          src={getOptimizedImageUrl(car.image, 600)}
          srcSet={imageSrcSet(car.image)}
          sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
          width={600}
          height={450}
          alt={car.title}
          loading="lazy"
          decoding="async"
        />
        {(car.isNegotiable || car.acceptsSwap) && (
          <div className="absolute bottom-2 start-2 flex gap-1">
            {car.isNegotiable && (
              <span className="bg-black/70 text-white text-[11px] font-bold px-2 py-0.5 rounded">قابل للتفاوض</span>
            )}
            {car.acceptsSwap && (
              <span className="bg-black/70 text-white text-[11px] font-bold px-2 py-0.5 rounded">مقايضة</span>
            )}
          </div>
        )}
      </Link>
      <div className="p-sm">
        <Link to={`/car/${car.id}`} className="block mb-xs hover:opacity-80 transition-opacity">
          <h3 className="font-headline-sm text-headline-sm text-text-primary">{car.title}</h3>
        </Link>
        <p className="font-headline-sm text-headline-sm text-primary font-bold" dir="ltr" style={{ textAlign: 'right' }}>
          {formatPrice(car.price, car.currency)}
        </p>
        {alt && <p className="text-body-sm text-text-muted" dir="ltr" style={{ textAlign: 'right' }}>{alt}</p>}
        <div className="flex flex-wrap items-center gap-sm text-secondary mt-sm">
          {car.location && (
            <div className="flex items-center gap-1">
              <Icon name="location_on" className="text-[18px]" />
              <span className="font-body-sm text-body-sm text-text-muted">{car.location}</span>
            </div>
          )}
          {car.year != null && (
            <div className="flex items-center gap-1">
              <Icon name="calendar_today" className="text-[18px]" />
              <span className="font-body-sm text-body-sm text-text-muted">{car.year}</span>
            </div>
          )}
          {car.km != null && (
            <div className="flex items-center gap-1">
              <Icon name="speed" className="text-[18px]" />
              <span className="font-body-sm text-body-sm text-text-muted">{formatKm(car.km)}</span>
            </div>
          )}
          {car.viewCount !== undefined && (
            <div className="flex items-center gap-1">
              <Icon name="visibility" className="text-[18px]" />
              <span className="font-body-sm text-body-sm text-text-muted">{formatNumber(car.viewCount)} مشاهدة</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
