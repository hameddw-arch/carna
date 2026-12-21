import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { REPORT_REASONS, reportErrorMessage, submitListingReport, type ReportReason } from '../lib/queries/listingReports';

/**
 * «تبليغ عن الإعلان» (migration 44). The server checks everything again:
 * signed in, listing still live, not one's own, flood limits.
 */
export default function ReportListingDialog({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const needsDetails = reason === 'other' && !details.trim();

  const submit = async () => {
    if (!reason || needsDetails) return;
    setBusy(true);
    setError('');
    try {
      await submitListingReport(listingId, reason, details.trim());
      setDone(true);
    } catch (err) {
      setError(reportErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={() => !busy && onClose()}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        data-testid="report-dialog"
        onClick={e => e.stopPropagation()}
        className="w-full md:max-w-md max-h-[90vh] overflow-y-auto bg-surface-white dark:bg-surface rounded-t-2xl md:rounded-2xl p-md shadow-xl outline-none"
      >
        <div className="flex items-start justify-between gap-sm mb-sm">
          <h2 id="report-title" className="font-headline-sm text-headline-sm font-bold text-on-surface">تبليغ عن الإعلان</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="إغلاق" className="shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-on-surface hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center text-center gap-sm py-md">
            <Icon name="check_circle" className="text-[48px] text-green-600" />
            <p className="font-body-md text-body-md text-on-surface">وصل بلاغك. سيراجعه فريق كارنا، ولن يعرف البائع من أرسله.</p>
            <button type="button" onClick={onClose} className="min-h-11 px-xl bg-primary-container text-on-primary-container rounded-lg font-label-lg font-bold">تم</button>
          </div>
        ) : (
          <>
            <p className="font-body-sm text-body-sm text-tertiary mb-sm">ما المشكلة في هذا الإعلان؟</p>
            <fieldset className="flex flex-col gap-xs mb-md">
              <legend className="sr-only">سبب البلاغ</legend>
              {REPORT_REASONS.map(r => (
                <label key={r.v} className={`flex items-center gap-sm min-h-11 px-sm rounded-lg border cursor-pointer text-on-surface ${reason === r.v ? 'border-primary bg-primary-container/20' : 'border-border-light'}`}>
                  <input type="radio" name="report-reason" value={r.v} checked={reason === r.v} onChange={() => setReason(r.v)} className="accent-primary w-4 h-4" />
                  <span className="font-body-md text-body-md">{r.l}</span>
                </label>
              ))}
            </fieldset>
            <label className="flex flex-col gap-1 mb-md">
              <span className="font-body-sm text-body-sm text-tertiary">{reason === 'other' ? 'التفاصيل (مطلوبة)' : 'تفاصيل إضافية (اختياري)'}</span>
              <textarea rows={3} maxLength={500} value={details} onChange={e => setDetails(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border-light bg-surface text-body-md text-on-surface" />
            </label>
            {error && <p role="alert" className="font-body-sm text-error mb-sm">{error}</p>}
            <button type="button" onClick={submit} disabled={!reason || needsDetails || busy}
              className="w-full min-h-11 bg-primary-container text-on-primary-container rounded-lg font-label-lg font-bold disabled:opacity-50">
              {busy ? 'جارٍ الإرسال…' : 'إرسال البلاغ'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
