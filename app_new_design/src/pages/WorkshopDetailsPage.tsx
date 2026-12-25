import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { fetchService, fetchServiceReviews, insertReview, incrementServiceAnalytics } from '../lib/queries/index';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import Icon from '../components/Icon';
import Breadcrumb from '../components/Breadcrumb';
import CarGallery from '../components/listing/CarGallery';
import FeaturedLabel from '../components/FeaturedLabel';
import { BTN_OUTLINE, BTN_PRIMARY, CARD, FIELD_LABEL, H1, H2, PAGE, TEXT_LINK } from '../components/ui/styles';
import { COUNT, formatCount } from '../lib/format';
import NotFound from './NotFound';
import { isMissingRowError } from '../lib/notFound';
import { logAdContact } from '../lib/queries/promotions';

export default function WorkshopDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [service, setService] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const [newReview, setNewReview] = useState('');
  const [newRating, setNewRating] = useState(0);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setMissing(false);
    fetchService(id)
      .then(data => {
        setService(data);
        incrementServiceAnalytics(id, 'views_count');
      })
      .catch(err => {
        if (isMissingRowError(err)) setMissing(true);
        else console.error(err);
      })
      .finally(() => setLoading(false));

    fetchServiceReviews(id)
      .then(data => setReviews(data))
      .catch(console.error);
  }, [id]);

  const handleSubmitReview = async () => {
    if (!user) {
      alert("يرجى تسجيل الدخول لإضافة تقييم");
      return;
    }
    if (!newReview.trim() || !newRating) return;
    if (service?.user_id === user.id) {
      alert('لا يمكنك تقييم ورشتك.');
      return;
    }
    
    setIsSubmittingReview(true);
    try {
      const review = await insertReview({
        service_id: id,
        user_id: user.id,
        rating: newRating,
        content: newReview
      });
      // Add the user's name manually for the local state update since insertReview doesn't join users right away
      const reviewWithUser = {
        ...review,
        users: { name: user.user_metadata?.name || 'مستخدم' }
      };
      setReviews([reviewWithUser, ...reviews]);
      setNewReview('');
      setNewRating(0);
      alert('تم إضافة التقييم بنجاح');
    } catch (error: any) {
      console.error(error);
      const msg = String(error?.message || '');
      if (error?.code === '23505') alert('لقد قيّمت هذه الورشة من قبل.');
      else if (msg.includes('OWN_WORKSHOP')) alert('لا يمكنك تقييم ورشتك.');
      else if (msg.includes('WORKSHOP_NOT_ACTIVE')) alert('لا يمكن تقييم ورشة لم تُعتمد بعد.');
      else alert('حدث خطأ أثناء إضافة التقييم');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className={PAGE} aria-busy="true" aria-label="جاري التحميل">
        <div className="grid md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[minmax(0,1fr)_360px] gap-md lg:gap-lg animate-pulse mt-xl">
          <div className="aspect-[4/3] rounded-xl bg-surface-container" />
          <div className="flex flex-col gap-sm">
            <div className="h-8 w-2/3 rounded bg-surface-container" />
            <div className="h-5 w-1/2 rounded bg-surface-container" />
            <div className="h-12 rounded-lg bg-surface-container" />
          </div>
        </div>
      </div>
    );
  }

  if (missing) return <NotFound />;

  if (!service) {
    return (
      <div className={`${PAGE} text-center`}>
        <h1 className="text-[22px] leading-8 font-bold text-text-primary mt-xl">تعذّر تحميل الورشة. تحقق من الاتصال وحاول مرة أخرى.</h1>
        <Link to="/workshops" className={TEXT_LINK}>العودة للورشات</Link>
      </div>
    );
  }

  const rating = workshopRating(service);
  const workshopSchema = {
    "@context": "https://schema.org/",
    "@type": "LocalBusiness",
    "name": service.name,
    "description": service.description || `ورشة متخصصة في ${service.specialties?.join(', ') || 'خدمات السيارات'}`,
    "image": service.image || undefined,
    "url": `https://carna.online/workshop/${id}`,
    "telephone": service.phone || undefined,
    "address": {
      "@type": "PostalAddress",
      "streetAddress": service.address || "",
      "addressLocality": service.city || "",
      "addressCountry": "SY"
    },
    "aggregateRating": rating ? {
      "@type": "AggregateRating",
      "ratingValue": rating.value,
      "reviewCount": rating.count
    } : undefined,
  };

  const phone: string = service.phone || '';
  const whatsappNumber: string = (service.whatsapp || service.phone || '').replace(/\D/g, '').replace(/^0/, '');
  const whatsappHref = whatsappNumber ? `https://wa.me/${whatsappNumber.startsWith('963') ? whatsappNumber : '963' + whatsappNumber}` : '';
  const mapHref = service.maps_url || `https://maps.google.com/?q=${encodeURIComponent([service.city, service.address].filter(Boolean).join(' '))}`;
  const photos: string[] = (service.images ?? []).map((i: any) => i.url).filter(Boolean);
  const gallery = photos.length > 0 ? photos : service.image ? [service.image] : [];
  const isPending = service.status && service.status !== 'active';

  const share = () => {
    incrementServiceAnalytics(id!, 'shares_count');
    if (navigator.share) {
      navigator.share({ title: service.name, url: window.location.href }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(window.location.href)
        .then(() => alert('تم نسخ الرابط!'))
        .catch(() => alert(window.location.href));
    }
  };

  const description = `${service.name} في ${service.city} - ${rating ? `تقييم ${rating.value} ⭐. ` : ''}متخصصة في ${service.specialties?.join(', ') || 'خدمات السيارات'}.`;

  return (
    <>
      <SEO
        title={service.name}
        description={description}
        image={service.image || undefined}
        url={`/workshop/${id}`}
        type="article"
        jsonLd={workshopSchema}
      />
      <div className={PAGE}>
        <Breadcrumb className="mb-xs flex-wrap" items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'الورشات', href: '/workshops' },
          { label: service.name },
        ]} />

        {isPending && (
          <div className="mb-md p-sm rounded-lg border border-accent-yellow bg-accent-yellow/10 text-body-sm text-text-primary">
            {service.status === 'rejected'
              ? 'لم تُعتمد هذه الورشة. لا تظهر للعملاء.'
              : 'هذه الورشة قيد المراجعة ولا تظهر للعملاء بعد. تراها أنت فقط.'}
          </div>
        )}

        {/* Phones: photos, name and contact, details, reviews. From 768px the contact column is beside them. */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[minmax(0,1fr)_360px] gap-md lg:gap-lg items-start">
          <div className="contents md:flex md:flex-col md:gap-lg min-w-0">
            <div className="order-1 min-w-0">
              <CarGallery key={id} images={gallery} title={service.name} kind="workshop" label="صور الورشة" emptyText="لم تضف الورشة صوراً" />
            </div>

            <div className="order-3 min-w-0 flex flex-col gap-lg">
              <section>
                <h2 className={`${H2} mb-xs`}>نبذة عن الورشة</h2>
                <p className="text-body-md text-on-surface-variant whitespace-pre-line break-words">
                  {service.description || 'لم تضف الورشة نبذة بعد.'}
                </p>
              </section>

              {service.specialties?.length > 0 && (
                <section>
                  <h2 className={`${H2} mb-xs`}>التخصصات</h2>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-lg">
                    {service.specialties.map((spec: string) => (
                      <li key={spec} className="py-sm border-b border-border-light text-body-md text-on-surface">{spec}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <section className="order-4 min-w-0">
              <h2 className={`${H2} mb-xs`}>تقييمات العملاء</h2>

              {reviews.length === 0 ? (
                <p className="text-body-md text-on-surface-variant">لا توجد تقييمات حتى الآن.</p>
              ) : (
                <ul>
                  {reviews.map(review => (
                    <li key={review.id} className="py-sm border-b border-border-light">
                      <div className="flex justify-between items-center gap-sm mb-1">
                        <span className="font-bold text-body-md text-text-primary">{review.users?.name || 'مستخدم'}</span>
                        <span role="img" aria-label={`${review.rating} من 5`} className="flex shrink-0 text-[16px]">
                          {[1, 2, 3, 4, 5].map(n => (
                            <Icon key={n} name="star" fill={n <= review.rating} className={n <= review.rating ? 'text-accent-yellow' : 'text-outline'} />
                          ))}
                        </span>
                      </div>
                      <p className="text-body-md text-on-surface break-words">{review.content}</p>
                      {review.reply && (
                        <div className="mt-sm ps-sm border-s-2 border-outline">
                          <p className="text-body-sm font-bold text-text-primary">رد الورشة</p>
                          <p className="text-body-sm text-on-surface-variant break-words">{review.reply}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {!isPending && !user && (
                <p className="text-body-md text-on-surface-variant mt-md">
                  <Link to="/login" state={{ from: `/workshop/${id}` }} className={TEXT_LINK}>سجّل الدخول</Link> لتقييم هذه الورشة.
                </p>
              )}
              {!isPending && user && service.user_id !== user.id && (
                <div className={`${CARD} p-md mt-md`}>
                  <h3 className="text-[17px] leading-7 font-bold text-text-primary">أضف تقييمك</h3>
                  <div role="group" aria-label="عدد النجوم" className="flex flex-wrap items-center -ms-2.5 mb-xs">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setNewRating(star)}
                        aria-label={`${star} من 5`}
                        aria-pressed={star <= newRating}
                        className={`w-11 h-11 flex items-center justify-center ${star <= newRating ? 'text-accent-yellow' : 'text-outline'}`}
                      >
                        <Icon name="star" fill={star <= newRating} />
                      </button>
                    ))}
                    {!newRating && <span className="text-body-sm text-on-surface-variant ms-xs">اختر عدد النجوم</span>}
                  </div>
                  <label htmlFor="workshop-review" className={FIELD_LABEL}>تجربتك مع الورشة</label>
                  <textarea
                    id="workshop-review"
                    value={newReview}
                    onChange={e => setNewReview(e.target.value)}
                    className="w-full rounded-lg border-border-light bg-surface-white text-on-surface text-body-md p-sm mb-sm focus:ring-accent-yellow focus:border-accent-yellow"
                    rows={3}
                  />
                  <button
                    type="button"
                    onClick={handleSubmitReview}
                    disabled={isSubmittingReview || !newRating || !newReview.trim()}
                    className={`${BTN_PRIMARY} w-full sm:w-auto`}
                  >
                    {isSubmittingReview ? 'جاري الإرسال...' : 'إرسال التقييم'}
                  </button>
                </div>
              )}
            </section>
          </div>

          <aside className="order-2 min-w-0 flex flex-col gap-md">
            <div>
              <h1 className={`${H1} break-words`}>{service.name}</h1>
              <p className="text-body-md text-on-surface-variant mt-1">{[service.category, service.city].filter(Boolean).join(' · ')}</p>
              <div className="flex flex-wrap items-center gap-x-md gap-y-1 mt-xs text-body-sm text-on-surface-variant">
                {rating ? (
                  <span className="inline-flex items-center gap-1">
                    <Icon name="star" className="text-[18px] text-accent-yellow" fill />
                    <span className="font-bold text-text-primary">{rating.value}</span>
                    <span>({formatCount(rating.count, COUNT.review)})</span>
                  </span>
                ) : (
                  <span>{NEW_WORKSHOP_LABEL}</span>
                )}
                {service.paid_tier && <FeaturedLabel />}
                {service.verified && (
                  <span className="inline-flex items-center gap-1 text-text-primary">
                    <Icon name="verified" className="text-[18px] text-verification-blue dark:text-blue-400" />
                    ورشة موثّقة
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-xs">
              {!phone && !whatsappHref && (
                <p className="text-body-sm text-on-surface-variant">لم تُضف الورشة رقم تواصل بعد.</p>
              )}
              {whatsappHref && (
                <a
                  onClick={() => { incrementServiceAnalytics(id!, 'whatsapp_clicks'); logAdContact('service', id!, 'whatsapp'); }}
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className={BTN_PRIMARY}
                >
                  <Icon name="chat" className="text-[20px]" />
                  حجز موعد عبر واتساب
                </a>
              )}
              {phone && (
                <a href={`tel:${phone}`} onClick={() => logAdContact('service', id!, 'call')} className={BTN_OUTLINE}>
                  <Icon name="call" className="text-[20px]" />
                  اتصل <span dir="ltr">{phone}</span>
                </a>
              )}
              <button type="button" onClick={share} className={`${TEXT_LINK} self-start`}>
                <Icon name="share" className="text-[18px]" />
                مشاركة
              </button>
            </div>

            <dl className="border-t border-border-light">
              <div className="py-sm border-b border-border-light">
                <dt className="text-body-sm text-on-surface-variant">ساعات العمل</dt>
                <dd className="text-body-md text-text-primary whitespace-pre-line">{service.opening_hours || 'لم تُحدد الورشة أوقات العمل بعد.'}</dd>
              </div>
              <div className="py-sm border-b border-border-light">
                <dt className="text-body-sm text-on-surface-variant">العنوان</dt>
                <dd className="text-body-md text-text-primary break-words">
                  <span className="block">{[service.city, service.address].filter(Boolean).join('، ') || 'غير محدد'}</span>
                  <a href={mapHref} target="_blank" rel="noreferrer" className={TEXT_LINK}>
                    {service.maps_url ? 'افتح الخريطة' : 'ابحث في الخريطة'}
                  </a>
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </>
  );
}
