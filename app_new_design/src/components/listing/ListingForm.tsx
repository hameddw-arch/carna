import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ImageUploader from '../ImageUploader';
import PriceField from './PriceField';
import MarketFields from './MarketFields';
import { FUEL_OPTIONS, TRANSMISSION_OPTIONS, yearOptions } from '../../lib/listingSearch';
import { readMarketFields } from '../../lib/listingFields';
import { fetchDistinctMakes, fetchDistinctModels } from '../../lib/queries/index';
import { supabase } from '../../lib/supabase';
import type { Currency } from '../../lib/format';
import type { ListingRow } from '../../types';

/** P1-08: the add / edit listing form, split into four steps. */

export const MIN_IMAGES = 3;
export const MAX_IMAGES = 10;

const STEPS = ['السيارة', 'الحالة', 'الصور', 'السعر والتواصل'] as const;
const LAST = STEPS.length - 1;
const COLORS = ['أبيض', 'أسود', 'فضي', 'رمادي', 'أحمر', 'أزرق', 'بيج', 'ذهبي', 'أخضر', 'بني'];
const DRAFT_VERSION = 1;

export interface ListingFormImage { url: string; key?: string }

type FormValues = Partial<ListingRow> & { sub_city?: string };

export interface ListingFormResult {
  /** listings columns from the form (no user_id / status). */
  data: Record<string, unknown>;
  /** Images uploaded in this form (not the listing's existing ones). */
  newImages: ListingFormImage[];
}

interface ListingFormProps {
  initial?: Partial<ListingRow> | null;
  /** Edit mode: images already saved on the listing. */
  existingImages?: string[];
  governorates: string[];
  /** localStorage key for the automatic draft; omit to disable it. */
  draftKey?: string;
  /** The account phone, for the contact note. */
  phone?: string | null;
  submitLabel: string;
  submitting: boolean;
  /** Resolves true when saved; the draft is then cleared. */
  onSubmit: (result: ListingFormResult) => Promise<boolean>;
  onCancel: () => void;
}

interface Draft { v: number; values: FormValues; images: ListingFormImage[]; step: number }

const inputClass =
  'w-full bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all min-h-[44px]';
const labelClass = 'font-label-lg text-label-lg text-on-surface-variant';
const cardClass = 'bg-surface-white border border-border-light rounded-xl p-md md:p-lg flex flex-col gap-md';
const choiceClass =
  'flex-1 flex items-center justify-center gap-xs border border-border-light p-sm rounded-lg cursor-pointer min-h-[44px] hover:bg-surface-container transition-all has-[:checked]:bg-surface-container has-[:checked]:border-accent-yellow text-text-muted has-[:checked]:text-primary';

function readDraft(key?: string): Draft | null {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (d?.v !== DRAFT_VERSION || typeof d.values !== 'object' || !Array.isArray(d.images)) return null;
    return d;
  } catch {
    return null;
  }
}

