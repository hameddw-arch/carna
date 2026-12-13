import { useState } from 'react';
import { CURRENCY_LABELS, type Currency } from '../../lib/format';

interface PriceFieldProps {
  defaultPrice?: number | null;
  defaultCurrency?: Currency;
  /** Called when price or currency changes (used by the market-price check). */
  onChange?: (price: number | null, currency: Currency) => void;
}

const inputClass =
  'bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all';

/** P1-02: price plus its currency. Submits `price` and `price_currency` with the form. */
export default function PriceField({ defaultPrice, defaultCurrency = 'USD', onChange }: PriceFieldProps) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [price, setPrice] = useState<string>(defaultPrice != null ? String(defaultPrice) : '');

  const emit = (p: string, c: Currency) => {
    const n = Number(p);
    onChange?.(p !== '' && Number.isFinite(n) && n > 0 ? n : null, c);
  };

  return (
    <div className="flex flex-col gap-xs">
      <label htmlFor="listing-price" className="font-label-lg text-label-lg text-on-surface-variant">السعر</label>
      <div className="flex flex-col sm:flex-row gap-sm">
        <input
          id="listing-price"
          name="price"
          required
          min={1}
          type="number"
          inputMode="numeric"
          dir="ltr"
          value={price}
          onChange={e => { setPrice(e.target.value); emit(e.target.value, currency); }}
          className={`${inputClass} flex-grow min-w-0`}
          placeholder={currency === 'USD' ? 'مثال: 6800' : 'مثال: 680000'}
        />
        <div role="radiogroup" aria-label="العملة" className="grid grid-cols-2 sm:flex shrink-0 gap-xs">
          {(['USD', 'SYP'] as Currency[]).map(c => (
            <label
              key={c}
              className="flex items-center justify-center px-sm rounded-lg border border-border-light cursor-pointer text-body-sm text-text-muted has-[:checked]:border-accent-yellow has-[:checked]:bg-surface-container has-[:checked]:text-primary min-h-[44px]"
            >
              <input
                type="radio"
                name="price_currency"
                value={c}
                checked={currency === c}
                onChange={() => { setCurrency(c); emit(price, c); }}
                className="sr-only"
              />
              {CURRENCY_LABELS[c]}
            </label>
          ))}
        </div>
      </div>
      {currency === 'SYP' && (
        <p className="text-body-sm text-tertiary">بالليرة الجديدة بعد حذف الصفرين</p>
      )}
    </div>
  );
}
