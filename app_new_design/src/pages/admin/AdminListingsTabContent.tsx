import { useCallback, useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { Pager } from './Pager';
import { fetchGovernorates, setListingInspected, updateListingStatus } from '../../lib/queries/index';
import { adminReviewListing, fetchAdminListings, PAGE_SIZE, type AdminListingRow, type ListingStatus } from '../../lib/queries/adminTools';
import { formatSyp, COUNT, formatCount } from '../../lib/format';

const STATUS: Record<ListingStatus, { label: string; cls: string }> = {
  pending: { label: 'بانتظار المراجعة', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  active: { label: 'معروض', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  rejected: { label: 'مرفوض', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  expired: { label: 'مخفي', cls: 'bg-surface-container text-text-muted' },
  sold: { label: 'مباع', cls: 'bg-surface-container text-text-muted' },
};

const STATUS_FILTERS: { v: ListingStatus | ''; l: string }[] = [
  { v: 'pending', l: 'بانتظار المراجعة' }, { v: 'active', l: 'معروضة' }, { v: 'rejected', l: 'مرفوضة' },
  { v: 'expired', l: 'مخفية' }, { v: 'sold', l: 'مباعة' }, { v: '', l: 'الكل' },
];

/** Common reasons, a tap away; the admin can still write their own. */
const QUICK_REASONS = [
  'الصور غير واضحة أو لا تخص السيارة',
  'السعر غير منطقي أو غير مكتوب بالليرة السورية',
  'معلومات السيارة ناقصة أو غير صحيحة',
  'الإعلان مكرر',
  'مخالف لشروط الاستخدام',
];

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', year: 'numeric' });
const titleOf = (l: AdminListingRow) => l.title || [l.make, l.model, l.year].filter(Boolean).join(' ') || 'إعلان';

/** All listings, searched and filtered on the server, 20 per page (migration 46 for approve/reject). */
export function AdminListingsTabContent({ onAddLog, onPendingChange }: {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
  onPendingChange?: () => void;
}) {
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [status, setStatus] = useState<ListingStatus | ''>('pending');
  const [city, setCity] = useState('');
  const [page, setPage] = useState(0);
  const [cities, setCities] = useState<string[]>([]);
  const [data, setData] = useState<{ rows: AdminListingRow[]; total: number } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    fetchGovernorates().then(g => setCities((g as { name: string }[]).map(x => x.name))).catch(() => setCities([]));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q.trim()); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  // Only the latest request may fill the list: a slower, older one (say the
  // unfiltered first load) must not overwrite the result of a search.
  const reqId = useRef(0);
  const load = useCallback(() => {
    const id = ++reqId.current;
    setLoadError(false);
    fetchAdminListings({ q: debouncedQ, status, city, page })
      .then(d => { if (id === reqId.current) setData(d); })
      .catch(err => { if (id !== reqId.current) return; console.error('fetchAdminListings failed:', err); setLoadError(true); });
  }, [debouncedQ, status, city, page]);

  useEffect(() => { load(); }, [load]);

  const patch = (id: string, p: Partial<AdminListingRow>) =>
    setData(d => d && { ...d, rows: d.rows.map(r => (r.id === id ? { ...r, ...p } : r)) });

  async function review(l: AdminListingRow, approve: boolean) {
    const why = reason.trim();
    if (!approve && why.length < 3) { alert('اكتب سبب الرفض (3 أحرف على الأقل)'); return; }
    setBusyId(l.id);
    try {
      const res = await adminReviewListing(l.id, approve, approve ? undefined : why);
      patch(l.id, { status: res.status, reject_reason: res.reject_reason });
      onAddLog(approve ? `قبول إعلان: ${titleOf(l)}` : `رفض إعلان: ${titleOf(l)} (${why})`, approve ? 'create' : 'delete', approve ? 'green' : 'red', approve ? 'check_circle' : 'cancel');
      setRejecting(null);
      setReason('');
      onPendingChange?.();
    } catch (err) {
      console.error('admin_review_listing failed:', err);
      alert('تعذّر حفظ القرار. حدّث الصفحة وحاول مجدداً.');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleVisible(l: AdminListingRow) {
    const next = l.status === 'active' ? 'expired' : 'active';
    setBusyId(l.id);
    try {
      await updateListingStatus(l.id, next);
      patch(l.id, { status: next });
      onAddLog(`${next === 'active' ? 'إظهار' : 'إخفاء'} إعلان: ${titleOf(l)}`, 'edit', 'blue', next === 'active' ? 'visibility' : 'visibility_off');
    } catch (err) {
      console.error('updateListingStatus failed:', err);
      alert('تعذّر تغيير حالة الإعلان');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleInspected(l: AdminListingRow) {
    const on = !l.inspected_at;
    if (on && !window.confirm('ستظهر شارة «مفحوصة» للزوار. هل فُحصت السيارة فعلاً؟')) return;
    setBusyId(l.id);
    try {
      const row = await setListingInspected(l.id, on);
      patch(l.id, { inspected_at: row.inspected_at });
      onAddLog(on ? 'إضافة شارة «مفحوصة» لإعلان' : 'إزالة شارة «مفحوصة» من إعلان', 'edit', 'blue', 'verified');
    } catch (err) {
      console.error('setListingInspected failed:', err);
      alert('تعذّر تحديث حالة الفحص');
    } finally {
      setBusyId(null);
    }
  }

  const field = 'min-h-[44px] px-3 rounded-lg border border-border-light bg-surface text-body-sm text-on-surface';

  return (
    <div className="flex flex-col gap-md">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">إدارة الإعلانات</h2>
        <p className="text-body-sm text-text-muted mt-xs">كل الإعلانات مع البحث والتصفية. عند الرفض يصل السبب للبائع في إشعار ويظهر في لوحته.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
        <label className="relative sm:col-span-1">
          <span className="sr-only">بحث</span>
          <Icon name="search" className="absolute top-1/2 -translate-y-1/2 start-3 text-[18px] text-text-muted" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="ابحث بالعنوان أو الماركة أو الموديل"
            data-testid="admin-listings-search" className={`${field} w-full ps-9`} />
        </label>
        <label>
          <span className="sr-only">الحالة</span>
          <select value={status} onChange={e => { setStatus(e.target.value as ListingStatus | ''); setPage(0); }}
            data-testid="admin-listings-status" className={`${field} w-full`}>
            {STATUS_FILTERS.map(o => <option key={o.l} value={o.v}>{o.l}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">المحافظة</span>
          <select value={city} onChange={e => { setCity(e.target.value); setPage(0); }}
            data-testid="admin-listings-city" className={`${field} w-full`}>
            <option value="">كل المحافظات</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {loadError ? <p className="text-error">تعذّر تحميل الإعلانات.</p>
        : !data ? <p className="text-text-muted">جارٍ التحميل…</p>
        : data.rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">لا توجد إعلانات مطابقة.</p>
        ) : (
          <>
            <p className="text-body-sm text-text-muted" data-testid="admin-listings-total">{formatCount(data.total, COUNT.listing)}</p>
            <ul className="flex flex-col gap-sm">
              {data.rows.map(l => {
                const st = STATUS[l.status] ?? STATUS.expired;
                const busy = busyId === l.id;
                return (
                  <li key={l.id} data-testid="admin-listing-row" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm min-w-0">
                    <div className="flex flex-wrap items-center gap-xs">
                      <Link to={`/car/${l.id}`} target="_blank" className="font-bold text-on-surface underline-offset-2 hover:underline break-words min-w-0">{titleOf(l)}</Link>
                      <span className={`text-label-sm px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                      {l.inspected_at && <span className="text-label-sm px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container">مفحوصة</span>}
                    </div>
                    <p className="text-body-sm text-text-muted break-words">
                      {[l.city, l.price ? formatSyp(Number(l.price)) : null, fmtDate(l.created_at)].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-body-sm text-text-muted break-words">
                      البائع: {l.owner?.name || 'بدون اسم'}{l.owner?.phone ? <span dir="ltr"> {l.owner.phone}</span> : null}
                    </p>
                    {l.reject_reason && (l.status === 'rejected' || l.status === 'pending') && (
                      <p className="text-body-sm text-error break-words">{l.status === 'pending' ? 'رُفض سابقاً وعدّله البائع. السبب السابق: ' : 'سبب الرفض: '}{l.reject_reason}</p>
                    )}

                    {rejecting === l.id ? (
                      <div className="flex flex-col gap-xs" data-testid="reject-form">
                        <div className="flex flex-wrap gap-xs">
                          {QUICK_REASONS.map(r => (
                            <button key={r} type="button" onClick={() => setReason(r)}
                              className={`text-label-sm px-sm min-h-[36px] rounded-full border ${reason === r ? 'border-primary bg-primary-container text-on-primary-container font-bold' : 'border-border-light text-text-muted'}`}>
                              {r}
                            </button>
                          ))}
                        </div>
                        <label className="flex flex-col gap-1">
                          <span className="text-body-sm text-text-muted">سبب الرفض (يراه البائع)</span>
                          <textarea rows={2} maxLength={300} value={reason} onChange={e => setReason(e.target.value)}
                            data-testid="reject-reason" className="w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                        </label>
                        <div className="flex gap-xs">
                          <button onClick={() => review(l, false)} disabled={busy || reason.trim().length < 3}
                            data-testid="confirm-reject"
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold bg-error text-white disabled:opacity-50">
                            تأكيد الرفض
                          </button>
                          <button onClick={() => { setRejecting(null); setReason(''); }} disabled={busy}
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-on-surface">
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-xs">
                        {(l.status === 'pending' || l.status === 'rejected') && (
                          <button onClick={() => review(l, true)} disabled={busy} data-testid="approve-listing"
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold bg-primary-container text-on-primary-container disabled:opacity-50 whitespace-nowrap">
                            قبول ونشر
                          </button>
                        )}
                        {(l.status === 'pending' || l.status === 'active') && (
                          <button onClick={() => { setRejecting(l.id); setReason(''); }} disabled={busy} data-testid="reject-listing"
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-error text-error disabled:opacity-50 whitespace-nowrap">
                            رفض مع سبب
                          </button>
                        )}
                        {(l.status === 'active' || l.status === 'expired') && (
                          <button onClick={() => toggleVisible(l)} disabled={busy}
                            className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-on-surface disabled:opacity-50 whitespace-nowrap inline-flex items-center justify-center gap-xs">
                            <Icon name={l.status === 'active' ? 'visibility_off' : 'visibility'} className="text-[18px]" />
                            {l.status === 'active' ? 'إخفاء' : 'إظهار'}
                          </button>
                        )}
                        <button onClick={() => toggleInspected(l)} disabled={busy} aria-pressed={!!l.inspected_at}
                          className="flex-1 min-h-[44px] rounded px-md py-2 text-sm font-bold border border-border-light text-text-muted disabled:opacity-50 whitespace-nowrap inline-flex items-center justify-center gap-xs">
                          <Icon name="verified" className="text-[18px]" fill={!!l.inspected_at} />
                          {l.inspected_at ? 'إزالة «مفحوصة»' : 'وسم «مفحوصة»'}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onPage={p => { setPage(p); window.scrollTo({ top: 0 }); }} />
          </>
        )}
    </div>
  );
}
