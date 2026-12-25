import { useEffect, useState } from 'react';
import { fetchSystemSettings, updateSystemSetting } from '../../lib/queries/admin';
import Icon from '../../components/Icon';

// Admin editor for system_settings.payment_methods (the wallet top-up methods shown on
// /wallet and /plans). Writes go through the existing admin-only RLS policy on
// system_settings; useSiteSettings ignores entries without id, name and instructions,
// and entries marked hidden.
export interface AdminPaymentMethod {
  id: string;
  name: string;
  icon?: string;
  number?: string;
  instructions: string;
  hidden?: boolean;
}

const EMPTY_DRAFT = { name: '', icon: '', number: '', instructions: '' };
type Draft = typeof EMPTY_DRAFT;

const inputClass = 'w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface';

function clean(list: unknown): AdminPaymentMethod[] {
  if (!Array.isArray(list)) return [];
  return list.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string');
}

export function PaymentMethodsEditor({ onAddLog }: { onAddLog: (action: string, type: string, color: string, icon: string) => void }) {
  const [methods, setMethods] = useState<AdminPaymentMethod[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null); // 'new' for the add form
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSystemSettings()
      .then(rows => setMethods(clean(rows.find((r: any) => r.key === 'payment_methods')?.value)))
      .catch(() => setLoadError(true));
  }, []);

  async function persist(next: AdminPaymentMethod[], log: string) {
    setSaving(true);
    try {
      const row = await updateSystemSetting('payment_methods', next);
      if (!row) throw new Error('payment_methods row missing');
      setMethods(clean(row.value));
      onAddLog(log, 'edit', 'blue', 'account_balance_wallet');
      return true;
    } catch (err) {
      console.error('saving payment_methods failed:', err);
      alert('تعذّر حفظ طرق الشحن');
      return false;
    } finally {
      setSaving(false);
    }
  }

  function startEdit(m: AdminPaymentMethod | null) {
    setEditingId(m ? m.id : 'new');
    setDraft(m ? { name: m.name, icon: m.icon ?? '', number: m.number ?? '', instructions: m.instructions } : EMPTY_DRAFT);
  }

  async function saveDraft() {
    if (!methods) return;
    const name = draft.name.trim();
    const instructions = draft.instructions.trim();
    if (!name || !instructions) return alert('الاسم وتعليمات التحويل مطلوبة');
    const fields = {
      name,
      instructions,
      ...(draft.icon.trim() ? { icon: draft.icon.trim() } : {}),
      ...(draft.number.trim() ? { number: draft.number.trim() } : {}),
    };
    let next: AdminPaymentMethod[];
    if (editingId === 'new') {
      next = [...methods, { id: `pm_${Date.now().toString(36)}`, ...fields }];
    } else {
      next = methods.map(m => (m.id === editingId ? { id: m.id, ...(m.hidden ? { hidden: true } : {}), ...fields } : m));
    }
    const ok = await persist(next, `${editingId === 'new' ? 'إضافة' : 'تعديل'} طريقة شحن: ${name}`);
    if (ok) setEditingId(null);
  }

  async function toggleHidden(m: AdminPaymentMethod) {
    if (!methods) return;
    const next = methods.map(x => {
      if (x.id !== m.id) return x;
      const { hidden: _h, ...rest } = x;
      return m.hidden ? rest : { ...rest, hidden: true };
    });
    await persist(next, `${m.hidden ? 'إظهار' : 'إخفاء'} طريقة شحن: ${m.name}`);
  }

  async function move(index: number, delta: number) {
    if (!methods) return;
    const j = index + delta;
    if (j < 0 || j >= methods.length) return;
    const next = [...methods];
    [next[index], next[j]] = [next[j], next[index]];
    await persist(next, `ترتيب طرق الشحن`);
  }

  if (loadError) return <p className="text-error">تعذّر تحميل طرق الشحن.</p>;
  if (!methods) return <p className="text-text-muted">جارٍ التحميل…</p>;

  const form = (
    <div className="flex flex-col gap-sm bg-surface-container-low rounded-lg p-sm">
      <div className="grid grid-cols-[4.5rem_1fr] gap-sm">
        <label className="flex flex-col gap-base text-body-sm text-text-muted">
          رمز
          <input value={draft.icon} onChange={e => setDraft({ ...draft, icon: e.target.value })} maxLength={4} placeholder="💳" className={`${inputClass} text-center`} />
        </label>
        <label className="flex flex-col gap-base text-body-sm text-text-muted">
          الاسم
          <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} maxLength={60} placeholder="مثل: شام كاش" className={inputClass} />
        </label>
      </div>
      <label className="flex flex-col gap-base text-body-sm text-text-muted">
        رقم الحساب أو المحفظة (اختياري)
        <input value={draft.number} onChange={e => setDraft({ ...draft, number: e.target.value })} maxLength={60} dir="ltr" className={inputClass} />
      </label>
      <label className="flex flex-col gap-base text-body-sm text-text-muted">
        تعليمات التحويل (تظهر للمستخدم كما هي)
        <textarea value={draft.instructions} onChange={e => setDraft({ ...draft, instructions: e.target.value })} rows={4} maxLength={1000} className={inputClass} />
      </label>
      <div className="flex gap-sm">
        <button onClick={saveDraft} disabled={saving} className="flex items-center gap-xs bg-primary-container text-on-primary-container px-md py-2 rounded font-bold text-sm min-h-[44px] disabled:opacity-50">
          <Icon name="save" className="text-[18px]" />
          حفظ
        </button>
        <button onClick={() => setEditingId(null)} disabled={saving} className="px-md py-2 rounded border border-border-light text-sm min-h-[44px]">
          إلغاء
        </button>
      </div>
    </div>
  );

  return (
    <section aria-labelledby="payment-methods-heading" className="flex flex-col gap-sm">
      <div>
        <h2 id="payment-methods-heading" className="font-headline-md text-headline-md text-on-surface">طرق شحن المحفظة</h2>
        <p className="text-body-sm text-text-muted mt-xs">تظهر في صفحتي المحفظة والباقات. المستخدم يحوّل المبلغ بالليرة ثم يرسل طلب الشحن، والمشرف يوافق عليه من «الطلبات».</p>
      </div>
      <div className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm">
        {methods.length === 0 && editingId !== 'new' && (
          <p className="text-body-sm text-text-muted">لا توجد طرق شحن بعد، فالمستخدمون لا يستطيعون شحن المحفظة.</p>
        )}
        <ul className="flex flex-col gap-sm">
          {methods.map((m, i) => (
            <li key={m.id} className="border-t border-border-light pt-sm first:border-t-0 first:pt-0">
              {editingId === m.id ? form : (
                <div className="flex flex-wrap items-start gap-sm">
                  <span className="text-[22px] w-8 text-center" aria-hidden="true">{m.icon}</span>
                  <div className="flex-1 min-w-[10rem]">
                    <p className={`font-bold ${m.hidden ? 'text-text-muted line-through' : 'text-on-surface'}`}>
                      {m.name}{m.hidden && <span className="no-underline ms-xs text-body-sm font-normal">(مخفية)</span>}
                    </p>
                    {m.number && <p className="text-body-sm text-text-muted" dir="ltr">{m.number}</p>}
                    <p className="text-body-sm text-text-muted whitespace-pre-wrap line-clamp-2">{m.instructions}</p>
                  </div>
                  <div className="flex gap-xs">
                    <button onClick={() => move(i, -1)} disabled={saving || i === 0} aria-label={`نقل ${m.name} للأعلى`} className="p-2 rounded border border-border-light min-h-[44px] min-w-[44px] disabled:opacity-40"><Icon name="arrow_upward" className="text-[18px]" /></button>
                    <button onClick={() => move(i, 1)} disabled={saving || i === methods.length - 1} aria-label={`نقل ${m.name} للأسفل`} className="p-2 rounded border border-border-light min-h-[44px] min-w-[44px] disabled:opacity-40"><Icon name="arrow_downward" className="text-[18px]" /></button>
                    <button onClick={() => toggleHidden(m)} disabled={saving} aria-label={`${m.hidden ? 'إظهار' : 'إخفاء'} ${m.name}`} className="p-2 rounded border border-border-light min-h-[44px] min-w-[44px]"><Icon name={m.hidden ? 'visibility' : 'visibility_off'} className="text-[18px]" /></button>
                    <button onClick={() => startEdit(m)} disabled={saving || editingId !== null} aria-label={`تعديل ${m.name}`} className="p-2 rounded border border-border-light min-h-[44px] min-w-[44px]"><Icon name="edit" className="text-[18px]" /></button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {editingId === 'new' ? form : (
          <button onClick={() => startEdit(null)} disabled={editingId !== null} className="self-start flex items-center gap-xs text-primary font-bold text-sm min-h-[44px] disabled:opacity-50">
            <Icon name="add" className="text-[18px]" />
            إضافة طريقة شحن
          </button>
        )}
      </div>
    </section>
  );
}
