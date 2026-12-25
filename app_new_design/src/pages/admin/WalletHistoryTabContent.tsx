import { useCallback, useEffect, useState } from 'react';
import ReceiptButton from '../../components/ReceiptButton';
import { useSiteSettings } from '../../hooks/useSiteSettings';
import { formatSyp } from '../../lib/format';
import { Pager } from './Pager';
import { fetchWalletHistory, PAGE_SIZE, type WalletTxRow, type WalletTxType } from '../../lib/queries/adminTools';

const TYPE: Record<WalletTxType, { label: string; cls: string }> = {
  credit: { label: 'شحن مقبول', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  rejected: { label: 'شحن مرفوض', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  pending: { label: 'بانتظار المراجعة', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  debit: { label: 'خصم (شراء)', cls: 'bg-surface-container text-text-muted' },
};

const FILTERS: { v: WalletTxType | ''; l: string }[] = [
  { v: '', l: 'الكل' }, { v: 'credit', l: 'المقبولة' }, { v: 'rejected', l: 'المرفوضة' }, { v: 'pending', l: 'المعلقة' }, { v: 'debit', l: 'الخصومات' },
];

const fmt = (iso: string) => new Date(iso).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Every wallet movement, newest first. Read-only: approving and rejecting stay on the dashboard. */
export function WalletHistoryTabContent() {
  const settings = useSiteSettings();
  const methodName = (id: string | null) => (id ? settings?.payment_methods.find(m => m.id === id)?.name ?? id : '—');
  const [type, setType] = useState<WalletTxType | ''>('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ rows: WalletTxRow[]; total: number } | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q.trim()); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    setLoadError(false);
    fetchWalletHistory({ type, q: debouncedQ, from, to, page })
      .then(setData)
      .catch(err => { console.error('fetchWalletHistory failed:', err); setLoadError(true); });
  }, [type, debouncedQ, from, to, page]);

  useEffect(() => { load(); }, [load]);

  const field = 'min-h-[44px] px-3 rounded-lg border border-border-light bg-surface text-body-sm text-on-surface w-full';

  return (
    <div className="flex flex-col gap-md">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">سجل المحفظة</h2>
        <p className="text-body-sm text-text-muted mt-xs">كل طلبات الشحن (المقبولة والمرفوضة والمعلقة) والخصومات، مع من راجعها ومتى.</p>
      </div>

      <div role="tablist" aria-label="نوع الحركة" className="flex flex-wrap gap-xs">
        {FILTERS.map(o => (
          <button key={o.l} role="tab" aria-selected={type === o.v} onClick={() => { setType(o.v); setPage(0); }}
            className={`px-md min-h-[44px] rounded-full border text-body-sm ${type === o.v ? 'bg-primary-container text-on-primary-container border-primary-container font-bold' : 'bg-surface text-text-muted border-border-light'}`}>
            {o.l}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-text-muted">المستخدم (الاسم أو الهاتف)</span>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} data-testid="wallet-history-search" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-text-muted">من تاريخ</span>
          <input type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setPage(0); }} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-text-muted">إلى تاريخ</span>
          <input type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(0); }} className={field} />
        </label>
      </div>

      {loadError ? <p className="text-error">تعذّر تحميل السجل.</p>
        : !data ? <p className="text-text-muted">جارٍ التحميل…</p>
        : data.rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">لا توجد حركات مطابقة.</p>
        ) : (
          <>
            <p className="text-body-sm text-text-muted" data-testid="wallet-history-total">{data.total} حركة</p>
            <ul className="flex flex-col gap-sm">
              {data.rows.map(tx => {
                const t = TYPE[tx.type] ?? TYPE.debit;
                return (
                  <li key={tx.id} data-testid="wallet-history-row" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-xs">
                      <span className="font-bold text-on-surface">{formatSyp(Math.abs(tx.amount))}</span>
                      <span className={`text-label-sm px-2 py-0.5 rounded-full ${t.cls}`}>{t.label}</span>
                      <span className="text-body-sm text-text-muted ms-auto">{fmt(tx.created_at)}</span>
                    </div>
                    <p className="text-body-sm text-text-muted break-words">
                      {tx.user?.name || 'مستخدم'}{tx.user?.phone ? <span dir="ltr"> {tx.user.phone}</span> : null}
                      {tx.type !== 'debit' && <> · {methodName(tx.method)}</>}
                    </p>
                    {tx.reviewed_at && (
                      <p className="text-body-sm text-text-muted">راجعه {tx.reviewer?.name || 'مشرف'} في {fmt(tx.reviewed_at)}</p>
                    )}
                    {tx.type === 'rejected' && tx.reject_reason && <p className="text-body-sm text-error break-words">سبب الرفض: {tx.reject_reason}</p>}
                    {tx.receipt_key && <ReceiptButton receiptKey={tx.receipt_key} className="text-xs font-bold self-start" />}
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
