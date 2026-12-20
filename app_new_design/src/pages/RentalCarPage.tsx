import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { fetchRentalCar } from '../lib/queries/rentals';
import { bodyLabel } from '../components/rentals/rentalLabels';
import { formatNumber, formatSyp } from '../lib/format';
import { getOptimizedImageUrl, imageSrcSet } from '../lib/imageUrl';
import { toLocalPhone, whatsappLink } from '../lib/phone';

type Car = NonNullable<Awaited<ReturnType<typeof fetchRentalCar>>>;

export default function RentalCarPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    setCar(undefined);
    fetchRentalCar(id)
      .then(c => { if (alive) { setCar(c); setActive(0); } })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [id, attempt]);

  if (error) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg"><LoadError onRetry={() => setAttempt(a => a + 1)} /></div>;
  if (car === undefined) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg" aria-busy="true">
        <div className="aspect-[4/3] md:aspect-[16/7] bg-surface-container rounded-xl animate-pulse mb-md" />
        <div className="h-8 w-2/3 bg-surface-container rounded animate-pulse mb-sm" />
        <div className="h-6 w-1/3 bg-surface-container rounded animate-pulse" />
      </div>
    );
  }
  if (car === null) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile py-xl text-center">
        <SEO title="السيارة غير متاحة" description="هذه السيارة غير متاحة للإيجار حالياً." url={`/rent/car/${id}`} />
        <Icon name="directions_car" className="text-5xl text-text-muted mb-sm" />
        <h1 className="font-headline-md text-headline-md mb-sm">هذه السيارة غير متاحة حالياً</h1>
        <Link to="/rent" className="inline-flex items-center min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold">تصفح سيارات أخرى</Link>
      </div>
    );
  }

  const title = `${car.make} ${car.model}${car.year ? ` ${car.year}` : ''}`;
  const office = car.office;
  const img = car.images[active]?.url;
  const wa = whatsappLink(office?.whatsapp || office?.phone);
  const prices: [string, number | null][] = [['يومي', car.price_day], ['أسبوعي', car.price_week], ['شهري', car.price_month]];
  const facts: [string, string, string | null][] = [
    ['directions_car', 'الهيكل', bodyLabel(car.body_type)],
    ['settings', 'ناقل الحركة', car.transmission],
    ['bolt', 'الوقود', car.fuel],
    ['group', 'المقاعد', car.seats ? String(car.seats) : null],
    ['visibility', 'اللون', car.color],
  ];
  const from = params.get('from');
  const to = params.get('to');

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO
        title={`${title} للإيجار${office ? ` - ${office.name}` : ''}`}
        description={`استأجر ${title} بسعر ${formatSyp(car.price_day)} في اليوم${office ? ` من ${office.name} في ${office.governorate}` : ''}.`}
        image={car.images[0]?.url}
        url={`/rent/car/${car.id}`}
        type="website"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: title }]} />

      {!car.is_active && (
        <p role="status" className="mb-md p-sm rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-sm text-body-sm">
          هذه السيارة موقوفة ولا تظهر للزوار.
        </p>
      )}

      <div className="grid md:grid-cols-[3fr_2fr] gap-lg">
        <section>
          <div className="aspect-[4/3] bg-surface-container rounded-xl overflow-hidden mb-sm">
            <img src={img ? getOptimizedImageUrl(img) : '/placeholder-car.svg'} srcSet={img ? imageSrcSet(img) : undefined}
              sizes="(min-width: 768px) 60vw, 100vw" alt={title} className="w-full h-full object-cover" />
          </div>
          {car.images.length > 1 && (
            <div className="flex gap-xs overflow-x-auto pb-xs">
              {car.images.map((im, i) => (
                <button key={im.id} type="button" onClick={() => setActive(i)} aria-label={`الصورة ${i + 1}`} aria-pressed={i === active}
                  className={`shrink-0 w-20 h-16 rounded-lg overflow-hidden border-2 ${i === active ? 'border-accent-yellow' : 'border-transparent'}`}>
                  <img src={getOptimizedImageUrl(im.url, 300)} alt="" className="w-full h-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section>
          <h1 className="font-headline-lg text-headline-lg mb-sm">{title}</h1>
          <div className="grid grid-cols-3 gap-xs mb-md">
            {prices.map(([label, v]) => (
              <div key={label} className={`rounded-xl border p-sm text-center ${label === 'يومي' ? 'border-accent-yellow bg-accent-yellow/10' : 'border-border-light bg-surface-white'}`}>
                <p className="font-label-md text-label-md text-text-muted dark:text-on-surface-variant">{label}</p>
                <p className={`font-bold ${label === 'يومي' ? 'text-headline-sm font-headline-sm' : 'text-body-md font-body-md'}`}>{v ? formatSyp(v) : '—'}</p>
              </div>
            ))}
          </div>

          <ul className="flex flex-wrap gap-xs mb-md">
            {car.without_driver_available && <li className="px-sm py-1 rounded-full bg-surface-container font-body-sm text-body-sm">بدون سائق</li>}
            {car.with_driver_available && (
              <li className="px-sm py-1 rounded-full bg-surface-container font-body-sm text-body-sm">
                مع سائق{car.driver_price_day ? ` (+${formatSyp(car.driver_price_day)} /يوم)` : ''}
              </li>
            )}
          </ul>

          <dl className="grid grid-cols-2 gap-sm mb-md">
            {facts.filter(f => f[2]).map(([icon, label, value]) => (
              <div key={label} className="flex items-center gap-xs">
                <Icon name={icon} className="text-text-muted text-[20px]" />
                <dt className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{label}:</dt>
                <dd className="font-body-sm text-body-sm font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="bg-surface-white border border-border-light rounded-xl p-md mb-md space-y-xs font-body-sm text-body-sm">
            <h2 className="font-headline-sm text-headline-sm mb-xs">شروط الإيجار</h2>
            <p><span className="text-text-muted dark:text-on-surface-variant">التأمين: </span><strong>{car.insurance_type}</strong></p>
            <p><span className="text-text-muted dark:text-on-surface-variant">مبلغ الضمان المسترد: </span><strong>{car.deposit_amount ? formatSyp(car.deposit_amount) : 'لا يوجد'}</strong></p>
            <p>
              <span className="text-text-muted dark:text-on-surface-variant">المسافة: </span>
              <strong>{car.daily_km_limit ? `${formatNumber(car.daily_km_limit)} كم يومياً` : 'غير محدودة'}</strong>
              {car.daily_km_limit && car.extra_km_price ? <span> — كل كم إضافي {formatSyp(car.extra_km_price)}</span> : null}
            </p>
            <p><span className="text-text-muted dark:text-on-surface-variant">أقل عمر للسائق: </span><strong>{car.min_driver_age} سنة</strong></p>
            {car.required_documents.length > 0 && (
              <div>
                <p className="text-text-muted dark:text-on-surface-variant">الوثائق المطلوبة:</p>
                <ul className="list-disc ps-lg">{car.required_documents.map(d => <li key={d}>{d}</li>)}</ul>
              </div>
            )}
          </div>

          {/* P3-03 replaces this with the request form (server-side estimate and notification). */}
          <div className="bg-surface-white border border-border-light rounded-xl p-md mb-md">
            <h2 className="font-headline-sm text-headline-sm mb-xs">طلب الحجز</h2>
            {(from || to) && (
              <p className="font-body-sm text-body-sm mb-xs">
                <Icon name="calendar_today" className="text-[16px] align-middle" /> {from || '—'} ← {to || '—'}
              </p>
            )}
            <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-sm">
              نموذج الحجز عبر كارنا قادم قريباً. حالياً تواصل مع المكتب مباشرة لتأكيد التوفر والسعر.
            </p>
            <div className="flex flex-wrap gap-sm">
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-[140px] min-h-11 inline-flex items-center justify-center gap-xs rounded-lg bg-accent-yellow text-black font-bold">
                  <Icon name="chat" /> واتساب
                </a>
              )}
              {office?.phone && (
                <a href={`tel:${toLocalPhone(office.phone)}`} className="flex-1 min-w-[140px] min-h-11 inline-flex items-center justify-center gap-xs rounded-lg border border-border-light font-bold">
                  <Icon name="call" /> اتصال
                </a>
              )}
            </div>
          </div>

          {office && (
            <Link to={`/rent/office/${office.slug}`} className="flex items-center gap-sm bg-surface-white border border-border-light rounded-xl p-md hover:border-accent-yellow">
              <div className="w-12 h-12 rounded-full bg-surface-container overflow-hidden flex items-center justify-center shrink-0">
                {office.logo_url ? <img src={office.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon name="storefront" />}
              </div>
              <div className="min-w-0">
                <p className="font-bold flex items-center gap-xs">
                  <span className="truncate">{office.name}</span>
                  {office.verified && <Icon name="verified" className="text-accent-yellow text-[18px]" label="مكتب موثّق" />}
                </p>
                <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{office.governorate}{office.address ? ` — ${office.address}` : ''}</p>
              </div>
              <Icon name="chevron_left" className="ms-auto text-text-muted" />
            </Link>
          )}
        </section>
      </div>
    </div>
  );
}
