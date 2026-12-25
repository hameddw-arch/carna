import { COUNT, formatCount } from '../../lib/format';
import { useEffect, useState } from 'react';
import { adminUpdatePromotionPrice, fetchAllPromotionPricesForAdmin } from '../../lib/queries/index';
import Icon from '../../components/Icon';

type Row = Awaited<ReturnType<typeof fetchAllPromotionPricesForAdmin>>[number];
interface Draft { price: string; days: string; active: boolean }

const inputClass = 'w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface';

/** P2-06: promotion prices (SYP). admin_update_promotion_price checks is_admin(), the price and that «bump» has no duration. */
export function PromotionPricesEditor({ onAddLog }: { onAddLog: (action: string, type: string, color: string, icon: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savingType, setSavingType] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    fetchAllPromotionPricesForAdmin()
      .then(list => {
        setRows(list);
        setDrafts(Object.fromEntries(list.map(r => [r.type, { price: String(r.price_syp), days: String(r.duration_days), active: r.is_active }])));
      })
      .catch(() => setLoadError(true));
  }, []);

  const setDraft = (type: string, patch: Partial<Draft>) => setDrafts(prev => ({ ...prev, [type]: { ...prev[type], ...patch } }));

  async function save(row: Row) {
    const d = drafts[row.type];
    const price = Number(d.price);
    const days = row.type === 'bump' ? 0 : Number(d.days);
    if (d.price.trim() === '' || !Number.isInteger(price) || price < 0) return alert('أدخل سعراً صحيحاً بالليرة');
    if (row.type !== 'bump' && (!Number.isInteger(days) || days < 1 || days > 365)) return alert('أدخل مدة بين 1 و365 يوماً');
    if (price === row.price_syp && days === row.duration_days && d.active === row.is_active) return;
    setSavingType(row.type);
    try {
      const res = await adminUpdatePromotionPrice(row.type, price, days, d.active);
      const updated = { ...row, price_syp: Number(res.price_syp), duration_days: res.duration_days, is_active: res.is_active };
      setRows(prev => prev?.map(r => (r.type === row.type ? updated : r)) ?? prev);
      onAddLog(`تعديل سعر ${row.name_ar}: ${price.toLocaleString('en-US')} ل.س${days ? ` لمدة ${formatCount(days, COUNT.day, true)}` : ''}${d.active ? '' : ' (معطّل)'}`, 'edit', 'blue', 'campaign');
    } catch (err) {
      console.error('admin_update_promotion_price failed:', err);
      alert('تعذّر حفظ السعر');
    } finally {
      setSavingType(null);
    }
  }

  return (
    <section aria-labelledby="promo-prices" className="bg-surface-container-lowest border border-border-light rounded-xl p-md">
      <h3 id="promo-prices" className="font-label-lg text-label-lg font-bold text-on-surface">أسعار الترويج والإعلانات</h3>
      <p className="text-body-sm text-text-muted mt-xs mb-sm">«الرفع» يُشترى مرة واحدة بلا مدة. النوع المعطّل لا يظهر للمستخدمين ولا يمكن شراؤه أو تجديده.</p>
      {loadError ? <p className="text-error">تعذّر تحميل الأسعار.</p>
        : !rows ? <p className="text-text-muted">جارٍ التحميل…</p>
        : (
          <ul className="flex flex-col gap-sm">
            {rows.map(row => {
              const d = drafts[row.type];
              return (
                <li key={row.type} data-testid="promo-price-row" className="grid grid-cols-2 sm:grid-cols-[1fr_9rem_6rem_auto_auto] gap-sm items-end border-t border-border-light pt-sm first:border-t-0 first:pt-0">
                  <div className="col-span-2 sm:col-span-1 min-w-0">
                    <p className="font-bold text-on-surface">{row.name_ar}</p>
                    <p className="text-body-sm text-text-muted" dir="ltr">{row.type}</p>
                  </div>
                  <label className="flex flex-col gap-base text-body-sm text-text-muted">
                    السعر (ل.س)
                    <input type="number" inputMode="numeric" min={0} step={1} dir="ltr" value={d?.price ?? ''}
                      onChange={e => setDraft(row.type, { price: e.target.value })} className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-base text-body-sm text-text-muted">
                    المدة (يوم)
                    <input type="number" inputMode="numeric" min={1} max={365} step={1} dir="ltr"
                      value={row.type === 'bump' ? '' : d?.days ?? ''} disabled={row.type === 'bump'}
                      placeholder={row.type === 'bump' ? '—' : undefined}
                      onChange={e => setDraft(row.type, { days: e.target.value })} className={`${inputClass} disabled:opacity-50`} />
                  </label>
                  <label className="flex items-center gap-xs text-body-sm text-on-surface min-h-[44px]">
                    <input type="checkbox" checked={d?.active ?? false} onChange={e => setDraft(row.type, { active: e.target.checked })} className="w-5 h-5" />
                    مفعّل
                  </label>
                  <button onClick={() => save(row)} disabled={savingType === row.type}
                    className="flex items-center justify-center gap-xs bg-primary-container text-on-primary-container px-md py-2 rounded font-bold text-sm min-h-[44px] disabled:opacity-50">
                    <Icon name="save" className="text-[18px]" />
                    حفظ
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
