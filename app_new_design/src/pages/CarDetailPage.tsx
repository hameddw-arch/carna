import { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { fetchListing, incrementListingViews, startListingChat, chatErrorMessage } from '../lib/queries/index';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import ListingContactActions from '../components/listing/ListingContactActions';
import { formatKm, formatNumber, formatPrice, formatPriceAlt } from '../lib/format';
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
import CarGallery from '../components/listing/CarGallery';
import { useFavorites } from '../hooks/useFavorites';
import { isMissingRowError } from '../lib/notFound';
import AdSlot from '../components/AdSlot';
import ReportListingDialog from '../components/ReportListingDialog';

/** Only the owner and admins can open a listing that is not active; visitors get «لم يعد متاحاً». */
const STATUS_NOTES: Record<string, string> = {
  pending: 'هذا الإعلان قيد المراجعة ولا يظهر للزوار بعد.',
  rejected: 'رُفض هذا الإعلان ولا يظهر للزوار.',
  expired: 'هذا الإعلان منتهٍ أو متوقف ولا يظهر للزوار.',
  sold: 'بيعت هذه السيارة، والإعلان لا يظهر للزوار.',
};

const PAGE = 'max-w-container-max mx-auto w-full px-margin-mobile md:px-margin-desktop pt-xs pb-lg';
const CARD = 'bg-surface-white border border-border-light rounded-xl p-sm md:p-md';
const HEADING = 'text-[22px] leading-8 font-bold text-text-primary';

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
  const [retry, setRetry] = useState(0);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const sypPerUsd = useExchangeRate();
  const { isFavorite, toggleFavorite } = useFavorites();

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
  }, [id, retry]);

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
    const block = 'rounded-xl bg-surface-container dark:bg-surface-container-highest';
    return (
      <main className={PAGE} aria-busy="true" aria-label="جاري التحميل">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-md lg:gap-lg items-start animate-pulse" aria-hidden="true">
          <div className={`lg:col-span-8 aspect-[4/3] lg:aspect-[3/2] ${block}`} />
          <div className="lg:col-span-4 flex flex-col gap-sm">
            <div className={`h-8 w-3/4 ${block}`} />
            <div className={`h-9 w-1/2 ${block}`} />
            <div className={`h-6 w-2/3 ${block}`} />
            <div className={`h-14 mt-sm ${block}`} />
            <div className={`h-14 ${block}`} />
          </div>
        </div>
      </main>
    );
  }

  if (missing || error || !listing) {
    return (
      <main className={PAGE}>
        <Helmet>
          <title>{missing ? 'الإعلان لم يعد متاحاً | كارنا' : 'تعذّر تحميل الإعلان | كارنا'}</title>
          <meta name="robots" content="noindex" />
        </Helmet>
        <div className={`${CARD} max-w-2xl mx-auto my-lg`}>
          <h1 className="text-[24px] leading-9 font-bold text-text-primary mb-xs">
            {missing ? 'هذا الإعلان لم يعد متاحاً' : 'تعذّر تحميل الإعلان'}
          </h1>
          <p className="text-body-md text-on-surface-variant mb-md">
            {missing
              ? 'ربما بيعت السيارة أو انتهت مدة الإعلان، أو أن الرابط غير صحيح.'
              : 'تحقق من الاتصال وحاول مرة أخرى.'}
          </p>
          <div className="flex flex-wrap gap-sm">
            {!missing && (
              <button type="button" onClick={() => setRetry(n => n + 1)} className="min-h-11 px-md rounded-lg bg-primary-container text-on-primary-container font-bold">
                إعادة المحاولة
              </button>
            )}
            <Link to="/browse" className={`min-h-11 px-md rounded-lg font-bold inline-flex items-center ${missing ? 'bg-primary-container text-on-primary-container' : 'border border-border-light text-on-surface hover:border-primary'}`}>
              تصفح السيارات المعروضة
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const title = listing.title || `${listing.make} ${listing.model} ${listing.year}`;
  const images = listing.images || [];
  // P1-09: only fields the seller filled in.
  const plateText = [labelOf(PLATE_TYPE_LABELS, listing.plate_type), listing.plate_type !== 'none' ? listing.plate_governorate : null]
    .filter(Boolean).join(' - ');
  const specGroups = ([
    ['السيارة', [
      ['الفئة', labelOf(BODY_TYPE_LABELS, listing.body_type)],
      ['سنة الصنع', listing.year ? String(listing.year) : null],
      ['المسافة المقطوعة', listing.km != null ? formatKm(listing.km) : null],
      ['ناقل الحركة', listing.transmission],
      ['نوع الوقود', listing.fuel],
      ['اللون الخارجي', listing.color],
    ]],
    ['الحالة والسجل', [
      ['الحالة', labelOf(CONDITION_LABELS, listing.condition)],
      ['حالة الدهان', labelOf(PAINT_STATUS_LABELS, listing.paint_status)],
      ['القطع المدهونة', listing.paint_status === 'partial' && listing.painted_parts?.length > 0 ? listing.painted_parts.join('، ') : null],
      ['سجل الحوادث', labelOf(ACCIDENT_HISTORY_LABELS, listing.accident_history)],
      ['عدد المالكين السابقين', listing.owners_count != null ? String(listing.owners_count) : null],
    ]],
    ['الأوراق والموقع', [
      ['وضع الجمارك', labelOf(CUSTOMS_STATUS_LABELS, listing.customs_status)],
      ['اللوحة', plateText || null],
      ['المحافظة', listing.city],
    ]],
  ] as [string, [string, string | null | undefined][]][])
    .map(([name, rows]) => ({ name, rows: rows.filter((row): row is [string, string] => !!row[1]) }))
    .filter(group => group.rows.length > 0);
  const summary = [listing.city, listing.year, listing.km != null ? formatKm(listing.km) : null, listing.transmission].filter(Boolean).join(' · ');
  const terms = [listing.is_negotiable && 'قابل للتفاوض', listing.accepts_swap && 'يقبل المقايضة'].filter(Boolean);
  const isActive = listing.status === 'active';
  const fav = isFavorite(listing.id);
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
      <main className={PAGE}>
        <Breadcrumb items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'السيارات', href: '/browse' },
          { label: title }
        ]} />

        {/* Phone order: photos, price and contact, details, seller. From 1024px price and seller sit in a side column. */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-md lg:gap-lg items-start">
          <div className="order-1 lg:col-span-8 min-w-0">
            <CarGallery key={listing.id} images={images} title={title} />
          </div>

          <div className="max-lg:contents lg:order-2 lg:col-span-4 lg:row-span-2 lg:flex lg:flex-col lg:gap-md">
            <section className={`order-2 min-w-0 ${CARD}`}>
              {listing.inspected_at && (
                <div className="flex items-start mb-sm">
                  <span className="bg-secondary-container text-on-secondary-container px-xs py-1 rounded font-label-sm text-label-sm flex items-center gap-1">
                    <Icon name="verified" className="text-[16px]" fill />
                    مفحوصة
                  </span>
                </div>
              )}
              <h1 className="text-[24px] leading-9 font-bold text-text-primary">{title}</h1>
              <p className="mt-1 text-[26px] leading-10 font-bold text-text-primary tabular-nums text-right" dir={priceText !== '—' ? 'ltr' : undefined}>
                {priceText !== '—' ? priceText : 'السعر غير محدد'}
              </p>
              {priceAlt && <p className="text-[14px] leading-6 text-on-surface-variant tabular-nums text-right" dir="ltr">{priceAlt}</p>}
              {terms.length > 0 && <p className="text-[15px] leading-7 font-bold text-on-surface">{terms.join(' · ')}</p>}
              <p className="mt-xs text-[15px] leading-7 text-on-surface-variant tabular-nums">{summary}</p>
              <p className="mb-md text-[13px] leading-6 text-text-muted tabular-nums">{formatNumber(listing.views || 0)} مشاهدة</p>

              {isActive ? (
                <>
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
                </>
              ) : (
                <p role="status" className="rounded-lg bg-surface-container px-sm py-xs text-[15px] leading-7 text-on-surface">
                  {STATUS_NOTES[listing.status] ?? 'هذا الإعلان لا يظهر للزوار.'}
                </p>
              )}
              {chatError && (
                <p role="alert" className="mt-sm text-body-sm text-error">{chatError}</p>
              )}
              <div className="mt-sm pt-xs border-t border-border-light flex flex-wrap items-center gap-x-md">
                <button
                  type="button"
                  aria-pressed={fav}
                  onClick={() => toggleFavorite({
                    id: listing.id,
                    title,
                    year: listing.year ?? 0,
                    km: listing.km,
                    location: listing.city ?? '',
                    price: listing.price ?? 0,
                    currency: listing.price_currency === 'USD' ? 'USD' : 'SYP',
                    image: images[0],
                  })}
                  className="min-h-11 inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary"
                >
                  <Icon name="favorite" className={`text-[18px] ${fav ? 'text-error' : ''}`} fill={fav} />
                  {fav ? 'محفوظة في المفضلة' : 'حفظ في المفضلة'}
                </button>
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
                {isActive && !(user && listing.user_id === user.id) && (
                  <button
                    type="button"
                    data-testid="report-listing"
                    onClick={() => (user ? setReportOpen(true) : navigate('/login', { state: { from: `/car/${id}` } }))}
                    className="min-h-11 inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-error"
                  >
                    <Icon name="report" className="text-[18px]" />
                    تبليغ عن الإعلان
                  </button>
                )}
              </div>
              {reportOpen && <ReportListingDialog listingId={listing.id} onClose={() => setReportOpen(false)} />}
            </section>

            <section className={`order-4 min-w-0 ${CARD}`}>
              <h2 className={`${HEADING} mb-sm`}>معلومات البائع</h2>
              <div className="flex items-center gap-sm mb-xs">
                <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center">
                  <Icon name="person" className="text-on-surface-variant" />
                </div>
                <div>
                  <p className="text-[17px] leading-7 font-bold">{listing.users?.name || 'مالك خاص'}</p>
                  <span className="text-[14px] leading-6 text-on-surface-variant">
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

          <div className="order-3 lg:col-span-8 min-w-0 flex flex-col gap-md">
            {specGroups.length > 0 && (
              <section className={CARD}>
                <h2 className={`${HEADING} mb-sm`}>المواصفات</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-xl gap-y-md">
                  {specGroups.map(group => (
                    <div key={group.name}>
                      <h3 className="text-[16px] leading-7 font-bold text-text-primary">{group.name}</h3>
                      <dl>
                        {group.rows.map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-sm py-2 border-b border-border-light last:border-b-0 text-[15px] leading-6">
                            <dt className="text-on-surface-variant shrink-0">{label}</dt>
                            <dd className="font-bold text-on-surface text-end min-w-0 break-words tabular-nums">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* P2-02: targeted banner, matched to this car's make or governorate */}
            <AdSlot placement="car_detail_targeted" governorate={listing.city} make={listing.make} />

            {listing.description && (
              <section className={CARD}>
                <h2 className={`${HEADING} mb-xs`}>الوصف</h2>
                <p className="text-body-md whitespace-pre-line break-words leading-8 text-on-surface max-w-[70ch]">
                  {listing.description}
                </p>
              </section>
            )}

            <section className="px-sm md:px-md">
              <h2 className="text-[18px] leading-7 font-bold text-text-primary mb-xs">قبل أن تدفع</h2>
              <ul className="list-disc ps-md flex flex-col gap-1 text-[15px] leading-7 text-on-surface-variant">
                <li>لا تقم بتحويل أي مبالغ مالية قبل معاينة السيارة وفحصها.</li>
                <li>قابل البائع في مكان عام وآمن للقيام بالمعاينة.</li>
                <li>تأكد من فحص أوراق السيارة الثبوتية بشكل قانوني.</li>
                <li>استخدم مراكز الصيانة المعتمدة في كارنا لإجراء الفحص الفني.</li>
              </ul>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
