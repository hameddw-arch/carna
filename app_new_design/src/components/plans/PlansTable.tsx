import { COUNT, formatCount } from '../../lib/format';
import { Link } from 'react-router-dom';
import type { Plan } from '../../lib/queries/index';
import { usePlans } from '../../hooks/usePlans';
import { formatPlanPrice } from '../../lib/planUtils';
import Icon from '../Icon';
import { BTN_OUTLINE, BTN_PRIMARY } from '../ui/styles';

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
        <button type="button" onClick={retry} className={BTN_OUTLINE}>إعادة المحاولة</button>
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
        const free = plan.price_syp === 0;
        const btnClass = `mt-auto w-full ${plan.is_highlighted ? BTN_PRIMARY : BTN_OUTLINE}`;
        const label = free ? (isCurrent ? 'باقتك الحالية' : 'ابدأ مجاناً') : isCurrent ? 'تجديد الباقة' : 'اشترك الآن';

        return (
          <div
            key={plan.id}
            className={`bg-surface-white rounded-xl p-md flex flex-col text-start ${
              plan.is_highlighted ? 'border-2 border-accent-yellow' : 'border border-border-light'
            }`}
          >
            <div className="flex items-center justify-between gap-sm mb-xs">
              <h3 className="text-[20px] leading-8 font-bold text-text-primary">{plan.name_ar}</h3>
              {isCurrent && !free && <span className="text-body-sm font-bold text-on-surface-variant shrink-0">باقتك الحالية</span>}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-xs mb-md">
              <span className="text-[28px] leading-9 font-bold text-text-primary tabular-nums">{formatPlanPrice(plan)}</span>
              {!free && <span className="font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant">/ {formatCount(plan.duration_days, COUNT.day)}</span>}
            </div>
            <ul className="space-y-sm flex-1 mb-lg">
              {(plan.features || []).map((f, i) => (
                <li key={i} className={`flex items-start gap-xs text-body-md ${f.included ? 'text-text-primary dark:text-on-surface' : 'text-text-muted dark:text-on-surface-variant'}`}>
                  <Icon name={f.included ? 'check' : 'close'} label={f.included ? undefined : 'غير متاح'} className="text-[20px] mt-0.5 shrink-0" />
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
