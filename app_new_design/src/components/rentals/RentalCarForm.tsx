import { useState, type FormEvent } from 'react';
import ImageUploader from '../ImageUploader';
import { BODY_TYPE_LABELS } from '../../lib/listingFields';
import { FUEL_OPTIONS, TRANSMISSION_OPTIONS } from '../../lib/listingSearch';
import { createRentalCar, updateRentalCar, setRentalCarImages, type CarInput, type RentalCar, type InsuranceType } from '../../lib/queries/rentals';

const inputCls = 'w-full bg-surface border border-border-light rounded-lg p-sm min-h-11 font-body-md text-body-md focus:border-accent-yellow outline-none';
const INSURANCE: InsuranceType[] = ['شامل', 'ضد الغير', 'بدون'];
const DOCUMENTS = ['هوية شخصية', 'جواز سفر', 'رخصة قيادة سارية', 'رخصة قيادة دولية'];

function carError(err: unknown): string {
  const m = (err as { message?: string })?.message ?? '';
  const max = /MAX_CARS:(\d+)/.exec(m);
  if (max) return `وصلت إلى حد باقتك (${max[1]} سيارات نشطة). أوقف سيارة أو رقِّ باقتك.`;
  if (/MAX_IMAGES/.test(m)) return 'الحد الأقصى 10 صور لكل سيارة.';
  return 'تعذّر حفظ السيارة، تحقق من الحقول وحاول مرة أخرى.';
}

