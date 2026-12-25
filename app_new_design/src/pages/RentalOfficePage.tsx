import { COUNT, formatCount } from '../lib/format';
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
import { MIN_REVIEWS_FOR_RATING } from '../lib/workshopRating';
import { BTN_OUTLINE, BTN_PRIMARY, CARD, H1, H2, PAGE } from '../components/ui/styles';
import { toLocalPhone, whatsappLink } from '../lib/phone';

interface Data { office: RentalOffice; cars: RentalCar[]; services: OfficeServiceRow[]; reviews: RentalReview[] }

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', year: 'numeric', month: 'long' });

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
      <div className={PAGE} aria-busy="true">
        <div className="h-24 bg-surface-container rounded-xl animate-pulse mb-lg" />
        <SkeletonGrid count={3} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md" />
      </div>
    );
  }
  if (data === null) {
    return (
      <div className={PAGE}>
        <SEO title="المكتب غير موجود" description="مكتب التأجير غير موجود أو غير متاح حالياً." url={`/rent/office/${slug}`} />
        <h1 className={`${H1} mb-md`}>مكتب التأجير غير متاح</h1>
        <Link to="/rent" className={BTN_PRIMARY}>تصفح السيارات</Link>
      </div>
    );
  }

  const { office, cars, services, reviews } = data;
  const wa = whatsappLink(office.whatsapp || office.phone);
  const mapUrl = office.lat != null && office.lng != null ? `https://www.google.com/maps/search/?api=1&query=${office.lat},${office.lng}` : null;
  // Same rule as the workshops: no average from one or two reviews.
  const avg = reviews.length >= MIN_REVIEWS_FOR_RATING ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;

  return (
    <div className={PAGE}>
      <SEO
        title={`${office.name} - تأجير سيارات في ${office.governorate}`}
        description={office.description?.slice(0, 155) || `${office.name}: مكتب تأجير سيارات في ${office.governorate}. تصفح الأسطول والأسعار اليومية بالليرة السورية.`}
        image={office.logo_url ?? undefined}
        url={`/rent/office/${office.slug}`}
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: office.name }]} className="mb-sm" />

      {office.status !== 'approved' && (
        <p role="status" className="mb-md p-sm rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-sm text-body-sm">
          هذه الصفحة لا تظهر للزوار حتى يوافق فريق كارنا على المكتب.
        </p>
      )}

      <section className={`${CARD} p-sm md:p-lg mb-lg`}>
        <div className="flex items-start gap-md mb-md">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-xl bg-surface-container overflow-hidden flex items-center justify-center shrink-0">
            {office.logo_url ? <img src={office.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon name="storefront" className="text-3xl" />}
          </div>
          <div className="min-w-0">
            <h1 className={`${H1} flex items-center gap-x-xs flex-wrap`}>
              {office.name}
              {office.verified && (
                <span className="inline-flex items-center gap-1 text-[14px] leading-6 font-medium text-on-surface">
                  <Icon name="verified" className="text-[20px] text-primary" /> موثّق
                </span>
              )}
            </h1>
            <p className="text-body-md text-on-surface-variant">
              {office.governorate}{office.address ? ` — ${office.address}` : ''}
            </p>
            {avg !== null && (
              <p className="text-[15px] leading-7 text-on-surface flex items-center gap-xs mt-xs">
                <Icon name="star" fill className="text-accent-yellow text-[18px]" /> {avg.toFixed(1)} ({formatCount(reviews.length, COUNT.review)})
              </p>
            )}
          </div>
        </div>
        {office.description && <p className="text-body-md text-on-surface whitespace-pre-line max-w-3xl mb-md">{office.description}</p>}
        <div className="flex flex-wrap gap-sm">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className={`${BTN_PRIMARY} w-full sm:w-auto`}>
              <Icon name="chat" /> واتساب
            </a>
          )}
          {office.phone && (
            <a href={`tel:${toLocalPhone(office.phone)}`} className={`${BTN_OUTLINE} w-full sm:w-auto`}>
              <Icon name="call" /> <span dir="ltr">{toLocalPhone(office.phone)}</span>
            </a>
          )}
          {mapUrl && (
            <a href={mapUrl} target="_blank" rel="noopener noreferrer" className={`${BTN_OUTLINE} w-full sm:w-auto`}>
              <Icon name="map" /> الموقع على الخريطة <Icon name="open_in_new" className="text-[16px]" />
            </a>
          )}
        </div>
      </section>

      {services.length > 0 && (
        <section className="mb-lg">
          <h2 className={`${H2} mb-sm`}>خدمات المكتب</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-lg border-t border-border-light">
            {services.map(s => (
              <li key={s.service} className="py-sm border-b border-border-light flex items-start gap-xs">
                <Icon name="check" className="text-primary text-[20px] mt-1 shrink-0" />
                <div>
                  <p className="text-[16px] leading-7 font-bold text-text-primary">{SERVICE_LABELS[s.service]}</p>
                  {s.price_note && <p className="font-body-sm text-body-sm text-on-surface-variant">{s.price_note}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-lg">
        <h2 className={`${H2} mb-sm`}>الأسطول ({cars.length})</h2>
        {cars.length === 0 ? (
          <p className="font-body-md text-body-md text-on-surface-variant">لا توجد سيارات معروضة حالياً.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md">
            {cars.map(c => <RentalCarCard key={c.id} car={c} showOffice={false} />)}
          </div>
        )}
      </section>

      <section>
        <h2 className={`${H2} mb-sm`}>التقييمات</h2>
        {reviews.length === 0 ? (
          <p className="font-body-md text-body-md text-on-surface-variant">لا توجد تقييمات بعد. التقييم متاح فقط لمن أتمّ إيجاراً عبر كارنا.</p>
        ) : (
          <ul className="space-y-sm">
            {reviews.map(r => (
              <li key={r.id} className={`${CARD} p-sm md:p-md`}>
                <p className="flex items-center gap-0.5 mb-xs" aria-label={`${r.rating} من 5`}>
                  {Array.from({ length: 5 }, (_, i) => <Icon key={i} name="star" fill={i < r.rating} className={`text-[18px] ${i < r.rating ? 'text-accent-yellow' : 'text-outline'}`} />)}
                  <span className="ms-sm font-body-sm text-body-sm text-on-surface-variant">{fmtDate(r.created_at)}</span>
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
