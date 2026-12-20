import { Link } from 'react-router-dom';
import Icon from '../Icon';
import { formatSyp } from '../../lib/format';
import { getOptimizedImageUrl } from '../../lib/imageUrl';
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
  return (
    <Link to={`/rent/car/${car.id}${query}`} onClick={onOpen} className="block bg-surface-white border border-border-light rounded-xl overflow-hidden active:scale-[0.98] transition-transform hover:border-accent-yellow">
      <div className="aspect-[4/3] bg-surface-container relative">
        {sponsored && (
          <span className="absolute top-2 start-2 bg-secondary text-on-secondary dark:bg-blue-600 dark:text-white px-sm py-0.5 rounded text-[12px] font-bold">ممول</span>
        )}
        <img src={img ? getOptimizedImageUrl(img, 600) : '/placeholder-car.svg'} alt={title} loading="lazy" className="w-full h-full object-cover" />
      </div>
      <div className="p-md">
        <h3 className="font-headline-sm text-headline-sm mb-xs truncate">{title}</h3>
        <p className="mb-sm">
          <span className="font-headline-md text-headline-md font-bold">{formatSyp(car.price_day)}</span>
          <span className="text-text-muted dark:text-on-surface-variant font-body-sm text-body-sm"> /يوم</span>
        </p>
        <ul className="flex flex-wrap gap-xs text-body-sm font-body-sm text-text-muted dark:text-on-surface-variant mb-sm">
          {bodyLabel(car.body_type) && <li className="bg-surface-container rounded px-xs py-0.5">{bodyLabel(car.body_type)}</li>}
          {car.transmission && <li className="bg-surface-container rounded px-xs py-0.5">{car.transmission}</li>}
          {car.seats && <li className="bg-surface-container rounded px-xs py-0.5">{car.seats} مقاعد</li>}
          {car.with_driver_available && <li className="bg-surface-container rounded px-xs py-0.5">مع سائق</li>}
          {car.without_driver_available && <li className="bg-surface-container rounded px-xs py-0.5">بدون سائق</li>}
        </ul>
        {showOffice && car.office && (
          <p className="flex items-center gap-xs font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">
            <Icon name="storefront" className="text-[18px]" />
            <span className="truncate">{car.office.name}</span>
            {car.office.verified && <Icon name="verified" className="text-[18px] text-accent-yellow" label="مكتب موثّق" />}
            <span className="ms-auto flex items-center gap-0.5"><Icon name="location_on" className="text-[16px]" />{car.office.governorate}</span>
          </p>
        )}
      </div>
    </Link>
  );
}
