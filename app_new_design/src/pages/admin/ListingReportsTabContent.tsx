import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { closeListingReport, fetchListingReports, reasonLabel, type ListingReport, type ReportStatus } from '../../lib/queries/listingReports';
import { updateListingStatus } from '../../lib/queries/index';
import Icon from '../../components/Icon';

const STATUS: Record<ReportStatus, { label: string; cls: string }> = {
  open: { label: 'مفتوح', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  resolved: { label: 'تمت المعالجة', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  dismissed: { label: 'مرفوض', cls: 'bg-surface-container text-text-muted' },
};

const FILTERS: { v: ReportStatus | null; l: string }[] = [
  { v: 'open', l: 'مفتوحة' }, { v: 'resolved', l: 'تمت المعالجة' }, { v: null, l: 'الكل' },
];

const LISTING_STATUS: Record<string, string> = {
  active: 'معروض', pending: 'بانتظار المراجعة', expired: 'مخفي', sold: 'مباع', rejected: 'مرفوض',
};

const fmtDate = (iso: string) => new Date(iso).toLocaleString('ar-SY-u-nu-latn', {
  timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});

/** «تبليغ عن الإعلان» (migration 44). The reporter's identity is not shown here on purpose. */
export function ListingReportsTabContent({ onAddLog, onOpenCount }: {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
  onOpenCount?: (n: number) => void;
}) {
  const [filter, setFilter] = useState<ReportStatus | null>('open');
  const [rows, setRows] = useState<ListingReport[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoadError(false);
    fetchListingReports(filter)
      .then(list => {
        setRows(list);
        if (filter === 'open') onOpenCount?.(list.length);
      })
      .catch(() => setLoadError(true));
  }, [filter, onOpenCount]);

  useEffect(() => { load(); }, [load]);

  const titleOf = (r: ListingReport) => r.listings?.title || [r.listings?.make, r.listings?.model].filter(Boolean).join(' ') || 'إعلان';

  async function close(r: ListingReport, status: 'resolved' | 'dismissed') {
    setBusyId(r.id);
    try {
      await closeListingReport(r.id, status, notes[r.id] ?? '');
      onAddLog(`بلاغ عن «${titleOf(r)}»: ${STATUS[status].label}`, 'update', status === 'resolved' ? 'green' : 'blue', 'report');
      load();
    } catch (err) {
      console.error('admin_update_listing_report failed:', err);
      alert('تعذّر حفظ التغيير');
    } finally {
      setBusyId(null);
    }
  }

  async function hideListing(r: ListingReport) {
    if (!r.listings || !window.confirm(`إخفاء «${titleOf(r)}» من الموقع؟ يمكن إظهاره لاحقاً من لوحة القيادة.`)) return;
    setBusyId(r.id);
    try {
      await updateListingStatus(r.listing_id, 'expired');
      onAddLog(`إخفاء إعلان بعد بلاغ: ${titleOf(r)}`, 'edit', 'red', 'visibility_off');
      load();
    } catch (err) {
      console.error('hide listing failed:', err);
      alert('تعذّر إخفاء الإعلان');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-wrap items-end justify-between gap-sm">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">بلاغات الإعلانات</h2>
          <p className="text-body-sm text-text-muted mt-xs">بلاغات المستخدمين عن الإعلانات. افتح الإعلان وتحقق، ثم أخفِه إن لزم وأغلق البلاغ. الملاحظة لا يراها إلا المشرفون.</p>
        </div>
        <div role="tablist" aria-label="عرض البلاغات" className="inline-flex rounded-lg border border-border-light overflow-hidden">
          {FILTERS.map(o => (
            <button key={o.l} role="tab" aria-selected={filter === o.v} onClick={() => { setRows(null); setFilter(o.v); }}
              className={`px-md py-2 text-body-sm min-h-[44px] ${filter === o.v ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface text-text-muted'}`}>
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {loadError ? <p className="text-error">تعذّر تحميل البلاغات.</p>
        : !rows ? <p className="text-text-muted">جارٍ التحميل…</p>
        : rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">
            {filter === 'open' ? 'لا توجد بلاغات مفتوحة.' : 'لا توجد بلاغات.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {rows.map(r => {
              const st = STATUS[r.status];
              const live = r.listings?.status === 'active';
              return (
                <li key={r.id} data-testid="admin-listing-report" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm min-w-0">
                  <div className="flex flex-wrap items-center gap-xs">
                    <span className="font-bold text-on-surface break-words min-w-0">{reasonLabel(r.reason)}</span>
                    <span className={`text-label-sm px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    <span className="text-body-sm text-text-muted ms-auto">{fmtDate(r.created_at)}</span>
                  </div>
                  <p className="text-body-sm text-text-muted break-words">
                    الإعلان:{' '}
                    {r.listings ? (
                      <Link to={`/car/${r.listing_id}`} target="_blank" className="text-primary dark:text-primary-container underline">{titleOf(r)}</Link>
                    ) : 'محذوف'}
                    {r.listings && <span> · {LISTING_STATUS[r.listings.status] ?? r.listings.status}</span>}
                  </p>
                  {r.details && <p className="text-body-md text-on-surface whitespace-pre-line break-words">{r.details}</p>}
                  {r.status === 'open' ? (
                    <>
                      <label className="flex flex-col gap-1">
                        <span className="text-body-sm text-text-muted">ملاحظة داخلية</span>
                        <textarea rows={2} maxLength={500} value={notes[r.id] ?? ''}
                          onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))}
                          className="w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                      </label>
                      <div className="flex flex-wrap gap-xs">
                        {live && (
                          <button onClick={() => hideListing(r)} disabled={busyId === r.id}
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-error text-error disabled:opacity-50 whitespace-nowrap inline-flex items-center justify-center gap-xs">
                            <Icon name="visibility_off" className="text-[18px]" /> إخفاء الإعلان
                          </button>
                        )}
                        <button onClick={() => close(r, 'resolved')} disabled={busyId === r.id}
                          className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold bg-primary-container text-on-primary-container disabled:opacity-50">
                          تمت المعالجة
                        </button>
                        <button onClick={() => close(r, 'dismissed')} disabled={busyId === r.id}
                          className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-on-surface disabled:opacity-50">
                          رفض البلاغ
                        </button>
                      </div>
                    </>
                  ) : r.admin_note && (
                    <p className="text-body-sm text-text-muted break-words">ملاحظة: {r.admin_note}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
