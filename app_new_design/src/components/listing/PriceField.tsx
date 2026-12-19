import { useState } from 'react';

interface PriceFieldProps {
  defaultPrice?: number | null;
  /** Called when the price changes (used by the market-price check). */
  onChange?: (price: number | null) => void;
}

const inputClass =
  'bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all';

/** Price in new Syrian pounds; all money on the site is SYP (migration 27). Submits `price` and `price_currency`. */
export default function PriceField({ defaultPrice, onChange }: PriceFieldProps) {
  const [price, setPrice] = useState<string>(defaultPrice != null ? String(defaultPrice) : '');

  const emit = (p: string) => {
    const n = Number(p);
    onChange?.(p !== '' && Number.isFinite(n) && n > 0 ? n : null);
  };

  return (
    <div className="flex flex-col gap-xs">
      <label htmlFor="listing-price" className="font-label-lg text-label-lg text-on-surface-variant">السعر (ليرة سورية)</label>
      <div className="flex items-center gap-sm">
        <input
          id="listing-price"
          name="price"
          required
          min={1}
          type="number"
          inputMode="numeric"
          dir="ltr"
          value={price}
          onChange={e => { setPrice(e.target.value); emit(e.target.value); }}
          className={`${inputClass} flex-grow min-w-0`}
          placeholder="مثال: 750000"
          aria-describedby="listing-price-hint"
        />
        <span className="shrink-0 font-label-lg text-label-lg text-text-muted">ل.س</span>
        <input type="hidden" name="price_currency" value="SYP" />
      </div>
      <p id="listing-price-hint" className="text-body-sm text-tertiary">بالليرة السورية الجديدة (بعد حذف الصفرين)</p>
    </div>
  );
}
