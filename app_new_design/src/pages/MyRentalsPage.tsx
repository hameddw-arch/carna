import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import SEO from '../components/SEO';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchMyRentalRequests, setRentalRequestStatus, createRentalReview, rentalErrorMessage, type MyRentalRequest,
} from '../lib/queries/rentals';
import { formatSyp } from '../lib/format';

// P3-03: the customer's rental requests. Status changes and reviews are checked by the database.

const STATUS: Record<MyRentalRequest['status'], { label: string; cls: string }> = {
  sent: { label: 'بانتظار المكتب', cls: 'bg-surface-container' },
  confirmed: { label: 'مؤكد', cls: 'bg-accent-yellow/20' },
  cancelled: { label: 'ملغى', cls: 'bg-surface-container text-text-muted dark:text-on-surface-variant' },
  completed: { label: 'مكتمل', cls: 'bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200' },
};

function ReviewForm({ requestId, onDone }: { requestId: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) { setError('اختر عدد النجوم.'); return; }
    setBusy(true);
    setError(null);
    try {
      await createRentalReview(requestId, rating, comment);
      onDone();
    } catch (err) {
      setError(rentalErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-sm border-t border-border-light pt-sm">
      <fieldset>
        <legend className="font-label-md text-label-md mb-1">تقييمك للمكتب</legend>
        <div className="flex gap-1" dir="ltr">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} من 5`} aria-pressed={rating === n}
              className="w-11 h-11 inline-flex items-center justify-center">
              <Icon name="star" className={n <= rating ? 'text-accent-yellow' : 'text-text-muted dark:text-on-surface-variant'} fill={n <= rating} />
            </button>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`rv-${requestId}`} className="sr-only">تعليق</label>
      <textarea id={`rv-${requestId}`} rows={2} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)}
        placeholder="تعليق (اختياري)" className="w-full mt-xs px-sm py-xs rounded-lg border border-border-light bg-surface-white dark:bg-surface-container font-body-md text-body-md" />
      {error && <p role="alert" className="text-error font-body-sm text-body-sm mt-xs">{error}</p>}
      <button type="submit" disabled={busy} className="mt-xs min-h-11 px-md rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-60">
        {busy ? 'جارٍ الإرسال…' : 'أرسل التقييم'}
      </button>
    </form>
  );
}

export default function MyRentalsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<MyRentalRequest[] | undefined>(undefined);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setError(false);
    try {
      setRows(await fetchMyRentalRequests(user.id));
    } catch (err) {
      console.error('my rentals load failed:', err);
      setError(true);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  async function cancel(r: MyRentalRequest) {
    if (!window.confirm('إلغاء طلب الحجز؟ سيصل إشعار للمكتب.')) return;
    setBusyId(r.id);
    setNotice(null);
    try {
      await setRentalRequestStatus(r.id, 'cancelled');
      setRows(rs => rs?.map(x => x.id === r.id ? { ...x, status: 'cancelled' } : x));
    } catch (err) {
      setNotice(rentalErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <DashboardLayout>
      <SEO title="حجوزاتي" description="طلبات استئجار السيارات التي أرسلتها عبر كارنا." url="/dashboard/rentals" />
      <main className="flex-1 py-lg px-md lg:px-xl w-full">
        <header className="mb-lg">
          <h1 className="font-headline-md text-headline-md font-bold">حجوزاتي</h1>
          <p className="text-body-md text-text-muted dark:text-on-surface-variant mt-base">طلبات الإيجار التي أرسلتها للمكاتب.</p>
        </header>

        {notice && <p role="alert" className="mb-md p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">{notice}</p>}

        {error ? <LoadError onRetry={load} /> : rows === undefined ? (
          <div className="h-48 bg-surface-container rounded-xl animate-pulse" aria-busy="true" />
        ) : rows.length === 0 ? (
          <div className="bg-surface-white border border-border-light rounded-xl p-lg text-center">
            <p className="text-text-muted dark:text-on-surface-variant mb-sm">لم ترسل أي طلب حجز بعد.</p>
            <Link to="/rent" className="inline-flex min-h-11 items-center gap-xs px-md rounded-lg bg-accent-yellow text-black font-bold">
              <Icon name="directions_car" /> تصفّح سيارات الإيجار
            </Link>
          </div>
        ) : (
          <ul className="space-y-sm">
            {rows.map(r => {
              const st = STATUS[r.status];
              const office = r.car?.office ?? null;
              return (
                <li key={r.id} className="bg-surface-white border border-border-light rounded-xl p-md">
                  <div className="flex flex-wrap justify-between gap-xs">
                    {r.car ? (
                      <Link to={`/rent/car/${r.car.id}`} className="font-bold hover:underline">{r.car.make} {r.car.model}{r.car.year ? ` ${r.car.year}` : ''}</Link>
                    ) : <span className="font-bold">—</span>}
                    <span className={`px-sm rounded-full font-body-sm text-body-sm ${st.cls}`}>{st.label}</span>
                  </div>
                  {office && <p className="font-body-sm text-body-sm"><Link to={`/rent/office/${office.slug}`} className="hover:underline">{office.name}</Link> · {office.governorate}</p>}
                  <p className="font-body-sm text-body-sm">من {r.pickup_date} إلى {r.return_date} · {r.with_driver ? 'مع سائق' : 'بدون سائق'}</p>
                  {r.estimated_total !== null && <p className="font-body-sm text-body-sm">التقدير: {formatSyp(r.estimated_total)}</p>}
                  <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant" dir="ltr">#{r.id.slice(0, 8)}</p>

                  <div className="flex flex-wrap gap-xs mt-sm">
                    {(r.status === 'sent' || r.status === 'confirmed') && (
                      <button disabled={busyId === r.id} onClick={() => cancel(r)} className="min-h-11 px-sm rounded-lg border border-border-light font-body-sm text-body-sm disabled:opacity-60">إلغاء الطلب</button>
                    )}
                    {r.status === 'completed' && !r.reviewed && reviewing !== r.id && (
                      <button onClick={() => setReviewing(r.id)} className="min-h-11 px-sm rounded-lg bg-accent-yellow text-black font-bold font-body-sm text-body-sm">قيّم المكتب</button>
                    )}
                    {r.status === 'completed' && r.reviewed && (
                      <span className="inline-flex items-center gap-xs font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant"><Icon name="check" /> شكراً لتقييمك</span>
                    )}
                  </div>
                  {reviewing === r.id && (
                    <ReviewForm requestId={r.id} onDone={() => { setReviewing(null); setRows(rs => rs?.map(x => x.id === r.id ? { ...x, reviewed: true } : x)); }} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </DashboardLayout>
  );
}
