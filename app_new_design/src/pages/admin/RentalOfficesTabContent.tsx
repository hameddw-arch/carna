import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import ReceiptButton from '../../components/ReceiptButton';
import { STATUS_INFO } from '../../components/rentals/rentalLabels';
import { fetchRentalOfficesForAdmin, adminReviewRentalOffice, adminSetRentalOfficeVerified, type OfficeStatus, type RentalOffice } from '../../lib/queries/rentals';
import { toLocalPhone } from '../../lib/phone';

type Row = RentalOffice & { license_key: string | null };

const FILTERS: { v: OfficeStatus | null; l: string }[] = [
  { v: 'pending', l: 'بانتظار المراجعة' }, { v: 'approved', l: 'مقبولة' }, { v: 'suspended', l: 'موقوفة' }, { v: null, l: 'الكل' },
];

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', year: 'numeric' });

/** P3-02: review rental offices. Every change goes through an admin-only RPC (migration 38). */
export function RentalOfficesTabContent({ onAddLog }: {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}) {
  const [filter, setFilter] = useState<OfficeStatus | null>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoadError(false);
    fetchRentalOfficesForAdmin(filter).then(setRows).catch(() => setLoadError(true));
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function review(r: Row, action: 'approve' | 'reject' | 'suspend') {
    const reason = (reasons[r.id] ?? '').trim();
    if (action !== 'approve' && !reason) {
      alert('اكتب السبب أولاً، سيصل لصاحب المكتب.');
      return;
    }
    setBusyId(r.id);
    try {
      await adminReviewRentalOffice(r.id, action, reason || undefined);
      const label = action === 'approve' ? 'قبول' : action === 'reject' ? 'رفض' : 'إيقاف';
      onAddLog(`${label} مكتب التأجير ${r.name}`, 'update', action === 'approve' ? 'green' : 'red', 'directions_car');
      setReasons(x => ({ ...x, [r.id]: '' }));
      load();
    } catch (err) {
      console.error('admin_review_rental_office failed:', err);
      alert('تعذّر حفظ القرار');
    } finally {
      setBusyId(null);
    }
  }

  async function verify(r: Row) {
    setBusyId(r.id);
    try {
      await adminSetRentalOfficeVerified(r.id, !r.verified);
      onAddLog(`${r.verified ? 'إلغاء توثيق' : 'توثيق'} مكتب التأجير ${r.name}`, 'update', 'blue', 'verified');
      load();
    } catch (err) {
      console.error('admin_set_rental_office_verified failed:', err);
      alert('تعذّر تغيير التوثيق');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-wrap items-end justify-between gap-sm">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">مكاتب التأجير</h2>
          <p className="text-body-sm text-text-muted mt-xs">راجع الرخصة والبيانات قبل القبول. الرفض والإيقاف يحتاجان سبباً يصل لصاحب المكتب.</p>
        </div>
        <div role="tablist" aria-label="عرض المكاتب" className="inline-flex flex-wrap rounded-lg border border-border-light overflow-hidden">
          {FILTERS.map(o => (
            <button key={o.l} role="tab" aria-selected={filter === o.v} onClick={() => { setRows(null); setFilter(o.v); }}
              className={`px-md py-2 text-body-sm min-h-[44px] ${filter === o.v ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface text-text-muted'}`}>
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {loadError ? <p className="text-error">تعذّر تحميل المكاتب.</p>
        : !rows ? <p className="text-text-muted">جارٍ التحميل…</p>
        : rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">لا توجد مكاتب في هذا القسم.</p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {rows.map(r => (
              <li key={r.id} data-testid="admin-rental-office" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm min-w-0">
                <div className="flex flex-wrap items-center gap-xs">
                  <span className="font-bold text-on-surface break-words min-w-0">{r.name}</span>
                  {r.verified && <Icon name="verified" className="text-primary text-[18px]" label="موثّق" />}
                  <span className={`text-label-sm px-2 py-0.5 rounded-full ${STATUS_INFO[r.status].cls}`}>{STATUS_INFO[r.status].label}</span>
                  <span className="text-body-sm text-text-muted ms-auto">{fmtDate(r.created_at)}</span>
                </div>
                <p className="text-body-sm text-text-muted break-words">
                  {r.governorate}{r.address ? ` — ${r.address}` : ''} · <span dir="ltr">{toLocalPhone(r.phone)}</span>
                  {r.license_number ? ` · رخصة رقم ${r.license_number}` : ''}
                </p>
                {r.reject_reason && <p className="text-body-sm text-error">آخر سبب: {r.reject_reason}</p>}
                <div className="flex flex-wrap items-center gap-md">
                  {r.license_key
                    ? <ReceiptButton receiptKey={r.license_key} label="عرض الرخصة" title="رخصة المكتب" errorLabel="تعذّر فتح الرخصة، أعد المحاولة" className="text-sm font-bold min-h-[44px]" />
                    : <span className="text-body-sm text-error">لم تُرفع رخصة</span>}
                  {r.status === 'approved' && <Link to={`/rent/office/${r.slug}`} className="text-primary text-sm font-bold hover:underline min-h-[44px] inline-flex items-center">صفحة المكتب</Link>}
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-body-sm text-text-muted">سبب الرفض أو الإيقاف</span>
                  <textarea rows={2} maxLength={500} value={reasons[r.id] ?? ''} onChange={e => setReasons(x => ({ ...x, [r.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                </label>
                <div className="flex flex-wrap gap-xs">
                  {r.status !== 'approved' && (
                    <button onClick={() => review(r, 'approve')} disabled={busyId === r.id} className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold bg-primary-container text-on-primary-container disabled:opacity-50">قبول</button>
                  )}
                  {r.status === 'pending' && (
                    <button onClick={() => review(r, 'reject')} disabled={busyId === r.id} className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-on-surface disabled:opacity-50">رفض</button>
                  )}
                  {r.status !== 'suspended' && (
                    <button onClick={() => review(r, 'suspend')} disabled={busyId === r.id} className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-error disabled:opacity-50">إيقاف</button>
                  )}
                  <button onClick={() => verify(r)} disabled={busyId === r.id} aria-pressed={r.verified} className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-on-surface disabled:opacity-50">
                    {r.verified ? 'إلغاء التوثيق' : 'توثيق'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
