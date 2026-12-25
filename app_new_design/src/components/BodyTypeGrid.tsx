import { Link } from 'react-router-dom';
import { BODY_TYPE_LABELS } from '../lib/listingFields';
import type { BodyType } from '../types';
import CarBodyIcon from './CarBodyIcon';

/** "تصفح حسب نوع الهيكل": each tile opens /browse filtered by that body type. */
export default function BodyTypeGrid({ active }: { active?: BodyType }) {
  return (
    <div className="grid grid-cols-3 md:grid-cols-6 gap-sm md:gap-md">
      {(Object.entries(BODY_TYPE_LABELS) as [BodyType, string][]).map(([code, label]) => (
        <Link
          key={code}
          to={`/browse?bodyType=${code}`}
          aria-current={active === code ? 'true' : undefined}
          className={`bg-surface-white dark:bg-surface border rounded-xl p-sm md:p-md flex flex-col items-center justify-center gap-xs transition-all group ${
            active === code ? 'border-accent-yellow' : 'border-border-light hover:border-accent-yellow'
          }`}
        >
          <CarBodyIcon
            type={code}
            className="w-[72px] h-[30px] md:w-24 md:h-10 text-text-primary dark:text-on-surface"
          />
          <span className="font-label-lg text-label-lg text-text-primary dark:text-on-surface text-center">{label}</span>
        </Link>
      ))}
    </div>
  );
}