function removeDraft(key?: string) {
  if (!key) return;
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

function fromListing(l?: Partial<ListingRow> | null): FormValues {
  if (!l) return {};
  const [city, ...rest] = (l.city ?? '').split(' - ');
  return { ...l, city, sub_city: rest.join(' - ') };
}

function intOrNull(v: FormDataEntryValue | null): number | null {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? n : null;
}

function collect(form: HTMLFormElement): FormValues {
  const fd = new FormData(form);
  const text = (k: string) => String(fd.get(k) ?? '').trim();
  return {
    make: text('make'),
    model: text('model'),
    year: intOrNull(fd.get('year')),
    km: intOrNull(fd.get('km')),
    fuel: text('fuel') || null,
    transmission: text('transmission') || null,
    color: text('color') || null,
    description: text('description'),
    price: intOrNull(fd.get('price')),
    price_currency: fd.get('price_currency') === 'SYP' ? 'SYP' : 'USD',
    city: text('city'),
    sub_city: text('sub_city'),
    seller_type: fd.get('seller_type') === 'dealer' ? 'dealer' : 'individual',
    hide_phone: fd.get('hide_phone') === 'on',
    ...readMarketFields(fd),
  };
}

export default function ListingForm(props: ListingFormProps) {
  // Remounting with a new key starts the form over (after discarding a draft).
  const [resetKey, setResetKey] = useState(0);
  return <ListingFormSteps key={resetKey} {...props} onReset={() => setResetKey(k => k + 1)} />;
}

function ListingFormSteps({
  initial, existingImages = [], governorates, draftKey, phone,
  submitLabel, submitting, onSubmit, onCancel, onReset,
}: ListingFormProps & { onReset: () => void }) {
  const [draft] = useState(() => readDraft(draftKey));
  const v: FormValues = draft?.values ?? fromListing(initial);

  const formRef = useRef<HTMLFormElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const done = useRef(false);

  const [step, setStep] = useState(() => Math.min(Math.max(draft?.step ?? 0, 0), LAST));
  const [reached, setReached] = useState(step);
  const [stepError, setStepError] = useState<string | null>(null);
  const [images, setImages] = useState<ListingFormImage[]>(draft?.images ?? []);

  const [make, setMake] = useState(v.make ?? '');
  const [model, setModel] = useState(v.model ?? '');
  const [year, setYear] = useState(v.year ? String(v.year) : '');
  const [price, setPrice] = useState<{ value: number | null; currency: Currency }>({
    value: v.price ?? null,
    currency: v.price_currency === 'SYP' ? 'SYP' : 'USD',
  });
  const [priceFar, setPriceFar] = useState(false);

  const [makes, setMakes] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);

  const imageCount = existingImages.length + images.length;
  const colors = v.color && !COLORS.includes(v.color) ? [...COLORS, v.color] : COLORS;

  useEffect(() => {
    fetchDistinctMakes().then(setMakes).catch(() => setMakes([]));
  }, []);

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      fetchDistinctModels(make.trim()).then(m => { if (live) setModels(m); }).catch(() => { if (live) setModels([]); });
    }, 300);
    return () => { live = false; window.clearTimeout(t); };
  }, [make]);

  // Non-blocking market price check (RPC check_listing_price, migration 24).
  useEffect(() => {
    const y = parseInt(year, 10);
    if (!make.trim() || !model.trim() || !Number.isFinite(y) || !price.value) {
      setPriceFar(false);
      return;
    }
    let live = true;
    const t = window.setTimeout(async () => {
      const { data, error } = await supabase.rpc('check_listing_price', {
        p_make: make.trim(), p_model: model.trim(), p_year: y, p_price: price.value, p_currency: price.currency,
      });
      if (live) setPriceFar(!error && data === 'far');
    }, 700);
    return () => { live = false; window.clearTimeout(t); };
  }, [make, model, year, price]);

  const saveDraft = () => {
    if (!draftKey || done.current || !formRef.current) return;
    try {
      const d: Draft = { v: DRAFT_VERSION, values: collect(formRef.current), images, step };
      localStorage.setItem(draftKey, JSON.stringify(d));
    } catch { /* storage full or unavailable: the draft is optional */ }
  };

  const scheduleSave = () => {
    if (!draftKey) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(saveDraft, 500);
  };

  // Images and step are state, not form fields: save when they change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (images.length || step) scheduleSave(); }, [images, step]);
  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const stepEl = (i: number) => formRef.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;

  /** Returns an error for step i, or null when it is complete. */
  const checkStep = (i: number): string | null => {
    const box = stepEl(i);
    if (box) {
      for (const el of box.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) {
        if (el.checkValidity()) continue;
        const name = el.closest('[data-field]')?.getAttribute('data-field') ?? 'الحقول المطلوبة';
        return `يرجى تعبئة: ${name}`;
      }
    }
    if (i === 2 && imageCount < MIN_IMAGES) return `أضف ${MIN_IMAGES} صور على الأقل للسيارة.`;
    return null;
  };

  const focusInvalid = (i: number) => {
    const el = stepEl(i)?.querySelector<HTMLElement>(':invalid');
    if (el && el.offsetParent !== null) (el as HTMLInputElement).reportValidity();
  };

  const goTo = (i: number) => {
    setStepError(null);
    setStep(i);
    setReached(r => Math.max(r, i));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const next = () => {
    const err = checkStep(step);
    if (err) {
      setStepError(err);
      // Show the error first, then the browser's own hint on the field.
      window.setTimeout(() => focusInvalid(step), 0);
      return;
    }
    goTo(Math.min(step + 1, LAST));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step < LAST) { next(); return; }
    for (let i = 0; i <= LAST; i++) {
      const err = checkStep(i);
      if (err) {
        if (i !== step) goTo(i);
        setStepError(err);
        window.setTimeout(() => focusInvalid(i), 0);
        return;
      }
    }
    const { sub_city, ...values } = collect(e.currentTarget);
    const data = {
      ...values,
      city: sub_city ? `${values.city} - ${sub_city}` : values.city,
      title: `${values.make} ${values.model} ${values.year}`,
    };
    const ok = await onSubmit({ data, newImages: images });
    if (ok) {
      done.current = true;
      window.clearTimeout(saveTimer.current);
      removeDraft(draftKey);
    }
  };

  const startOver = () => {
    done.current = true;
    window.clearTimeout(saveTimer.current);
    removeDraft(draftKey);
    onReset();
  };

  const stepBox = (i: number) => ({
    'data-step': i,
    className: `${cardClass}${step === i ? '' : ' hidden'}`,
    role: 'group',
    'aria-label': STEPS[i],
  });

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} onChange={scheduleSave} onInput={scheduleSave} className="flex flex-col gap-md max-w-3xl w-full mx-auto">
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-sm bg-surface-container border border-border-light rounded-lg p-sm text-body-sm">
          <span>استعدنا مسودتك المحفوظة على هذا الجهاز.</span>
          <button type="button" onClick={startOver} className="font-bold text-primary underline min-h-[44px] px-xs">
            بدء إعلان جديد
          </button>
        </div>
      )}

      {/* Progress */}
      <nav aria-label="خطوات الإعلان" className="flex flex-col gap-sm">
        <div className="h-1.5 bg-surface-container rounded-full overflow-hidden" aria-hidden>
          <div className="h-full bg-accent-yellow rounded-full transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <ol className="grid grid-cols-4 gap-xs">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                disabled={i > reached}
                onClick={() => goTo(i)}
                aria-current={i === step ? 'step' : undefined}
                className={`w-full min-h-[44px] flex flex-col items-center gap-[2px] text-[12px] md:text-body-sm rounded-lg disabled:opacity-50 ${i === step ? 'text-primary font-bold' : 'text-text-muted'}`}
              >
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] ${i <= step ? 'bg-accent-yellow text-black' : 'bg-surface-container'}`}>
                  {i < step ? '✓' : i + 1}
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* Step 1: the car */}
      <div {...stepBox(0)}>
        <h2 className="font-headline-sm text-headline-sm text-primary">السيارة</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs" data-field="الماركة">
            <label htmlFor="lf-make" className={labelClass}>الماركة</label>
            <input id="lf-make" name="make" required maxLength={40} list="lf-makes" value={make}
              onChange={e => setMake(e.target.value)} className={inputClass} placeholder="مثال: تويوتا" autoComplete="off" />
            <datalist id="lf-makes">{makes.map(m => <option key={m} value={m} />)}</datalist>
          </div>
          <div className="flex flex-col gap-xs" data-field="الموديل">
            <label htmlFor="lf-model" className={labelClass}>الموديل</label>
            <input id="lf-model" name="model" required maxLength={40} list="lf-models" value={model}
              onChange={e => setModel(e.target.value)} className={inputClass} placeholder="مثال: كامري" autoComplete="off" />
            <datalist id="lf-models">{models.map(m => <option key={m} value={m} />)}</datalist>
          </div>
          <div className="flex flex-col gap-xs" data-field="سنة الصنع">
            <label htmlFor="lf-year" className={labelClass}>سنة الصنع</label>
            <select id="lf-year" name="year" required value={year} onChange={e => setYear(e.target.value)} className={inputClass}>
              <option value="">اختر السنة</option>
              {yearOptions().map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-xs" data-field="المسافة المقطوعة">
            <label htmlFor="lf-km" className={labelClass}>المسافة المقطوعة (كم)</label>
            <input id="lf-km" name="km" required min={0} max={2000000} type="number" inputMode="numeric" dir="ltr"
              defaultValue={v.km ?? ''} className={inputClass} placeholder="مثال: 50000" />
          </div>
          <div className="flex flex-col gap-xs md:col-span-2" data-field="نوع الوقود">
            <span className={labelClass}>نوع الوقود</span>
            <div className="grid grid-cols-3 md:grid-cols-5 gap-sm">
              {FUEL_OPTIONS.map(f => (
                <label key={f} className={choiceClass}>
                  <input required defaultChecked={v.fuel === f} className="sr-only" name="fuel" type="radio" value={f} />
                  <span className="font-body-md text-body-md">{f}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-xs" data-field="ناقل الحركة">
            <span className={labelClass}>ناقل الحركة</span>
            <div className="flex gap-sm">
              {TRANSMISSION_OPTIONS.map(t => (
                <label key={t.value} className={choiceClass}>
                  <input required defaultChecked={v.transmission === t.value} className="sr-only" name="transmission" type="radio" value={t.value} />
                  <span className="font-body-md text-body-md">{t.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-xs" data-field="اللون">
            <label htmlFor="lf-color" className={labelClass}>اللون</label>
            <select id="lf-color" name="color" required defaultValue={v.color ?? ''} className={inputClass}>
              <option value="">اختر اللون</option>
              {colors.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Step 2: condition and papers */}
      <div {...stepBox(1)}>
        <h2 className="font-headline-sm text-headline-sm text-primary">حالة السيارة وأوراقها</h2>
        <MarketFields initial={v} governorates={governorates} />
        <div className="flex flex-col gap-xs">
          <label htmlFor="lf-desc" className={labelClass}>وصف السيارة (اختياري)</label>
          <textarea id="lf-desc" name="description" defaultValue={v.description ?? ''} rows={4} maxLength={3000} className={inputClass}
            placeholder="اكتب تفاصيل إضافية عن حالة السيارة، المواصفات، وأي إضافات..." />
        </div>
      </div>

      {/* Step 3: photos */}
      <div {...stepBox(2)}>
        <h2 className="font-headline-sm text-headline-sm text-primary">الصور</h2>
        {existingImages.length > 0 && (
          <div className="flex flex-col gap-sm">
            <span className={labelClass}>الصور الحالية ({existingImages.length})</span>
            <div className="grid grid-cols-3 gap-sm">
              {existingImages.map(src => (
                <img key={src} src={src} alt="" className="w-full h-24 object-cover rounded-lg" loading="lazy" decoding="async" />
              ))}
            </div>
          </div>
        )}
        <ImageUploader
          initialImages={draft?.images}
          minImages={Math.max(MIN_IMAGES - existingImages.length, 0)}
          maxImages={Math.max(MAX_IMAGES - existingImages.length, 0)}
          onImageUpload={(url, key) => setImages(prev => [...prev, { url, key }])}
          onImageDelete={url => setImages(prev => prev.filter(i => i.url !== url))}
        />
        <p className={`text-body-sm ${imageCount >= MIN_IMAGES ? 'text-tertiary' : 'text-error'}`}>
          {imageCount} من {MIN_IMAGES} صور على الأقل
        </p>
      </div>

      {/* Step 4: price and contact */}
      <div {...stepBox(3)}>
        <h2 className="font-headline-sm text-headline-sm text-primary">السعر والتواصل</h2>
        <div data-field="السعر">
          <PriceField
            defaultPrice={v.price}
            defaultCurrency={v.price_currency === 'SYP' ? 'SYP' : 'USD'}
            onChange={(value, currency) => setPrice({ value, currency })}
          />
        </div>
        {priceFar && (
          <p role="status" className="flex items-start gap-xs bg-accent-yellow/15 border border-accent-yellow rounded-lg p-sm text-body-sm">
            <span className="material-symbols-outlined text-[20px]" aria-hidden>info</span>
            السعر يبدو بعيداً عن أسعار السوق لهذا الموديل، تأكد منه
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs" data-field="المحافظة">
            <label htmlFor="lf-city" className={labelClass}>المحافظة</label>
            <select id="lf-city" name="city" required defaultValue={v.city ?? ''} key={governorates.length} className={inputClass}>
              <option value="">اختر المحافظة</option>
              {governorates.map(g => <option key={g} value={g}>{g}</option>)}
              {v.city && !governorates.includes(v.city) && <option value={v.city}>{v.city}</option>}
            </select>
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="lf-sub" className={labelClass}>المدينة / المنطقة (اختياري)</label>
            <input id="lf-sub" name="sub_city" maxLength={60} defaultValue={v.sub_city ?? ''} className={inputClass} placeholder="مثال: جبلة، النبك..." />
          </div>
        </div>
        <div className="flex flex-col gap-xs">
          <span className={labelClass}>صفة المعلن</span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-sm">
            <label className={choiceClass}>
              <input type="radio" name="seller_type" value="individual" defaultChecked={v.seller_type !== 'dealer'} className="sr-only" />
              <span className="font-body-md text-body-md">مالك شخصي</span>
            </label>
            <label className={choiceClass}>
              <input type="radio" name="seller_type" value="dealer" defaultChecked={v.seller_type === 'dealer'} className="sr-only" />
              <span className="font-body-md text-body-md">وكيل / معرض</span>
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-sm border-t border-border-light pt-md">
          {phone ? (
            <p className="text-body-sm text-tertiary">
              يتواصل معك المشترون عبر رقم هاتف حسابك ومراسلات كارنا. يمكنك تغيير الرقم من{' '}
              <Link to="/account-settings" className="text-primary underline">إعدادات الحساب</Link>.
            </p>
          ) : (
            <p className="text-body-sm text-error">
              لم تضف رقم هاتف لحسابك بعد، لذلك سيتواصل معك المشترون عبر مراسلات كارنا فقط.{' '}
              <Link to="/account-settings" className="underline font-bold">أضف رقمك</Link>
            </p>
          )}
          <label className="flex items-center gap-sm cursor-pointer min-h-[44px]">
            <input type="checkbox" name="hide_phone" defaultChecked={!!v.hide_phone} className="w-5 h-5 accent-[#FDB700]" />
            <span className="text-body-md">إخفاء رقمي في هذا الإعلان (المراسلة عبر كارنا فقط)</span>
          </label>
        </div>
      </div>

      {stepError && <p role="alert" className="bg-error/10 text-error p-sm rounded-lg font-bold text-body-sm">{stepError}</p>}

      <div className="flex items-center gap-sm">
        {step > 0 ? (
          <button type="button" onClick={() => goTo(step - 1)} className="min-h-[44px] px-md rounded-lg border border-border-light text-on-surface hover:bg-surface-container">
            السابق
          </button>
        ) : (
          <button type="button" onClick={onCancel} className="min-h-[44px] px-md rounded-lg border border-border-light text-tertiary hover:bg-surface-container">
            إلغاء
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 min-h-[44px] bg-accent-yellow text-black font-bold rounded-lg hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {step < LAST ? 'التالي' : submitting ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
              جاري الحفظ...
            </>
          ) : submitLabel}
        </button>
      </div>
    </form>
  );
}
