import { useCallback, useEffect, useState } from 'react';
import { fetchAdInquiries, updateAdInquiry, type AdInquiry, type AdInquiryStatus } from '../../lib/queries/adInquiries';
import { toLocalPhone, whatsappLink } from '../../lib/phone';
import Icon from '../../components/Icon';

const TYPE_LABELS: Record<string, string> = {
  bump: 'رفع للأعلى', urgent: 'شارة مستعجل', pinned: 'تثبيت مميز',
  home_banner: 'بانر الرئيسية', targeted_banner: 'بانر موجّه', native: 'إعلان ضمن النتائج',
  inspection_priority: 'أولوية الفحص', seasonal_featured: 'ظهور موسمي',
};

const STATUS: Record<AdInquiryStatus, { label: string; cls: string }> = {
  new: { label: 'جديد', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  contacted: { label: 'تم التواصل', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
  closed: { label: 'مغلق', cls: 'bg-surface-container text-text-muted' },
};

const FILTERS: { v: AdInquiryStatus | null; l: string }[] = [
  { v: 'new', l: 'جديدة' }, { v: 'contacted', l: 'تم التواصل' }, { v: null, l: 'الكل' },
];

const fmtDate = (iso: string) => new Date(iso).toLocaleString('ar-SY-u-nu-latn', {
  timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});

/** P2-07: messages from /advertise. Status and note change through admin_update_ad_inquiry (admin only). */
export function AdInquiriesTabContent({ onAddLog, onNewCount }: {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
  onNewCount?: (n: number) => void;
}) {
  const [filter, setFilter] = useState<AdInquiryStatus | null>('new');
  const [rows, setRows] = useState<AdInquiry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoadError(false);
    fetchAdInquiries(filter)
      .then(list => {
        setRows(list);
        if (filter === 'new') onNewCount?.(list.length);
      })
      .catch(() => setLoadError(true));
  }, [filter, onNewCount]);

  useEffect(() => { load(); }, [load]);

  async function setStatus(r: AdInquiry, status: AdInquiryStatus) {
    setBusyId(r.id);
    try {
      await updateAdInquiry(r.id, status, notes[r.id] ?? r.admin_note ?? '');
      onAddLog(`طلب إعلان من ${r.name}: ${STATUS[status].label}`, 'update', 'blue', 'campaign');
      load();
    } catch (err) {
      console.error('admin_update_ad_inquiry failed:', err);
      alert('تعذّر حفظ التغيير');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-wrap items-end justify-between gap-sm">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">طلبات «أعلن معنا»</h2>
          <p className="text-body-sm text-text-muted mt-xs">رسائل من صفحة «أعلن معنا». تواصل مع المرسل ثم غيّر الحالة؛ الملاحظة لا يراها إلا المشرفون.</p>
        </div>
        <div role="tablist" aria-label="عرض الطلبات" className="inline-flex rounded-lg border border-border-light overflow-hidden">
          {FILTERS.map(o => (
            <button key={o.l} role="tab" aria-selected={filter === o.v} onClick={() => { setRows(null); setFilter(o.v); }}
              className={`px-md py-2 text-body-sm min-h-[44px] ${filter === o.v ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface text-text-muted'}`}>
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {loadError ? <p className="text-error">تعذّر تحميل الطلبات.</p>
        : !rows ? <p className="text-text-muted">جارٍ التحميل…</p>
        : rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">
            {filter === 'new' ? 'لا توجد طلبات جديدة.' : 'لا توجد طلبات.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {rows.map(r => {
              const st = STATUS[r.status];
              const wa = whatsappLink(r.phone);
              const local = toLocalPhone(r.phone);
              return (
                <li key={r.id} data-testid="admin-ad-inquiry" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm min-w-0">
                  <div className="flex flex-wrap items-center gap-xs">
                    <span className="font-bold text-on-surface break-words min-w-0">{r.name}</span>
                    {r.business && <span className="text-body-sm text-text-muted break-words min-w-0">— {r.business}</span>}
                    <span className={`text-label-sm px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    <span className="text-body-sm text-text-muted ms-auto">{fmtDate(r.created_at)}</span>
                  </div>
                  {r.ad_type && <p className="text-body-sm text-text-muted">النوع: <span className="text-on-surface">{TYPE_LABELS[r.ad_type] ?? r.ad_type}</span></p>}
                  <p className="text-body-md text-on-surface whitespace-pre-line break-words">{r.message}</p>
                  <div className="flex flex-wrap gap-xs">
                    <a href={`tel:${r.phone}`} className="inline-flex items-center gap-xs min-h-[44px] px-md rounded border border-border-light text-on-surface text-sm">
                      <Icon name="call" className="text-[18px]" /> <span dir="ltr">{local}</span>
                    </a>
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-xs min-h-[44px] px-md rounded border border-border-light text-on-surface text-sm">
                        <Icon name="chat" className="text-[18px]" /> واتساب
                      </a>
                    )}
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="text-body-sm text-text-muted">ملاحظة داخلية</span>
                    <textarea rows={2} maxLength={500} value={notes[r.id] ?? r.admin_note ?? ''}
                      onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))}
                      className="w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                  </label>
                  <div className="flex flex-wrap gap-xs">
                    {(['new', 'contacted', 'closed'] as AdInquiryStatus[]).map(s => (
                      <button key={s} onClick={() => setStatus(r, s)} disabled={busyId === r.id}
                        aria-pressed={r.status === s}
                        className={`flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold disabled:opacity-50 ${r.status === s ? 'bg-primary-container text-on-primary-container' : 'border border-border-light text-on-surface'}`}>
                        {r.status === s ? STATUS[s].label : s === 'new' ? 'إعادة إلى جديد' : s === 'contacted' ? 'تم التواصل' : 'إغلاق'}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
