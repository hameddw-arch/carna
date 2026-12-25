import { Link } from 'react-router-dom';
import Icon from '../Icon';
import SponsoredLabel from '../SponsoredLabel';
import { formatSyp } from '../../lib/format';
import { getOptimizedImageUrl, imageSrcSet } from '../../lib/imageUrl';
import { PLACEHOLDER } from '../../lib/queries/utils';
import { bodyLabel } from './rentalLabels';
import type { RentalCar } from '../../lib/queries/rentals';

/** «/يوم» price card for /rent and an office's fleet. `query` carries the search dates to the car page. */
export default function RentalCarCard({ car, query = '', showOffice = true, sponsored = false, onOpen }: {
  car: RentalCar; query?: string; showOffice?: boolean;
  /** P3-04: a paid placement in /rent results, labelled «ممول». */
  sponsored?: boolean; onOpen?: () => void;
}) {
  const img = car.images[0]?.url;
  const title = `${car.make} ${car.model}${car.year ? ` ${car.year}` : ''}`;
  const driver = car.with_driver_available && car.without_driver_available ? 'مع سائق أو بدونه'
    : car.with_driver_available ? 'مع سائق' : car.without_driver_available ? 'بدون سائق' : null;
  const specs = [bodyLabel(car.body_type), car.transmission, car.seats && `${car.seats} مقاعد`, driver].filter(Boolean);
  return (
    <Link to={`/rent/car/${car.id}${query}`} onClick={onOpen} className="group flex flex-col h-full bg-surface-white border border-border-light rounded-xl overflow-hidden hover:border-outline">
      <div className="aspect-[4/3] bg-surface-container relative">
        <img
          src={img ? getOptimizedImageUrl(img, 600) : PLACEHOLDER}
          srcSet={img ? imageSrcSet(img) : undefined}
          sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
          width={600}
          height={450}
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          onError={e => {
            const el = e.currentTarget;
            if (el.src.endsWith(PLACEHOLDER)) return;
            el.removeAttribute('srcset');
            el.src = PLACEHOLDER;
          }}
        />
        {sponsored && <SponsoredLabel className="absolute top-2 end-2" />}
      </div>
      <div className="flex flex-col flex-1 gap-1 p-sm">
        <h3 className="text-[18px] leading-7 font-bold text-text-primary line-clamp-2 group-hover:underline underline-offset-4">{title}</h3>
        <p>
          <span className="text-[22px] leading-8 font-bold text-text-primary tabular-nums">{formatSyp(car.price_day)}</span>
          <span className="text-[14px] leading-6 text-on-surface-variant"> /يوم</span>
        </p>
        <p className="text-[14px] leading-6 text-on-surface-variant">{specs.join(' · ')}</p>
        {showOffice && car.office && (
          <p className="mt-auto pt-2 border-t border-border-light flex items-center gap-xs text-[14px] leading-6 text-on-surface-variant">
            <span className="truncate text-on-surface">{car.office.name}</span>
            {car.office.verified && <Icon name="verified" className="text-[18px] text-primary shrink-0" label="مكتب موثّق" />}
            <span className="ms-auto shrink-0">{car.office.governorate}</span>
          </p>
        )}
      </div>
    </Link>
  );
}