/** Add or edit one car. Limits (active cars per plan, 10 images) are enforced by the database guards. */
export default function RentalCarForm({ officeId, car, onSaved, onCancel }: {
  officeId: string;
  car: RentalCar | null;
  onSaved: (car: RentalCar) => void;
  onCancel: () => void;
}) {
  const [images, setImages] = useState<string[]>(() => car?.images.map(i => i.url) ?? []);
  const [withDriver, setWithDriver] = useState(car?.with_driver_available ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const int = (k: string) => { const v = text(k).replace(/[,٬\s]/g, ''); if (!v) return null; const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : NaN; };

    const priceDay = int('price_day');
    const without = f.get('without_driver_available') === 'on';
    const driverPrice = int('driver_price_day');
    const nums = { priceDay, week: int('price_week'), month: int('price_month'), driverPrice, deposit: int('deposit_amount'), km: int('daily_km_limit'), extra: int('extra_km_price'), year: int('year'), seats: int('seats'), age: int('min_driver_age') };
    if (!text('make') || !text('model')) return setError('اكتب الشركة المصنّعة والموديل.');
    if (Object.values(nums).some(n => Number.isNaN(n))) return setError('الأرقام يجب أن تكون موجبة وبدون أحرف.');
    if (!priceDay) return setError('اكتب السعر اليومي بالليرة السورية.');
    if (!withDriver && !without) return setError('اختر «مع سائق» أو «بدون سائق» على الأقل.');
    if (withDriver && driverPrice === null) return setError('اكتب أجرة السائق اليومية (0 إن كانت مشمولة).');
    if (nums.year !== null && (nums.year < 1980 || nums.year > 2100)) return setError('سنة الصنع غير صحيحة.');
    if (nums.age !== null && (nums.age < 18 || nums.age > 80)) return setError('أقل عمر للسائق بين 18 و80.');

    const input: CarInput = {
      make: text('make'),
      model: text('model'),
      year: nums.year,
      body_type: text('body_type') || null,
      transmission: text('transmission') || null,
      fuel: text('fuel') || null,
      seats: nums.seats,
      color: text('color') || null,
      price_day: priceDay,
      price_week: nums.week || null,
      price_month: nums.month || null,
      with_driver_available: withDriver,
      driver_price_day: withDriver ? driverPrice : null,
      without_driver_available: without,
      deposit_amount: nums.deposit,
      daily_km_limit: nums.km || null,
      extra_km_price: nums.extra,
      insurance_type: text('insurance_type') as InsuranceType,
      min_driver_age: nums.age ?? 21,
      required_documents: f.getAll('required_documents').map(String),
      is_active: car?.is_active ?? true,
    };

    setBusy(true);
    try {
      const saved = car ? await updateRentalCar(car.id, input) : await createRentalCar(officeId, input);
      await setRentalCarImages(saved.id, images);
      onSaved({ ...saved, images: images.map((url, i) => ({ id: `${saved.id}-${i}`, url, order: i })) });
    } catch (err) {
      console.error('rental car save failed:', err);
      setError(carError(err));
    } finally {
      setBusy(false);
    }
  }

  const label = 'block font-label-lg text-label-lg mb-1';
  return (
    <form onSubmit={onSubmit} noValidate className="bg-surface-white border border-accent-yellow rounded-xl p-lg space-y-md" aria-label={car ? 'تعديل سيارة' : 'إضافة سيارة'}>
      <h3 className="font-headline-sm text-headline-sm">{car ? `تعديل ${car.make} ${car.model}` : 'إضافة سيارة'}</h3>
      <div className="grid grid-cols-2 gap-md">
        <label><span className={label}>الشركة *</span><input name="make" required defaultValue={car?.make} placeholder="كيا" className={inputCls} /></label>
        <label><span className={label}>الموديل *</span><input name="model" required defaultValue={car?.model} placeholder="ريو" className={inputCls} /></label>
        <label><span className={label}>سنة الصنع</span><input name="year" inputMode="numeric" defaultValue={car?.year ?? ''} className={inputCls} /></label>
        <label><span className={label}>اللون</span><input name="color" defaultValue={car?.color ?? ''} className={inputCls} /></label>
        <label><span className={label}>الهيكل</span>
          <select name="body_type" defaultValue={car?.body_type ?? ''} className={inputCls}>
            <option value="">—</option>
            {Object.entries(BODY_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label><span className={label}>ناقل الحركة</span>
          <select name="transmission" defaultValue={car?.transmission ?? ''} className={inputCls}>
            <option value="">—</option>
            {TRANSMISSION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label><span className={label}>الوقود</span>
          <select name="fuel" defaultValue={car?.fuel ?? ''} className={inputCls}>
            <option value="">—</option>
            {FUEL_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label><span className={label}>المقاعد</span><input name="seats" inputMode="numeric" defaultValue={car?.seats ?? ''} className={inputCls} /></label>
      </div>

      <fieldset className="space-y-sm">
        <legend className="font-headline-sm text-headline-sm mb-xs">الأسعار (ل.س)</legend>
        <div className="grid grid-cols-3 gap-sm">
          <label><span className={label}>يومي *</span><input name="price_day" inputMode="numeric" required defaultValue={car?.price_day ?? ''} className={inputCls} dir="ltr" /></label>
          <label><span className={label}>أسبوعي</span><input name="price_week" inputMode="numeric" defaultValue={car?.price_week ?? ''} className={inputCls} dir="ltr" /></label>
          <label><span className={label}>شهري</span><input name="price_month" inputMode="numeric" defaultValue={car?.price_month ?? ''} className={inputCls} dir="ltr" /></label>
        </div>
        <div className="flex flex-wrap gap-md">
          <label className="flex items-center gap-xs min-h-11"><input type="checkbox" name="without_driver_available" defaultChecked={car?.without_driver_available ?? true} className="w-5 h-5 accent-accent-yellow" /> بدون سائق</label>
          <label className="flex items-center gap-xs min-h-11"><input type="checkbox" checked={withDriver} onChange={e => setWithDriver(e.target.checked)} className="w-5 h-5 accent-accent-yellow" /> مع سائق</label>
        </div>
        {withDriver && (
          <label className="block max-w-xs"><span className={label}>أجرة السائق اليومية *</span><input name="driver_price_day" inputMode="numeric" defaultValue={car?.driver_price_day ?? ''} className={inputCls} dir="ltr" /></label>
        )}
      </fieldset>

      <fieldset className="grid grid-cols-2 gap-md">
        <legend className="font-headline-sm text-headline-sm mb-xs col-span-2">الشروط</legend>
        <label><span className={label}>التأمين</span>
          <select name="insurance_type" defaultValue={car?.insurance_type ?? 'بدون'} className={inputCls}>
            {INSURANCE.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </label>
        <label><span className={label}>مبلغ الضمان المسترد</span><input name="deposit_amount" inputMode="numeric" defaultValue={car?.deposit_amount ?? ''} className={inputCls} dir="ltr" /></label>
        <label><span className={label}>حد الكيلومترات اليومي</span><input name="daily_km_limit" inputMode="numeric" placeholder="بلا حد" defaultValue={car?.daily_km_limit ?? ''} className={inputCls} dir="ltr" /></label>
        <label><span className={label}>سعر الكم الإضافي</span><input name="extra_km_price" inputMode="numeric" defaultValue={car?.extra_km_price ?? ''} className={inputCls} dir="ltr" /></label>
        <label><span className={label}>أقل عمر للسائق</span><input name="min_driver_age" inputMode="numeric" defaultValue={car?.min_driver_age ?? 21} className={inputCls} dir="ltr" /></label>
        <div className="col-span-2">
          <span className={label}>الوثائق المطلوبة</span>
          <div className="flex flex-wrap gap-x-md">
            {DOCUMENTS.map(d => (
              <label key={d} className="flex items-center gap-xs min-h-11">
                <input type="checkbox" name="required_documents" value={d} defaultChecked={car?.required_documents.includes(d)} className="w-5 h-5 accent-accent-yellow" /> {d}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <ImageUploader
        maxImages={10}
        initialImages={car?.images.map(i => ({ url: i.url }))}
        onImageUpload={url => setImages(prev => [...prev, url].slice(0, 10))}
        onImageDelete={url => setImages(prev => prev.filter(u => u !== url))}
      />

      {error && <p role="alert" className="p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">{error}</p>}
      <div className="flex flex-wrap gap-sm">
        <button type="submit" disabled={busy} className="min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-60">{busy ? 'جارٍ الحفظ…' : 'حفظ السيارة'}</button>
        <button type="button" onClick={onCancel} className="min-h-11 px-lg rounded-lg border border-border-light font-bold">إلغاء</button>
      </div>
    </form>
  );
}
