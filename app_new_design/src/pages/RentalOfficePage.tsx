import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { SkeletonGrid } from '../components/ui/Skeletons';
import RentalCarCard from '../components/rentals/RentalCarCard';
import {
  fetchRentalOfficeBySlug, fetchOfficeCars, fetchOfficeServices, fetchOfficeReviews, SERVICE_LABELS,
  type RentalOffice, type RentalCar, type OfficeServiceRow, type RentalReview,
} from '../lib/queries/rentals';
import { toLocalPhone, whatsappLink } from '../lib/phone';

interface Data { office: RentalOffice; cars: RentalCar[]; services: OfficeServiceRow[]; reviews: RentalReview[] }

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY', { timeZone: 'Asia/Damascus', year: 'numeric', month: 'long' });

export default function RentalOfficePage() {
  const { slug = '' } = useParams();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    setData(undefined);
    (async () => {
      const office = await fetchRentalOfficeBySlug(slug);
      if (!office) return null;
      const [cars, services, reviews] = await Promise.all([
        fetchOfficeCars(office.id), fetchOfficeServices(office.id), fetchOfficeReviews(office.id),
      ]);
      return { office, cars, services, reviews };
    })()
      .then(d => { if (alive) setData(d); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [slug, attempt]);

  if (error) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg"><LoadError onRetry={() => setAttempt(a => a + 1)} /></div>;
  if (data === undefined) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg" aria-busy="true">
        <div className="h-24 bg-surface-container rounded-xl animate-pulse mb-lg" />
        <SkeletonGrid count={3} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md" />
      </div>
    );
  }
  if (data === null) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile py-xl text-center">
        <SEO title="المكتب غير موجود" description="مكتب التأجير غير موجود أو غير متاح حالياً." url={`/rent/office/${slug}`} />
        <Icon name="storefront" className="text-5xl text-text-muted mb-sm" />
        <h1 className="font-headline-md text-headline-md mb-sm">مكتب التأجير غير متاح</h1>
        <Link to="/rent" className="inline-flex items-center min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold">تصفح السيارات</Link>
      </div>
    );
  }

  const { office, cars, services, reviews } = data;
  const wa = whatsappLink(office.whatsapp || office.phone);
  const mapUrl = office.lat != null && office.lng != null ? `https://www.google.com/maps/search/?api=1&query=${office.lat},${office.lng}` : null;
  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO
        title={`${office.name} - تأجير سيارات في ${office.governorate}`}
        description={office.description?.slice(0, 155) || `${office.name}: مكتب تأجير سيارات في ${office.governorate}. تصفح الأسطول والأسعار اليومية بالليرة السورية.`}
        image={office.logo_url ?? undefined}
        url={`/rent/office/${office.slug}`}
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: office.name }]} />

      {office.status !== 'approved' && (
        <p role="status" className="mb-md p-sm rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-sm text-body-sm">
          هذه الصفحة لا تظهر للزوار حتى يوافق فريق كارنا على المكتب.
        </p>
      )}

      <section className="bg-surface-white border border-border-light rounded-xl p-lg mb-lg">
        <div className="flex items-start gap-md mb-md">
          <div className="w-16 h-16 rounded-full bg-surface-container overflow-hidden flex items-center justify-center shrink-0">
            {office.logo_url ? <img src={office.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon name="storefront" className="text-3xl" />}
          </div>
          <div className="min-w-0">
            <h1 className="font-headline-lg text-headline-lg flex items-center gap-xs flex-wrap">
              {office.name}
              {office.verified && (
                <span className="inline-flex items-center gap-0.5 px-sm py-0.5 rounded-full bg-accent-yellow/20 text-body-sm font-body-sm font-bold">
                  <Icon name="verified" className="text-[16px]" /> موثّق
                </span>
              )}
            </h1>
            <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant flex items-center gap-xs">
              <Icon name="location_on" className="text-[18px]" /> {office.governorate}{office.address ? ` — ${office.address}` : ''}
            </p>
            {avg !== null && (
              <p className="font-body-sm text-body-sm flex items-center gap-xs mt-xs">
                <Icon name="star" fill className="text-accent-yellow text-[18px]" /> {avg.toFixed(1)} ({reviews.length} تقييم)
              </p>
            )}
          </div>
        </div>
        {office.description && <p className="font-body-md text-body-md whitespace-pre-line mb-md">{office.description}</p>}
        <div className="flex flex-wrap gap-sm">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="min-h-11 px-lg inline-flex items-center gap-xs rounded-lg bg-accent-yellow text-black font-bold">
              <Icon name="chat" /> واتساب
            </a>
          )}
          {office.phone && (
            <a href={`tel:${toLocalPhone(office.phone)}`} className="min-h-11 px-lg inline-flex items-center gap-xs rounded-lg border border-border-light font-bold">
              <Icon name="call" /> {toLocalPhone(office.phone)}
            </a>
          )}
          {mapUrl && (
            <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="min-h-11 px-lg inline-flex items-center gap-xs rounded-lg border border-border-light font-bold">
              <Icon name="map" /> الموقع على الخريطة <Icon name="open_in_new" className="text-[16px]" />
            </a>
          )}
        </div>
      </section>

      {services.length > 0 && (
        <section className="mb-lg">
          <h2 className="font-headline-md text-headline-md mb-sm">خدمات المكتب</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            {services.map(s => (
              <li key={s.service} className="bg-surface-white border border-border-light rounded-xl p-md flex items-start gap-sm">
                <Icon name="check_circle" className="text-accent-yellow shrink-0" />
                <div>
                  <p className="font-bold">{SERVICE_LABELS[s.service]}</p>
                  {s.price_note && <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{s.price_note}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-lg">
        <h2 className="font-headline-md text-headline-md mb-sm">الأسطول ({cars.length})</h2>
        {cars.length === 0 ? (
          <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant">لا توجد سيارات معروضة حالياً.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md">
            {cars.map(c => <RentalCarCard key={c.id} car={c} showOffice={false} />)}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-headline-md text-headline-md mb-sm">التقييمات</h2>
        {reviews.length === 0 ? (
          <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant">لا توجد تقييمات بعد. التقييم متاح فقط لمن أتمّ إيجاراً عبر كارنا.</p>
        ) : (
          <ul className="space-y-sm">
            {reviews.map(r => (
              <li key={r.id} className="bg-surface-white border border-border-light rounded-xl p-md">
                <p className="flex items-center gap-0.5 mb-xs" aria-label={`${r.rating} من 5`}>
                  {Array.from({ length: 5 }, (_, i) => <Icon key={i} name="star" fill={i < r.rating} className={`text-[18px] ${i < r.rating ? 'text-accent-yellow' : 'text-text-muted'}`} />)}
                  <span className="ms-sm font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{fmtDate(r.created_at)}</span>
                </p>
                {r.comment && <p className="font-body-md text-body-md">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
