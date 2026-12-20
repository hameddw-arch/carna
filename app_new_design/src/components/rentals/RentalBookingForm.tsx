import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from '../Icon';
import { useAuth } from '../../contexts/AuthContext';
import {
  estimateRental, createRentalRequest, rentalErrorMessage, bookingWhatsAppText,
  type RentalCar, type RentalEstimate, type CreatedRentalRequest,
} from '../../lib/queries/rentals';
import { formatSyp } from '../../lib/format';
import { toLocalPhone, whatsappLink } from '../../lib/phone';

// P3-03: request form on /rent/car/:id. No payment: the estimate is computed on the
// server, the request is saved, then the customer sends it to the office on WhatsApp.

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function damascusToday(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date());
}

function plusDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** ": 1 شهر + 1 أسبوع" when a week or month price was used, else empty. */
function breakdown(e: RentalEstimate): string {
  if (!e.months && !e.weeks) return '';
  const parts = [
    e.months ? `${e.months} شهر` : '',
    e.weeks ? `${e.weeks} أسبوع` : '',
    e.days ? `${e.days} يوم` : '',
  ].filter(Boolean);
  return `: ${parts.join(' + ')}`;
}

interface Props {
  car: RentalCar;
  carTitle: string;
  initialFrom?: string | null;
  initialTo?: string | null;
  initialDriver?: 'with' | 'without' | null;
}

