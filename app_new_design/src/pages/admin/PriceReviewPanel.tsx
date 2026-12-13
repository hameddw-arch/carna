import { useEffect, useState } from 'react';
import { adminSetListingPrice, fetchListingsNeedingPriceReview } from '../../lib/queries/index';
import { CURRENCY_LABELS, formatNumber, formatPrice, isCurrency, type Currency } from '../../lib/format';

interface ReviewRow {
  id: string;
  title: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  price: number | null;
  price_currency: string | null;
  price_legacy_old_syp: number | null;
  status: string | null;
}

interface Draft { price: string; currency: Currency }

interface PriceReviewPanelProps {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}

/** P1-02: listings whose price was converted by migration 24 and looked unusual. */
export function PriceReviewPanel({ onAddLog }: PriceReviewPanelProps) {
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loaded, setLoaded] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    fetchListingsNeedingPriceReview()
      .then(data => {
        const list = data as ReviewRow[];
        setRows(list);
        setDrafts(Object.fromEntries(list.map(r => [r.id, {
          price: r.price != null ? String(r.price) : '',
          currency: isCurrency(r.price_currency) ? r.price_currency : 'SYP',
        }])));
      })
      .catch(err => console.error('Error loading price review list:', err))
      .finally(() => setLoaded(true));
  }, []);

  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const save = async (row: ReviewRow) => {
    const draft = drafts[row.id];
    const price = Number(draft?.price);
    if (!Number.isFinite(price) || price <= 0) {
      alert('أدخل سعراً صحيحاً أكبر من صفر');
      return;
    }
    setSavingId(row.id);
    try {
      await adminSetListingPrice(row.id, Math.round(price), draft.currency);
      setRows(prev => prev.filter(r => r.id !== row.id));
      onAddLog(`مراجعة سعر إعلان: ${row.title || row.make || row.id}`, 'edit', 'blue', 'price_check');
    } catch (error) {
      console.error('Error saving reviewed price:', error);
      alert('حدث خطأ أثناء حفظ السعر');
    } finally {
      setSavingId(null);
    }
  };

  if (!loaded || rows.length === 0) return null;

  return (
    <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm mb-lg">
      <div className="p-md border-b border-border-light">
        <h2 className="font-headline-sm text-headline-sm">أسعار تحتاج مراجعة ({rows.length})</h2>
        <p className="text-body-sm text-tertiary mt-1">
          حُوّلت هذه الأسعار تلقائياً من الليرة القديمة إلى الجديدة (حذف صفرين) وبدت بعيدة عن أسعار الماركة نفسها. صحّح السعر والعملة ثم احفظ.
        </p>
      </div>
      <div className="divide-y divide-border-light">
        {rows.map(row => {
          const draft = drafts[row.id];
          return (
            <div key={row.id} className="p-md flex flex-col gap-sm md:flex-row md:items-end">
              <div className="flex-grow min-w-0">
                <p className="font-bold truncate">{row.title || [row.make, row.model, row.year].filter(Boolean).join(' ') || 'إعلان'}</p>
                <p className="text-body-sm text-tertiary">
                  السعر القديم: <span dir="ltr">{formatNumber(row.price_legacy_old_syp)}</span> ل.س قديمة
                  {' — '}بعد التحويل: <span dir="ltr">{formatPrice(row.price, row.price_currency)}</span>
                </p>
              </div>
              <div className="flex gap-sm items-center">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label="السعر المصحح"
                  value={draft?.price ?? ''}
                  onChange={e => setDraft(row.id, { price: e.target.value })}
                  className="w-32 px-3 py-2 rounded border border-border-light text-body-sm"
                  dir="ltr"
                />
                <select
                  aria-label="العملة"
                  value={draft?.currency ?? 'SYP'}
                  onChange={e => setDraft(row.id, { currency: e.target.value as Currency })}
                  className="px-3 py-2 rounded border border-border-light text-body-sm"
                >
                  <option value="USD">{CURRENCY_LABELS.USD}</option>
                  <option value="SYP">{CURRENCY_LABELS.SYP}</option>
                </select>
                <button
                  onClick={() => save(row)}
                  disabled={savingId === row.id}
                  className="bg-primary text-white px-md py-2 rounded font-bold text-sm min-h-[44px] disabled:opacity-50"
                >
                  {savingId === row.id ? 'جارٍ الحفظ…' : 'حفظ'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
