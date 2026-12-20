import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import { formatSyp } from '../lib/format';
import {
  fetchListingPromotionPrices,
  purchasePromotion,
  PromotionPurchaseError,
  type ListingPromotionType,
  type PromotionPrice,
} from '../lib/queries/promotions';

const ICONS: Record<ListingPromotionType, string> = { bump: 'arrow_upward', urgent: 'bolt', pinned: 'star' };

function arDateTime(iso: string) {
  return new Date(iso).toLocaleString('ar-EG', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
}
function arDate(iso: string) {
  return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
}

function errorText(err: unknown): { text: string; toWallet?: boolean } {
  if (err instanceof PromotionPurchaseError) {
    switch (err.code) {
      case 'INSUFFICIENT_FUNDS':
        return { text: `رصيد المحفظة غير كافٍ${err.shortfall ? `، ينقصك ${formatSyp(err.shortfall)}` : ''}.`, toWallet: true };
      case 'BUMP_TOO_SOON':
        return { text: `يمكن رفع الإعلان مرة كل 24 ساعة${err.nextAt ? `. الرفع التالي بعد ${arDateTime(err.nextAt)}` : ''}.` };
      case 'LISTING_NOT_ACTIVE':
        return { text: 'يمكن ترويج الإعلانات النشطة فقط.' };
      case 'NOT_OWNER':
        return { text: 'هذا الإعلان ليس لك.' };
      case 'PRICE_NOT_FOUND':
      case 'TYPE_NOT_SUPPORTED':
        return { text: 'هذا النوع من الترويج غير متاح الآن.' };
      case 'not allowed':
        return { text: 'حسابك موقوف، فلا يمكنك الشراء.' };
    }
  }
  return { text: 'تعذّر إتمام العملية. لم يُخصم شيء، حاول مرة أخرى.' };
}

export interface PromoteListingState {
  /** listings.bumped_at */
  bumpedAt?: string | null;
  urgentUntil?: string | null;
  pinnedUntil?: string | null;
}

/**
 * P2-03: «روّج إعلانك». Prices come from `promotion_prices` (set by the admin);
 * the server re-checks the price, ownership and balance and charges the wallet.
 */
export default function PromoteListingDialog({
  listingId,
  listingTitle,
  balance,
  state,
  onClose,
  onPurchased,
}: {
  listingId: string;
  listingTitle: string;
  /** Current wallet balance, for display only. */
  balance: number | null;
  state: PromoteListingState;
  onClose: () => void;
  onPurchased: (type: ListingPromotionType, result: { balance: number; ends_at: string }) => void;
}) {
  const [prices, setPrices] = useState<PromotionPrice[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<ListingPromotionType | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; toWallet?: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Taken once when the dialog opens; enough for the 24h bump check.
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    fetchListingPromotionPrices().then(setPrices).catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [busy, onClose]);

  const bumpNextAt = state.bumpedAt ? new Date(new Date(state.bumpedAt).getTime() + 24 * 3600_000) : null;
  const bumpLocked = !!bumpNextAt && bumpNextAt.getTime() > openedAt;

  const statusLine = (type: ListingPromotionType): string | null => {
    if (type === 'bump' && bumpLocked && bumpNextAt) return `رُفع مؤخراً. الرفع التالي بعد ${arDateTime(bumpNextAt.toISOString())}`;
    if (type === 'urgent' && state.urgentUntil) return `فعّالة حتى ${arDate(state.urgentUntil)}. الشراء يمدد المدة.`;
    if (type === 'pinned' && state.pinnedUntil) return `فعّال حتى ${arDate(state.pinnedUntil)}. الشراء يمدد المدة.`;
    return null;
  };

  const chosen = prices?.find(p => p.type === selected) ?? null;

  const buy = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const res = await purchasePromotion(chosen.type as ListingPromotionType, listingId);
      onPurchased(chosen.type as ListingPromotionType, res);
      setDone(
        chosen.type === 'bump'
          ? 'تم رفع إعلانك إلى أعلى القائمة.'
          : `تم التفعيل حتى ${arDate(res.ends_at)}.`,
      );
    } catch (err) {
      setError(errorText(err));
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
        aria-labelledby="promote-title"
        onClick={e => e.stopPropagation()}
        className="w-full md:max-w-md max-h-[90vh] overflow-y-auto bg-surface-white dark:bg-surface rounded-t-2xl md:rounded-2xl p-md shadow-xl outline-none"
      >
        <div className="flex items-start justify-between gap-sm mb-sm">
          <div className="min-w-0">
            <h2 id="promote-title" className="font-headline-sm text-headline-sm font-bold text-on-surface">روّج إعلانك</h2>
            <p className="font-body-sm text-body-sm text-tertiary truncate">{listingTitle}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="إغلاق" className="shrink-0 w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>

        {balance != null && (
          <p className="flex items-center gap-xs font-label-lg text-label-lg text-on-surface mb-md">
            <Icon name="account_balance_wallet" className="text-[20px]" />
            رصيد المحفظة: <span className="font-bold" >{formatSyp(balance)}</span>
          </p>
        )}

        {done ? (
          <div className="flex flex-col items-center text-center gap-sm py-md">
            <Icon name="check_circle" className="text-[48px] text-green-600" />
            <p className="font-body-md text-body-md text-on-surface">{done}</p>
            <button type="button" onClick={onClose} className="min-h-11 px-xl bg-primary-container text-on-primary-container rounded-lg font-label-lg font-bold">تم</button>
          </div>
        ) : loadError ? (
          <p className="font-body-md text-error py-md">تعذّر تحميل الأسعار. أغلق النافذة وحاول مرة أخرى.</p>
        ) : prices === null ? (
          <p className="font-body-md text-tertiary py-md">جاري تحميل الأسعار...</p>
        ) : prices.length === 0 ? (
          <p className="font-body-md text-tertiary py-md">لا توجد خيارات ترويج متاحة الآن.</p>
        ) : (
          <>
            <fieldset className="flex flex-col gap-sm">
              <legend className="sr-only">نوع الترويج</legend>
              {prices.map(p => {
                const type = p.type as ListingPromotionType;
                const disabled = type === 'bump' && bumpLocked;
                const line = statusLine(type);
                const isSel = selected === type;
                return (
                  <label
                    key={p.type}
                    className={`flex items-start gap-sm p-sm border rounded-xl transition-colors ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${isSel ? 'border-accent-yellow bg-accent-yellow/10' : 'border-border-light hover:border-accent-yellow'}`}
                  >
                    <input
                      type="radio"
                      name="promotion"
                      value={p.type}
                      checked={isSel}
                      disabled={disabled || busy}
                      onChange={() => { setSelected(type); setError(null); }}
                      className="mt-1 shrink-0"
                    />
                    <Icon name={ICONS[type]} className="text-[22px] text-primary dark:text-primary-fixed-dim shrink-0 mt-0.5" />
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-sm">
                        <span className="font-label-lg text-label-lg font-bold text-on-surface">{p.name_ar}</span>
                        <span className="font-label-lg text-label-lg font-bold text-on-surface">{formatSyp(p.price_syp)}</span>
                      </span>
                      <span className="block font-body-sm text-body-sm text-tertiary">
                        {p.description_ar}
                        {p.duration_days > 0 && !p.description_ar?.includes(String(p.duration_days)) && ` · ${p.duration_days} أيام`}
                      </span>
                      {line && <span className="block font-body-sm text-body-sm text-on-surface font-medium mt-1">{line}</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            {error && (
              <div role="alert" className="mt-sm p-sm rounded-lg bg-error-container/30 text-error font-body-sm text-body-sm">
                {error.text}
                {error.toWallet && (
                  <Link to="/wallet" className="block mt-1 font-bold underline">اشحن المحفظة</Link>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={buy}
              disabled={!chosen || busy}
              className="mt-md w-full min-h-11 bg-primary-container text-on-primary-container rounded-lg font-label-lg font-bold disabled:opacity-50"
            >
              {busy ? 'جاري الدفع...' : chosen ? `ادفع ${formatSyp(chosen.price_syp)} من المحفظة` : 'اختر نوع الترويج'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