export default function RentalBookingForm({ car, carTitle, initialFrom, initialTo, initialDriver }: Props) {
  const { user } = useAuth();
  const location = useLocation();
  const today = damascusToday();
  const validFrom = initialFrom && ISO.test(initialFrom) && initialFrom >= today ? initialFrom : today;
  const validTo = initialTo && ISO.test(initialTo) && initialTo >= validFrom ? initialTo : plusDays(validFrom, 1);
  const driverDefault = car.without_driver_available ? (initialDriver === 'with' && car.with_driver_available) : true;

  const [pickup, setPickup] = useState(validFrom);
  const [ret, setRet] = useState(validTo);
  const [withDriver, setWithDriver] = useState<boolean>(driverDefault);
  const [pickupLocation, setPickupLocation] = useState('');
  const [isExpat, setIsExpat] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [notes, setNotes] = useState('');
  const [estimate, setEstimate] = useState<RentalEstimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<CreatedRentalRequest | null>(null);

  useEffect(() => { if (user?.name && !name) setName(user.name); }, [user, name]);

  useEffect(() => {
    if (!ISO.test(pickup) || !ISO.test(ret)) { setEstimate(null); return; }
    let alive = true;
    const t = window.setTimeout(() => {
      estimateRental(car.id, pickup, ret, withDriver)
        .then(e => { if (alive) { setEstimate(e); setEstimateError(null); } })
        .catch(err => { if (alive) { setEstimate(null); setEstimateError(rentalErrorMessage(err)); } });
    }, 300);
    return () => { alive = false; window.clearTimeout(t); };
  }, [car.id, pickup, ret, withDriver]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await createRentalRequest({ carId: car.id, pickup, ret, withDriver, pickupLocation, notes, isExpat, name });
      setDone(res);
    } catch (err) {
      setSubmitError(rentalErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const notice = (
    <p className="flex gap-xs items-start mt-sm p-sm rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-sm text-body-sm">
      <Icon name="info" className="text-[18px] shrink-0 mt-[2px]" />
      <span>الدفع والتأمين يتم مباشرة مع المكتب. لا تحوّل أي مبلغ قبل تأكيد المكتب.</span>
    </p>
  );

  if (done) {
    const text = bookingWhatsAppText({
      id: done.id, carTitle, pickup, ret, withDriver, pickupLocation,
      name: done.customer_name, phone: toLocalPhone(done.customer_phone),
    });
    const wa = whatsappLink(done.office_whatsapp);
    return (
      <div className="bg-surface-white border border-accent-yellow rounded-xl p-md mb-md" role="status">
        <h2 className="font-headline-sm text-headline-sm mb-xs flex items-center gap-xs">
          <Icon name="check_circle" className="text-accent-yellow" /> تم حفظ طلبك
        </h2>
        <p className="font-body-sm text-body-sm mb-xs">
          رقم الطلب: <strong dir="ltr">#{done.id.slice(0, 8)}</strong> · التقدير: <strong>{formatSyp(done.estimate.total)}</strong>
        </p>
        <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-sm">
          وصل إشعار للمكتب. أرسل الطلب على واتساب المكتب لتسريع التأكيد، وستجد حالته في «حجوزاتي».
        </p>
        <div className="flex flex-wrap gap-sm">
          {wa && (
            <a href={`${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
              className="flex-1 min-w-[160px] min-h-11 inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold">
              <Icon name="chat" /> أرسل الطلب على واتساب
            </a>
          )}
          <Link to="/dashboard/rentals" className="flex-1 min-w-[140px] min-h-11 inline-flex items-center justify-center gap-xs rounded-lg border border-border-light font-bold">
            <Icon name="receipt_long" /> حجوزاتي
          </Link>
        </div>
        {notice}
      </div>
    );
  }

  const field = 'w-full min-h-11 px-sm rounded-lg border border-border-light bg-surface-white dark:bg-surface-container font-body-md text-body-md';
  const label = 'block font-label-md text-label-md mb-1';

  return (
    <form onSubmit={submit} className="bg-surface-white border border-border-light rounded-xl p-md mb-md" aria-labelledby="booking-title">
      <h2 id="booking-title" className="font-headline-sm text-headline-sm mb-sm">طلب الحجز</h2>

      <div className="grid grid-cols-2 gap-sm mb-sm">
        <div>
          <label htmlFor="bk-from" className={label}>تاريخ الاستلام</label>
          <input id="bk-from" type="date" required min={today} value={pickup} className={field}
            onChange={e => { const v = e.target.value; setPickup(v); if (ISO.test(v) && ret < v) setRet(v); }} />
        </div>
        <div>
          <label htmlFor="bk-to" className={label}>تاريخ التسليم</label>
          <input id="bk-to" type="date" required min={pickup || today} value={ret} className={field}
            onChange={e => setRet(e.target.value)} />
        </div>
      </div>

      {car.with_driver_available && car.without_driver_available ? (
        <fieldset className="mb-sm">
          <legend className={label}>السائق</legend>
          <div className="grid grid-cols-2 gap-xs">
            {[false, true].map(v => (
              <label key={String(v)} className={`min-h-11 flex items-center justify-center gap-xs rounded-lg border cursor-pointer font-body-sm text-body-sm ${withDriver === v ? 'border-accent-yellow bg-accent-yellow/10 font-bold' : 'border-border-light'}`}>
                <input type="radio" name="bk-driver" className="sr-only" checked={withDriver === v} onChange={() => setWithDriver(v)} />
                {v ? 'مع سائق' : 'بدون سائق'}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="mb-sm font-body-sm text-body-sm">{car.with_driver_available ? 'تؤجَّر مع سائق فقط' : 'تؤجَّر بدون سائق'}</p>
      )}

      <div className="mb-sm">
        <label htmlFor="bk-loc" className={label}>مكان الاستلام</label>
        <input id="bk-loc" type="text" maxLength={200} value={pickupLocation} onChange={e => setPickupLocation(e.target.value)}
          placeholder="مثال: مطار دمشق الدولي، أو عنوان المكتب" className={field} />
      </div>

      <label className="flex items-center gap-xs mb-sm min-h-11 font-body-sm text-body-sm cursor-pointer">
        <input type="checkbox" checked={isExpat} onChange={e => setIsExpat(e.target.checked)} className="w-5 h-5 accent-accent-yellow" />
        أنا مغترب أزور سوريا
      </label>

      <div className="rounded-lg bg-surface-container p-sm mb-sm font-body-sm text-body-sm" aria-live="polite">
        {estimate ? (
          <>
            <p className="flex justify-between gap-xs">
              <span>الإيجار ({estimate.rental_days} {estimate.rental_days === 1 ? 'يوم' : 'أيام'}{breakdown(estimate)})</span>
              <span className="whitespace-nowrap">{formatSyp(estimate.rent)}</span>
            </p>
            {estimate.driver > 0 && <p className="flex justify-between gap-xs"><span>السائق</span><span className="whitespace-nowrap">{formatSyp(estimate.driver)}</span></p>}
            <p className="flex justify-between gap-xs font-bold text-body-md mt-xs"><span>التقدير</span><span className="whitespace-nowrap">{formatSyp(estimate.total)}</span></p>
            <p className="text-text-muted dark:text-on-surface-variant mt-xs">السعر النهائي يؤكده المكتب{car.deposit_amount ? `، ومبلغ الضمان ${formatSyp(car.deposit_amount)} يُدفع للمكتب ويُسترد.` : '.'}</p>
          </>
        ) : estimateError ? (
          <p className="text-error">{estimateError}</p>
        ) : (
          <p className="text-text-muted dark:text-on-surface-variant">اختر التاريخين لرؤية السعر التقديري.</p>
        )}
      </div>

      {!user ? (
        <Link to="/login" state={{ from: location.pathname + location.search }}
          className="w-full min-h-11 inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold">
          <Icon name="account_circle" /> سجّل الدخول لإرسال الطلب
        </Link>
      ) : !user.phone ? (
        <Link to="/account-settings" className="w-full min-h-11 inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold">
          <Icon name="call" /> أضف رقم هاتفك لإرسال الطلب
        </Link>
      ) : (
        <>
          <div className="mb-sm">
            <label htmlFor="bk-name" className={label}>الاسم</label>
            <input id="bk-name" type="text" required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} className={field} autoComplete="name" />
            <p className="mt-1 font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">
              سيصل للمكتب رقم هاتف حسابك: <span dir="ltr">{toLocalPhone(user.phone)}</span>
            </p>
          </div>
          <div className="mb-sm">
            <label htmlFor="bk-notes" className={label}>ملاحظات (اختياري)</label>
            <textarea id="bk-notes" rows={2} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} className={`${field} py-xs`} />
          </div>
          {submitError && <p role="alert" className="mb-sm text-error font-body-sm text-body-sm">{submitError}</p>}
          <button type="submit" disabled={submitting || !estimate}
            className="w-full min-h-11 inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-60">
            <Icon name="send" /> {submitting ? 'جارٍ الإرسال…' : 'أرسل طلب الحجز'}
          </button>
        </>
      )}
      {notice}
    </form>
  );
}
