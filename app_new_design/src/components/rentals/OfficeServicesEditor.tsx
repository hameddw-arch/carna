import { useState } from 'react';
import { ALL_SERVICES, SERVICE_LABELS, setOfficeServices, type OfficeServiceRow, type RentalService } from '../../lib/queries/rentals';

const inputCls = 'w-full bg-surface border border-border-light rounded-lg p-sm min-h-11 font-body-md text-body-md focus:border-accent-yellow outline-none';

export default function OfficeServicesEditor({ officeId, initial, onSaved }: {
  officeId: string;
  initial: OfficeServiceRow[];
  onSaved: (rows: OfficeServiceRow[]) => void;
}) {
  const [picked, setPicked] = useState<Map<RentalService, string>>(() => new Map(initial.map(r => [r.service, r.price_note ?? ''])));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const toggle = (s: RentalService, on: boolean) => setPicked(prev => {
    const next = new Map(prev);
    if (on) next.set(s, next.get(s) ?? ''); else next.delete(s);
    return next;
  });

  async function save() {
    setBusy(true);
    setMsg(null);
    const rows = [...picked].map(([service, note]) => ({ service, price_note: note.trim().slice(0, 200) || null }));
    try {
      await setOfficeServices(officeId, rows);
      onSaved(rows.map(r => ({ ...r, office_id: officeId })));
      setMsg({ ok: true, text: 'تم حفظ الخدمات.' });
    } catch (err) {
      console.error('services save failed:', err);
      setMsg({ ok: false, text: 'تعذّر حفظ الخدمات.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-sm">
      {ALL_SERVICES.map(s => (
        <div key={s} className="flex flex-col sm:flex-row sm:items-center gap-xs">
          <label className="flex items-center gap-xs min-h-11 sm:w-56 shrink-0">
            <input type="checkbox" checked={picked.has(s)} onChange={e => toggle(s, e.target.checked)} className="w-5 h-5 accent-accent-yellow" />
            {SERVICE_LABELS[s]}
          </label>
          {picked.has(s) && (
            <input aria-label={`ملاحظة السعر: ${SERVICE_LABELS[s]}`} maxLength={200} placeholder="ملاحظة عن السعر (اختياري)"
              value={picked.get(s) ?? ''} onChange={e => setPicked(prev => new Map(prev).set(s, e.target.value))} className={inputCls} />
          )}
        </div>
      ))}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`font-body-sm text-body-sm ${msg.ok ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>{msg.text}</p>}
      <button type="button" onClick={save} disabled={busy} className="min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-60">{busy ? 'جارٍ الحفظ…' : 'حفظ الخدمات'}</button>
    </div>
  );
}
