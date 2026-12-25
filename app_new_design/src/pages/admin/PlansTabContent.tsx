import { COUNT, formatCount } from '../../lib/format';
import { useEffect, useState } from 'react';
import { adminUpdatePlan, fetchAllPlansForAdmin, type Plan } from '../../lib/queries/index';
import { formatPlanPrice } from '../../lib/planUtils';
import Icon from '../../components/Icon';
import { PromotionPricesEditor } from './PromotionPricesEditor';

const AUDIENCE_LABELS: Record<Plan['audience'], string> = {
  workshop: 'الورشات',
  dealer: 'المعارض',
  rental_office: 'مكاتب التأجير',
};

interface Draft { price: string; days: string }

const inputClass = 'w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface';

/** Admin «الأسعار» tab: plan prices and durations, then promotion prices (P2-06). The RPCs check is_admin() and the values. */
export function PlansTabContent({ onAddLog }: { onAddLog: (action: string, type: string, color: string, icon: string) => void }) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    fetchAllPlansForAdmin()
      .then(rows => {
        setPlans(rows);
        setDrafts(Object.fromEntries(rows.map(p => [p.id, { price: String(p.price_syp), days: String(p.duration_days) }])));
      })
      .catch(() => setLoadError(true));
  }, []);

  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  async function save(plan: Plan) {
    const d = drafts[plan.id];
    const price = Number(d.price);
    const days = Number(d.days);
    if (d.price.trim() === '' || !Number.isInteger(price) || price < 0) return alert('أدخل سعراً صحيحاً بالليرة (صفر للباقة المجانية)');
    if (!Number.isInteger(days) || days < 1 || days > 3650) return alert('أدخل مدة بين 1 و3650 يوماً');
    if (price === plan.price_syp && days === plan.duration_days) return;
    setSavingId(plan.id);
    try {
      const res = await adminUpdatePlan(plan.id, price, days);
      const updated = { ...plan, price_syp: Number(res.price_syp), duration_days: res.duration_days };
      setPlans(prev => prev?.map(p => (p.id === plan.id ? updated : p)) ?? prev);
      onAddLog(`تعديل باقة ${plan.name_ar}: ${formatPlanPrice(updated)} لمدة ${formatCount(days, COUNT.day, true)}`, 'edit', 'blue', 'sell');
    } catch (err) {
      console.error('admin_update_plan failed:', err);
      alert('تعذّر حفظ الباقة');
    } finally {
      setSavingId(null);
    }
  }

  if (loadError) return <p className="text-error">تعذّر تحميل الباقات.</p>;
  if (!plans) return <p className="text-text-muted">جارٍ التحميل…</p>;

  const groups = (Object.keys(AUDIENCE_LABELS) as Plan['audience'][])
    .map(a => [a, plans.filter(p => p.audience === a)] as const)
    .filter(([, list]) => list.length > 0);

  return (
    <div className="flex flex-col gap-lg">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">أسعار الباقات</h2>
        <p className="text-body-sm text-text-muted mt-xs">الأسعار بالليرة السورية الجديدة. تُطبَّق على عمليات الشراء الجديدة فقط؛ الاشتراكات القائمة لا تتغيّر.</p>
      </div>
      {groups.map(([audience, list]) => (
        <section key={audience} aria-labelledby={`plans-${audience}`} className="bg-surface-container-lowest border border-border-light rounded-xl p-md">
          <h3 id={`plans-${audience}`} className="font-label-lg text-label-lg font-bold text-on-surface mb-sm">{AUDIENCE_LABELS[audience]}</h3>
          <ul className="flex flex-col gap-sm">
            {list.map(plan => {
              const d = drafts[plan.id];
              return (
                <li key={plan.id} className="grid grid-cols-2 sm:grid-cols-[1fr_10rem_7rem_auto] gap-sm items-end border-t border-border-light pt-sm first:border-t-0 first:pt-0">
                  <div className="col-span-2 sm:col-span-1">
                    <p className="font-bold text-on-surface">{plan.name_ar}</p>
                    <p className="text-body-sm text-text-muted"><bdi>{plan.code}</bdi> · {formatPlanPrice(plan)}</p>
                  </div>
                  <label className="flex flex-col gap-base text-body-sm text-text-muted">
                    السعر (ل.س)
                    <input type="number" inputMode="numeric" min={0} step={1} dir="ltr" value={d?.price ?? ''}
                      onChange={e => setDraft(plan.id, { price: e.target.value })} className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-base text-body-sm text-text-muted">
                    المدة (يوم)
                    <input type="number" inputMode="numeric" min={1} max={3650} step={1} dir="ltr" value={d?.days ?? ''}
                      onChange={e => setDraft(plan.id, { days: e.target.value })} className={inputClass} />
                  </label>
                  <button onClick={() => save(plan)} disabled={savingId === plan.id}
                    className="col-span-2 sm:col-span-1 flex items-center justify-center gap-xs bg-primary-container text-on-primary-container px-md py-2 rounded font-bold text-sm min-h-[44px] disabled:opacity-50">
                    <Icon name="save" className="text-[18px]" />
                    حفظ
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <PromotionPricesEditor onAddLog={onAddLog} />
    </div>
  );
}
