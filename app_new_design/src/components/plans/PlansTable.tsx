import { Link } from 'react-router-dom';
import type { Plan } from '../../lib/queries/index';
import { usePlans } from '../../hooks/usePlans';
import { formatPlanPrice } from '../../lib/planUtils';
import Icon from '../Icon';

// Single source for plan cards (P1-05): name, price and features come from the
// `plans` table, which is also what `purchase_plan` charges on the server.

interface PlansTableProps {
  audience: Plan['audience'];
  /** Buy button handler. Without it every card links to `ctaTo`. */
  onSelect?: (plan: Plan) => void;
  /** Link target when there is no onSelect (default /plans). */
  ctaTo?: string;
  /** Link for the free plan's button (default ctaTo). */
  freeTo?: string;
  /** Plan id of the user's active subscription: its card shows «باقتك الحالية». */
  currentPlanId?: string | null;
  /** Disables buy buttons while a purchase runs. */
  busy?: boolean;
}

export default function PlansTable({ audience, onSelect, ctaTo = '/plans', freeTo, currentPlanId, busy }: PlansTableProps) {
  const { plans, error, retry } = usePlans(audience);

  if (error) {
    return (
      <div className="text-center py-lg">
        <p className="text-text-muted dark:text-on-surface-variant mb-sm">تعذّر التحميل، تحقق من اتصالك</p>
        <button onClick={retry} className="px-md py-xs border border-border-light rounded-lg font-label-lg text-label-lg hover:bg-surface-container dark:text-on-surface">إعادة المحاولة</button>
      </div>
    );
  }

  if (!plans) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-md" aria-busy="true">
        {[0, 1, 2].map(i => (
          <div key={i} className="h-72 rounded-xl bg-surface-container dark:bg-surface animate-pulse" />
        ))}
      </div>
    );
  }

  if (plans.length === 0) {
    return <p className="text-center text-text-muted dark:text-on-surface-variant py-lg">لا توجد باقات متاحة حالياً.</p>;
  }

  const cols = plans.length >= 3 ? 'md:grid-cols-3' : plans.length === 2 ? 'md:grid-cols-2' : '';

  return (
    <div className={`grid grid-cols-1 ${cols} gap-md`}>
      {plans.map(plan => {
        const isCurrent = !!currentPlanId && plan.id === currentPlanId;
        const free = plan.price_usd === 0;
        const btnClass = `mt-auto block w-full text-center py-sm rounded-lg font-label-lg text-label-lg transition-all active:scale-95 disabled:opacity-50 ${
          plan.is_highlighted
            ? 'bg-accent-yellow text-black hover:brightness-95'
            : 'border border-text-primary dark:border-border-light text-text-primary dark:text-on-surface hover:bg-surface-container dark:hover:bg-surface-container-high'
        }`;
        const label = free ? (isCurrent ? 'باقتك الحالية' : 'ابدأ مجاناً') : isCurrent ? 'تجديد الباقة' : 'اشترك الآن';

        return (
          <div
            key={plan.id}
            className={`relative bg-surface-white dark:bg-surface rounded-xl p-md flex flex-col text-start ${
              plan.is_highlighted ? 'border-2 border-accent-yellow shadow-lg' : 'border border-border-light'
            }`}
          >
            {isCurrent && (
              <span className="absolute top-sm end-sm bg-verification-blue/10 text-verification-blue px-xs py-base rounded-full text-[11px] font-bold">باقتك الحالية</span>
            )}
            <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-xs">{plan.name_ar}</h3>
            <div className="flex items-baseline gap-xs mb-md">
              <span className="font-headline-lg text-headline-lg text-text-primary dark:text-on-surface" dir="ltr">{formatPlanPrice(plan)}</span>
              {!free && <span className="font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant">/ {plan.duration_days} يوماً</span>}
            </div>
            <ul className="space-y-sm flex-1 mb-lg">
              {(plan.features || []).map((f, i) => (
                <li key={i} className={`flex items-center gap-xs font-body-sm text-body-sm ${f.included ? 'text-text-primary dark:text-on-surface' : 'text-text-muted dark:text-on-surface-variant opacity-60'}`}>
                  <Icon name={f.included ? 'check_circle' : 'cancel'} className={`text-[20px] ${f.included ? 'text-verification-blue dark:text-blue-400' : ''}`} />
                  {f.text}
                </li>
              ))}
            </ul>
            {onSelect && !free ? (
              <button type="button" disabled={busy} onClick={() => onSelect(plan)} className={btnClass}>{label}</button>
            ) : (
              <Link to={free ? (freeTo ?? ctaTo) : ctaTo} className={btnClass}>{label}</Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
