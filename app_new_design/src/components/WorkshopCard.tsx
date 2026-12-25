import { COUNT, formatCount } from '../lib/format';
import { Link } from 'react-router-dom';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import Icon from './Icon';
import FeaturedLabel from './FeaturedLabel';

/** One workshop as a compact row: home page and the workshops directory. */
export default function WorkshopCard({ workshop: w, className = '' }: { workshop: any; className?: string }) {
  const r = workshopRating(w);
  const inspects = w.category?.includes('فحص') || w.specialties?.includes('فحص فني');

  return (
    <Link to={`/workshop/${w.id}`} className={`min-w-0 bg-surface-white border border-border-light rounded-xl p-3 md:p-sm flex items-center gap-sm hover:border-outline transition-colors ${className}`}>
      <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
        {w.image ? (
          <img className="w-full h-full object-cover" src={w.image} alt="" loading="lazy" />
        ) : (
          <Icon name="home_repair_service" className="text-[28px] text-tertiary" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <h3 className="text-[17px] leading-7 font-bold text-text-primary line-clamp-2">{w.name}</h3>
          {w.verified && (
            <Icon name="verified" className="text-verification-blue dark:text-blue-400 text-[18px] shrink-0" label="ورشة موثّقة" />
          )}
          {w.paid_tier && <FeaturedLabel className="shrink-0" />}
        </div>
        <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-xs truncate">{[w.category, w.city].filter(Boolean).join(' · ') || 'ورشة صيانة'}</p>
        <div className="flex flex-wrap items-center gap-x-sm font-label-sm text-label-sm text-text-muted dark:text-on-surface-variant">
          {r ? (
            <span className="inline-flex items-center gap-1">
              <Icon name="star" className="text-[14px] text-accent-yellow" fill />
              <span className="text-text-primary">{r.value}</span>
              <span>({formatCount(r.count, COUNT.review)})</span>
            </span>
          ) : (
            <span>{NEW_WORKSHOP_LABEL}</span>
          )}
          {inspects && <span>فحص قبل الشراء</span>}
        </div>
      </div>
    </Link>
  );
}
