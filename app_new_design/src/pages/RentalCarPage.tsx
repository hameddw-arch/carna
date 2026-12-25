import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { fetchRentalCar } from '../lib/queries/rentals';
import { bodyLabel } from '../components/rentals/rentalLabels';
import RentalBookingForm from '../components/rentals/RentalBookingForm';
import { formatNumber, formatSyp } from '../lib/format';
import CarGallery from '../components/listing/CarGallery';
import { BTN_OUTLINE, BTN_PRIMARY, CARD, H1, H2, PAGE } from '../components/ui/styles';
import { toLocalPhone, whatsappLink } from '../lib/phone';

const ROW = 'flex justify-between gap-md py-2 border-b border-border-light text-[15px] leading-7';

type Car = NonNullable<Awaited<ReturnType<typeof fetchRentalCar>>>;

export default function RentalCarPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    setCar(undefined);
    fetchRentalCar(id)
      .then(c => { if (alive) setCar(c) })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [id, attempt]);

  if (error) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg"><LoadError onRetry={() => setAttempt(a => a + 1)} /></div>;
  if (car === undefined) {
    return (
      <div className={PAGE} aria-busy="true">
        <div className="aspect-[4/3] md:aspect-[16/7] bg-surface-container rounded-xl animate-pulse mb-md" />
        <div className="h-8 w-2/3 bg-surface-container rounded animate-pulse mb-sm" />
        <div className="h-6 w-1/3 bg-surface-container rounded animate-pulse" />
      </div>
    );
  }
  if (car === null) {
    return (
      <div className={PAGE}>
        <SEO title="السيارة غير متاحة" description="هذه السيارة غير متاحة للإيجار حالياً." url={`/rent/car/${id}`} />
        <h1 className={`${H1} mb-md`}>هذه السيارة غير متاحة حالياً</h1>
        <Link to="/rent" className={BTN_PRIMARY}>تصفح سيارات أخرى</Link>
      </div>
    );
  }

  const title = `${car.make} ${car.model}${car.year ? ` ${car.year}` : ''}`;
  const office = car.office;
  const wa = whatsappLink(office?.whatsapp || office?.phone);
  const driver = car.with_driver_available
    ? `${car.without_driver_available ? 'مع سائق أو بدونه' : 'مع سائق فقط'}${car.driver_price_day ? ` (السائق +${formatSyp(car.driver_price_day)} /يوم)` : ''}`
    : 'بدون سائق';
  const facts: [string, string | null][] = [
    ['الهيكل', bodyLabel(car.body_type)],
    ['ناقل الحركة', car.transmission],
    ['الوقود', car.fuel],
    ['المقاعد', car.seats ? String(car.seats) : null],
    ['اللون', car.color],
    ['السائق', driver],
  ];
  const terms: [string, string][] = [
    ['التأمين', car.insurance_type],
    ['مبلغ الضمان المسترد', car.deposit_amount ? formatSyp(car.deposit_amount) : 'لا يوجد'],
    ['المسافة', car.daily_km_limit
      ? `${formatNumber(car.daily_km_limit)} كم يومياً${car.extra_km_price ? `، وكل كم إضافي ${formatSyp(car.extra_km_price)}` : ''}`
      : 'غير محدودة'],
    ['أقل عمر للسائق', `${car.min_driver_age} سنة`],
  ];
  const from = params.get('from');
  const to = params.get('to');

  return (
    <div className={PAGE}>
      <SEO
        title={`${title} للإيجار${office ? ` - ${office.name}` : ''}`}
        description={`استأجر ${title} بسعر ${formatSyp(car.price_day)} في اليوم${office ? ` من ${office.name} في ${office.governorate}` : ''}.`}
        image={car.images[0]?.url}
        url={`/rent/car/${car.id}`}
        type="website"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: title }]} className="mb-sm" />

      {!car.is_active && (
        <p role="status" className="mb-md p-sm rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-sm text-body-sm">
          هذه السيارة موقوفة ولا تظهر للزوار.
        </p>
      )}

      {/* Phone order: photos, price, terms, booking. From 768px the price and booking sit beside the photos. */}
      <div className="flex flex-col gap-lg md:grid md:grid-cols-[3fr_2fr] md:items-start">
        <div className="contents md:flex md:flex-col md:gap-lg md:min-w-0">
          <div className="order-1 min-w-0">
            <CarGallery key={car.id} images={car.images.map(i => i.url)} title={title} emptyText="لم يضف المكتب صوراً" />
          </div>

          <section className="order-3">
            <h2 className={`${H2} mb-xs`}>المواصفات</h2>
            <dl className="border-t border-border-light">
              {facts.filter(f => f[1]).map(([label, value]) => (
                <div key={label} className={ROW}>
                  <dt className="text-on-surface-variant">{label}</dt>
                  <dd className="font-bold text-on-surface">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="order-4">
            <h2 className={`${H2} mb-xs`}>شروط الإيجار</h2>
            <dl className="border-t border-border-light">
              {terms.map(([label, value]) => (
                <div key={label} className={ROW}>
                  <dt className="text-on-surface-variant">{label}</dt>
                  <dd className="font-bold text-on-surface text-end">{value}</dd>
                </div>
              ))}
            </dl>
            {car.required_documents.length > 0 && (
              <div className="mt-sm text-[15px] leading-7">
                <p className="text-on-surface-variant">الوثائق المطلوبة:</p>
                <ul className="list-disc ps-lg text-on-surface">{car.required_documents.map(d => <li key={d}>{d}</li>)}</ul>
              </div>
            )}
          </section>
        </div>

        <div className="contents md:flex md:flex-col md:gap-lg md:min-w-0">
          <section className="order-2">
            <h1 className={`${H1} mb-xs`}>{title}</h1>
            <p>
              <span className="text-[28px] leading-10 font-bold text-text-primary tabular-nums">{formatSyp(car.price_day)}</span>
              <span className="text-body-md text-on-surface-variant"> /يوم</span>
            </p>
            {(car.price_week || car.price_month) && (
              <p className="flex flex-wrap gap-x-md text-[15px] leading-7 text-on-surface-variant tabular-nums">
                {car.price_week && <span>أسبوعي: <strong className="text-on-surface">{formatSyp(car.price_week)}</strong></span>}
                {car.price_month && <span>شهري: <strong className="text-on-surface">{formatSyp(car.price_month)}</strong></span>}
              </p>
            )}
          </section>

          <div className="order-5">
            <RentalBookingForm
              key={car.id}
              car={car}
              carTitle={title}
              initialFrom={from}
              initialTo={to}
              initialDriver={params.get('driver') === 'with' ? 'with' : params.get('driver') === 'without' ? 'without' : null}
            />
          </div>

          {(wa || office?.phone) && (
            <div className="order-6 flex flex-wrap gap-sm">
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={`${BTN_OUTLINE} flex-1 min-w-[140px] whitespace-nowrap !px-sm`}>
                  <Icon name="chat" /> واتساب المكتب
                </a>
              )}
              {office?.phone && (
                <a href={`tel:${toLocalPhone(office.phone)}`} className={`${BTN_OUTLINE} flex-1 min-w-[140px]`}>
                  <Icon name="call" /> اتصال
                </a>
              )}
            </div>
          )}

          {office && (
            <Link to={`/rent/office/${office.slug}`} className={`${CARD} order-7 flex items-center gap-sm p-3 md:p-sm hover:border-outline`}>
              <div className="w-12 h-12 rounded-lg bg-surface-container overflow-hidden flex items-center justify-center shrink-0">
                {office.logo_url ? <img src={office.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon name="storefront" />}
              </div>
              <div className="min-w-0">
                <p className="text-[17px] leading-7 font-bold text-text-primary flex items-center gap-xs">
                  <span className="truncate">{office.name}</span>
                  {office.verified && <Icon name="verified" className="text-primary text-[18px] shrink-0" label="مكتب موثّق" />}
                </p>
                <p className="text-[14px] leading-6 text-on-surface-variant">{office.governorate}{office.address ? ` — ${office.address}` : ''}</p>
              </div>
              <Icon name="chevron_left" className="ms-auto shrink-0 text-on-surface-variant" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
