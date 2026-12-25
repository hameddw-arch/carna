import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { fetchListing, incrementListingViews, startListingChat, chatErrorMessage } from '../lib/queries/index';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import ListingContactActions from '../components/listing/ListingContactActions';
import { formatKm, formatPrice, formatPriceAlt } from '../lib/format';
import { useExchangeRate } from '../hooks/useExchangeRate';
import {
  ACCIDENT_HISTORY_LABELS,
  BODY_TYPE_LABELS,
  CONDITION_LABELS,
  CUSTOMS_STATUS_LABELS,
  PAINT_STATUS_LABELS,
  PLATE_TYPE_LABELS,
  labelOf,
} from '../lib/listingFields';
import Icon from '../components/Icon';
import { addToCompare, isInCompare, getCompare } from '../lib/compare';
import NotFound from './NotFound';
import { isMissingRowError } from '../lib/notFound';
import { getOptimizedImageUrl, imageSrcSet } from '../lib/imageUrl';
import AdSlot from '../components/AdSlot';
import ReportListingDialog from '../components/ReportListingDialog';

export default function CarDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Keyed by listing id so the state doesn't carry over to the next car page.
  const [comparedId, setComparedId] = useState<string | null>(null);
  const [compareFullId, setCompareFullId] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [activeImg, setActiveImg] = useState(0);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const sypPerUsd = useExchangeRate();

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setMissing(false);
    fetchListing(id)
      .then(data => {
        setListing(data);
        incrementListingViews(id).catch(err => console.warn('View count update failed:', err));
      })
      .catch(err => (isMissingRowError(err) ? setMissing(true) : setError(err.message)))
      .finally(() => setLoading(false));
  }, [id]);

  const handleStartChat = async () => {
    if (!user) {
      navigate('/login', { state: { from: `/car/${id}` } });
      return;
    }
    if (!listing || user.id === listing.user_id) return;
    setChatLoading(true);
    setChatError(null);
    try {
      const chatId = await startListingChat(listing.id);
      navigate(`/messages?chat=${chatId}`);
    } catch (err) {
      console.error('Failed to start chat:', err);
      setChatError(chatErrorMessage(err));
    } finally {
      setChatLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-on-surface">
        جاري التحميل...
      </div>
    );
  }

  if (missing) return <NotFound />;

  if (error || !listing) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-on-surface gap-4">
        <p>تعذّر تحميل الإعلان. تحقق من الاتصال وحاول مرة أخرى.</p>
        <button onClick={() => navigate('/browse')} className="bg-primary-container text-on-primary-container px-4 py-2 rounded">
          العودة لتصفح السيارات
        </button>
      </div>
    );
  }

  const title = listing.title || `${listing.make} ${listing.model} ${listing.year}`;
  const images = listing.images || [];
  // P1-09: only fields the seller filled in.
  const plateText = [labelOf(PLATE_TYPE_LABELS, listing.plate_type), listing.plate_type !== 'none' ? listing.plate_governorate : null]
    .filter(Boolean).join(' - ');
  const specs = ([
    ['الفئة', labelOf(BODY_TYPE_LABELS, listing.body_type)],
    ['الحالة', labelOf(CONDITION_LABELS, listing.condition)],
    ['نوع الوقود', listing.fuel],
    ['ناقل الحركة', listing.transmission],
    ['المسافة المقطوعة', listing.km != null ? formatKm(listing.km) : null],
    ['المحافظة', listing.city],
    ['اللون الخارجي', listing.color],
    ['وضع الجمارك', labelOf(CUSTOMS_STATUS_LABELS, listing.customs_status)],
    ['اللوحة', plateText || null],
    ['حالة الدهان', labelOf(PAINT_STATUS_LABELS, listing.paint_status)],
    ['عدد المالكين السابقين', listing.owners_count != null ? String(listing.owners_count) : null],
    ['سجل الحوادث', labelOf(ACCIDENT_HISTORY_LABELS, listing.accident_history)],
  ] as Array<[string, string | null | undefined]>)
    .filter((entry): entry is [string, string] => !!entry[1])
    .map(([label, value]) => ({ label, value }));
  const priceText = formatPrice(listing.price, listing.price_currency);
  const priceAlt = formatPriceAlt(listing.price, listing.price_currency, sypPerUsd);
  const description = [
    [listing.make, listing.model, listing.year ? `سنة ${listing.year}` : null].filter(Boolean).join(' '),
    priceText !== '—' ? priceText : null,
    listing.city,
    listing.km != null ? formatKm(listing.km) : null,
  ].filter(Boolean).join(' - ') + '. شاهد صور وتفاصيل السيارة على كارنا.';
  const imageUrl = images[0] || '/placeholder-car.svg';

  const vehicleSchema = {
    "@context": "https://schema.org/",
    "@type": "Vehicle",
    "name": title,
    "description": listing.description || description,
    "image": images,
    "brand": {
      "@type": "Brand",
      "name": listing.make
    },
    "model": listing.model,
    "productionDate": `${listing.year}`,
    "mileageFromOdometer": {
      "@type": "QuantitativeValue",
      "value": listing.km ?? undefined,
      "unitCode": "KMT"
    },
    "offers": {
      "@type": "Offer",
      "price": listing.price,
      "priceCurrency": "SYP",
      "availability": "https://schema.org/InStock"
    },
    "vehicleCondition": listing.condition === 'new' ? "New" : listing.condition === 'used' ? "Used" : undefined,
    "bodyType": labelOf(BODY_TYPE_LABELS, listing.body_type) ?? undefined,
    "fuelType": listing.fuel ?? undefined,
    "transmission": listing.transmission,
    "seller": {
      "@type": "Person",
      "name": listing.users?.name || "بائع",
      "aggregateRating": listing.users?.rating && (listing.users.rating_count ?? 0) >= 3 ? {
        "@type": "AggregateRating",
        "ratingValue": listing.users.rating,
        "reviewCount": listing.users.rating_count || 0
      } : undefined
    }
  };

  return (
    <div className="bg-background text-on-surface">
      <SEO
        title={`${listing.make} ${listing.model} ${listing.year}`}
        description={description}
        image={imageUrl}
        url={`/car/${id}`}
        type="article"
        jsonLd={vehicleSchema}
      />
      <main className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
        <Breadcrumb items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'السيارات', href: '/browse' },
          { label: title }
        ]} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Left Column in LTR, Right Column in RTL: Image Gallery & Details */}
          <div className="lg:col-span-8 space-y-lg">
            {/* Gallery */}
            <section className="space-y-sm">
              <div className="w-full aspect-video rounded-lg overflow-hidden border border-border-light bg-surface-container">
                <img
                  alt={title}
                  className="w-full h-full object-cover"
                  src={images[activeImg] ? getOptimizedImageUrl(images[activeImg], 1200) : '/placeholder-car.svg'}
                  srcSet={images[activeImg] ? imageSrcSet(images[activeImg]) : undefined}
                  sizes="(min-width: 1024px) 66vw, 100vw"
                  width={1200}
                  height={675}
                  decoding="async"
                />
              </div>
              <div className="grid grid-cols-4 gap-sm">
                {images.slice(0, 4).map((img: string, idx: number) => (
                  <div
                    key={idx}
                    className={`aspect-square rounded-lg overflow-hidden border ${activeImg === idx ? 'border-primary' : 'border-border-light'} bg-surface-container cursor-pointer hover:border-primary transition-colors relative`}
                    onClick={() => setActiveImg(idx)}
                  >
                    <img
                      alt={`${title} - صورة ${idx + 1}`}
                      className="w-full h-full object-cover"
                      src={getOptimizedImageUrl(img, 300)}
                      width={300}
                      height={300}
                      loading="lazy"
                      decoding="async"
                    />
                    {idx === 3 && images.length > 4 && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white font-headline-sm text-headline-sm">
                        +{images.length - 4}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
            
            {/* Specs Grid */}
            <section className="bg-surface-white border border-border-light rounded-lg p-md">
              <h3 className="font-headline-sm text-headline-sm mb-md border-b border-border-light pb-xs">المواصفات الأساسية</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-y-lg gap-x-md">
                {specs.map(spec => (
                  <div key={spec.label} className="flex flex-col gap-base">
                    <span className="font-label-sm text-label-sm text-text-muted">{spec.label}</span>
                    <span className="font-body-md text-body-md font-bold">{spec.value}</span>
                  </div>
                ))}
              </div>
              {listing.paint_status === 'partial' && listing.painted_parts?.length > 0 && (
                <p className="mt-md font-body-sm text-body-sm text-on-surface-variant">
                  القطع المدهونة: {listing.painted_parts.join('، ')}
                </p>
              )}
            </section>

            {/* P2-02: targeted banner, matched to this car's make or governorate */}
            <AdSlot placement="car_detail_targeted" governorate={listing.city} make={listing.make} />

            {listing.description && (
              <section className="bg-surface-white border border-border-light rounded-lg p-md">
                <h3 className="font-headline-sm text-headline-sm mb-md border-b border-border-light pb-xs">الوصف</h3>
                <p className="font-body-md text-body-md whitespace-pre-line leading-relaxed text-on-surface-variant">
                  {listing.description}
                </p>
              </section>
            )}

            {/* Safety Tips */}
            <section className="bg-surface-container-low border border-border-light rounded-lg p-md">
              <div className="flex items-center gap-xs mb-sm">
                <Icon name="shield" className="text-verification-blue" />
                <h3 className="font-headline-sm text-headline-sm">نصائح الأمان</h3>
              </div>
              <ul className="space-y-xs list-disc pr-md font-body-sm text-body-sm text-on-surface-variant">
                <li>لا تقم بتحويل أي مبالغ مالية قبل معاينة السيارة وفحصها.</li>
                <li>قابل البائع في مكان عام وآمن للقيام بالمعاينة.</li>
                <li>تأكد من فحص أوراق السيارة الثبوتية بشكل قانوني.</li>
                <li>استخدم مراكز الصيانة المعتمدة في كارنا لإجراء الفحص الفني.</li>
              </ul>
            </section>
          </div>

          {/* Right Column in LTR, Left Column in RTL: Info, Seller, Actions */}
          <div className="lg:col-span-4 space-y-lg">
            
            {/* Main Info Card */}
            <section className="bg-surface-white border border-border-light rounded-lg p-md">
              {listing.inspected_at && (
                <div className="flex items-start mb-sm">
                  <span className="bg-secondary-container text-on-secondary-container px-xs py-1 rounded font-label-sm text-label-sm flex items-center gap-1">
                    <Icon name="verified" className="text-[16px]" fill />
                    مفحوصة
                  </span>
                </div>
              )}
              
              <h1 className="font-headline-md text-headline-md font-bold mb-xs">{title}</h1>
              <div className="flex items-baseline gap-xs mb-lg">
                <span className="font-display-lg text-display-lg font-bold text-primary" dir="ltr">
                  {priceText !== '—' ? priceText : 'غير محدد'}
                </span>
                {priceAlt && <span className="text-body-sm text-tertiary" dir="ltr">{priceAlt}</span>}
              </div>
              {(listing.is_negotiable || listing.accepts_swap) && (
                <div className="flex flex-wrap gap-xs -mt-md mb-lg">
                  {listing.is_negotiable && <span className="bg-surface-container text-on-surface px-sm py-0.5 rounded-full text-label-sm font-bold">قابل للتفاوض</span>}
                  {listing.accepts_swap && <span className="bg-surface-container text-on-surface px-sm py-0.5 rounded-full text-label-sm font-bold">مقايضة</span>}
                </div>
              )}
              <div className="flex items-center gap-xs mb-lg text-text-muted font-body-sm text-body-sm">
                <Icon name="visibility" className="text-[16px]" />
                <span>{listing.views || 0} عرض</span>
              </div>
              
              <ListingContactActions
                listingId={listing.id}
                title={title}
                isOwner={!!user && listing.user_id === user.id}
                isLoggedIn={!!user}
                chatLoading={chatLoading}
                onChat={handleStartChat}
              />
              {/* P2-02: a workshop with inspection priority in this car's governorate */}
              <AdSlot placement="inspection_flow" governorate={listing.city} className="mt-sm" />
              {chatError && (
                <p role="alert" className="mt-sm text-body-sm text-error">{chatError}</p>
              )}
              <div className="mt-sm flex flex-wrap items-center gap-sm">
                {comparedId === listing.id || isInCompare(listing.id) ? (
                  <Link to={`/compare?ids=${getCompare().join(',')}`} className="min-h-11 inline-flex items-center gap-1 font-label-md text-label-md text-primary hover:underline">
                    <Icon name="check" className="text-[18px]" />
                    في المقارنة · عرض المقارنة
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => { if (addToCompare(listing.id)) { setComparedId(listing.id); setCompareFullId(null); } else setCompareFullId(listing.id); }}
                    className="min-h-11 inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary"
                  >
                    <Icon name="add_circle" className="text-[18px]" />
                    أضف إلى المقارنة
                  </button>
                )}
                {compareFullId === listing.id && (
                  <p role="status" className="text-body-sm text-tertiary">
                    المقارنة ممتلئة (3 سيارات). <Link to="/compare" className="text-primary underline">افتح المقارنة</Link> وأزل سيارة أولاً.
                  </p>
                )}
                {/* «تبليغ عن الإعلان» (migration 44): not on one's own listing. */}
                {listing.status === 'active' && !(user && listing.user_id === user.id) && (
                  <button
                    type="button"
                    data-testid="report-listing"
                    onClick={() => (user ? setReportOpen(true) : navigate('/login', { state: { from: `/car/${id}` } }))}
                    className="min-h-11 inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-error ms-auto"
                  >
                    <Icon name="report" className="text-[18px]" />
                    تبليغ عن الإعلان
                  </button>
                )}
              </div>
              {reportOpen && <ReportListingDialog listingId={listing.id} onClose={() => setReportOpen(false)} />}
            </section>

            {/* Seller Info */}
            <section className="bg-surface-white border border-border-light rounded-lg p-md">
              <h3 className="font-label-sm text-label-sm text-text-muted mb-md">معلومات البائع</h3>
              <div className="flex items-center gap-md mb-md">
                <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center">
                  <Icon name="person" className="text-on-surface-variant" />
                </div>
                <div>
                  <p className="font-headline-sm text-headline-sm font-bold">{listing.users?.name || 'مالك خاص'}</p>
                  <span className="bg-surface-variant px-xs py-0.5 rounded font-label-sm text-label-sm">
                    {listing.seller_type === 'dealer' ? 'معرض سيارات' : 'مالك'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-xs text-text-muted font-body-sm text-body-sm">
                <Icon name="calendar_today" className="text-[16px]" />
                {listing.users?.created_at ? `عضو منذ ${new Date(listing.users.created_at).getFullYear()}` : 'عضو في كارنا'}
              </div>
            </section>

          </div>
        </div>
      </main>
    </div>
  );
}
