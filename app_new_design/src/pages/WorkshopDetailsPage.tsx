import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { fetchService, fetchServiceReviews, insertReview, incrementServiceAnalytics } from '../lib/queries/index';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import Icon from '../components/Icon';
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
  const [newRating, setNewRating] = useState(5);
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
    if (!newReview.trim()) return;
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
      setNewRating(5);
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
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-xl text-center">
        <h2 className="text-xl font-bold">جاري تحميل تفاصيل الورشة...</h2>
      </div>
    );
  }

  if (missing) return <NotFound />;

  if (!service) {
    return (
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-xl text-center">
        <h2 className="text-xl font-bold">تعذّر تحميل الورشة. تحقق من الاتصال وحاول مرة أخرى.</h2>
        <Link to="/workshops" className="text-primary mt-4 inline-block">العودة للورشات</Link>
      </div>
    );
  }

  const rating = workshopRating(service);
  const workshopSchema = {
    "@context": "https://schema.org/",
    "@type": "LocalBusiness",
    "name": service.name,
    "description": service.description || `ورشة متخصصة في ${service.specialties?.join(', ') || 'خدمات السيارات'}`,
    "image": service.image || '/placeholder-car.svg',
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
  const isPending = service.status && service.status !== 'active';

  const description = `${service.name} في ${service.city} - ${rating ? `تقييم ${rating.value} ⭐. ` : ''}متخصصة في ${service.specialties?.join(', ') || 'خدمات السيارات'}.`;

  return (
    <>
      <SEO
        title={service.name}
        description={description}
        image={service.image || '/placeholder-car.svg'}
        url={`/workshop/${id}`}
        type="article"
        jsonLd={workshopSchema}
      />
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-xs md:py-md mb-xl rtl text-on-surface">
      
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-xs py-sm text-label-sm font-label-sm text-on-surface-variant mb-base">
        <Link className="hover:text-accent-yellow transition-colors" to="/">الرئيسية</Link>
        <Icon name="chevron_left" className="text-[14px]" />
        <Link className="hover:text-accent-yellow transition-colors" to="/workshops">الورش</Link>
        <Icon name="chevron_left" className="text-[14px]" />
        <span className="text-text-primary font-bold">{service.name}</span>
      </nav>

      {isPending && (
        <div className="mb-md p-sm rounded-lg border border-accent-yellow/40 bg-accent-yellow/10 text-body-sm text-text-primary">
          {service.status === 'rejected'
            ? 'لم تُعتمد هذه الورشة. لا تظهر للعملاء.'
            : 'هذه الورشة قيد المراجعة ولا تظهر للعملاء بعد. تراها أنت فقط.'}
        </div>
      )}

      {/* Hero Gallery Section */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-xs h-[300px] md:h-[500px] mb-md overflow-hidden rounded-xl">
        {/* Main Large Image */}
        <div className={`h-full relative group cursor-pointer ${service.images?.length > 1 ? 'md:col-span-8' : 'md:col-span-12'}`}>
          <img 
            alt={service.name} 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
            src={service.images?.[0]?.url || service.image || '/placeholder-car.svg'} 
          />
          <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-all"></div>
        </div>
        
        {/* Stacked Sidebar Images */}
        {service.images?.length > 1 && (
          <div className="hidden md:flex md:col-span-4 flex-col gap-xs h-full">
            <div className={`relative group cursor-pointer overflow-hidden ${service.images.length > 2 ? 'h-1/2' : 'h-full'}`}>
              <img 
                alt="تفاصيل الورشة 1" 
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                src={service.images[1].url} 
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-all"></div>
            </div>
            {service.images.length > 2 && (
              <div className="h-1/2 relative group cursor-pointer overflow-hidden">
                <img 
                  alt="تفاصيل الورشة 2" 
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                  src={service.images[2].url} 
                />
                <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-all"></div>
                {service.images.length > 3 && (
                  <div className="absolute bottom-4 left-4 bg-black/60 text-white px-4 py-2 rounded-full text-label-sm flex items-center gap-xs">
                    <Icon name="grid_view" className="text-[18px]" />
                    عرض الكل ({service.images.length})
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Workshop Identity Header */}
      <div className="bg-surface-white border border-border-light p-md rounded-xl mb-md flex flex-col md:flex-row justify-between items-start md:items-center gap-sm">
        <div>
          <div className="flex items-center gap-xs mb-xs">
            <h1 className="text-headline-md font-headline-md font-bold text-text-primary">{service.name}</h1>
            {service.verified && (
              <span className="bg-[#E8F5E9] text-[#2E7D32] px-3 py-1 rounded-full text-label-sm font-bold flex items-center gap-1">
                <Icon name="verified" className="text-[16px]" fill />
                موثوق
              </span>
            )}
          </div>
          <div className="flex items-center gap-md text-on-surface-variant font-body-sm text-body-sm">
            <div className="flex items-center gap-xs">
              <Icon name="location_on" className="text-[18px] text-accent-yellow" />
              {service.city || 'غير محدد'}
            </div>
            <div className="flex items-center gap-xs">
              <Icon name="star" className="text-[18px] text-accent-yellow" fill />
              {rating ? (
                <>
                  <span className="text-text-primary font-bold">{rating.value}</span>
                  <span>({rating.count} تقييم)</span>
                </>
              ) : (
                <span className="text-text-primary font-bold">{NEW_WORKSHOP_LABEL}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-xs w-full md:w-auto">
          <button onClick={() => {
            incrementServiceAnalytics(id!, 'shares_count');
            if (navigator.share) {
              navigator.share({ title: service.name, url: window.location.href }).catch(() => {});
            } else {
              navigator.clipboard?.writeText(window.location.href)
                .then(() => alert('تم نسخ الرابط!'))
                .catch(() => alert(window.location.href));
            }
          }} className="flex-1 md:flex-none bg-surface-container-low hover:bg-surface-container border border-border-light text-text-primary font-label-lg text-label-lg px-xl py-3 rounded-lg transition-all active:scale-95 hover:opacity-70">مشاركة</button>
          {whatsappHref && <a onClick={() => { incrementServiceAnalytics(id!, 'whatsapp_clicks'); logAdContact('service', id!, 'whatsapp'); }} href={whatsappHref} target="_blank" rel="noreferrer" className="flex-1 md:flex-none bg-accent-yellow hover:bg-primary-container text-black font-bold font-label-lg text-label-lg px-xl py-3 rounded-lg transition-all active:scale-95 hover:opacity-70 text-center">حجز موعد عبر واتساب</a>}
        </div>
      </div>

      {/* Split Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-md items-start">
        {/* Main Content Column (Right) */}
        <div className="lg:col-span-2 space-y-md">
          {/* About Section */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl">
            <h2 className="text-headline-sm font-headline-sm font-bold text-text-primary mb-sm">نبذة عن الورشة</h2>
            <p className="text-body-md font-body-md text-on-surface-variant leading-relaxed">
              {service.description || 'لا يوجد تفاصيل إضافية حول هذه الورشة.'}
            </p>
          </div>

          {/* Specializations Section */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl">
            <h2 className="text-headline-sm font-headline-sm font-bold text-text-primary mb-sm">التخصصات</h2>
            {service.specialties && service.specialties.length > 0 ? (
              <div className="flex flex-wrap gap-sm">
                {service.specialties.map((spec: string, i: number) => (
                  <div key={i} className="flex items-center gap-xs p-sm border border-border-light rounded-lg hover:border-accent-yellow transition-colors cursor-pointer group">
                    <Icon name="verified" className="text-accent-yellow" />
                    <span className="text-label-md font-label-md group-hover:text-primary transition-colors">{spec}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-body-md font-body-md text-on-surface-variant">لم يتم إضافة تخصصات بعد.</p>
            )}
          </div>

          {/* Reviews Section */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl mt-md">
            <h2 className="text-headline-sm font-headline-sm font-bold text-text-primary mb-sm">تقييمات العملاء</h2>
            
            {/* Add Review */}
            {!isPending && service.user_id !== user?.id && <div className="bg-surface-container-low p-sm rounded-lg mb-md">
              <h3 className="font-label-md text-label-md mb-xs text-text-primary">أضف تقييمك</h3>
              <div className="flex items-center gap-1 mb-2">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    type="button"
                    key={star}
                    onClick={() => setNewRating(star)}
                    aria-label={`${star} من 5`}
                    aria-pressed={star <= newRating}
                    className={`leading-none ${star <= newRating ? 'text-accent-yellow' : 'text-border-light'}`}
                  >
                    <Icon name="star" fill={star <= newRating} />
                  </button>
                ))}
              </div>
              <textarea 
                value={newReview}
                onChange={e => setNewReview(e.target.value)}
                placeholder="اكتب تجربتك مع هذه الورشة..." 
                className="w-full border border-border-light bg-surface-white rounded p-2 mb-2 outline-none focus:ring-1 focus:ring-primary text-body-sm font-body-sm"
                rows={3}
              />
              <button 
                onClick={handleSubmitReview}
                disabled={isSubmittingReview || !newReview.trim()}
                className="bg-primary hover:bg-primary-container text-white px-md py-xs rounded font-label-sm font-bold transition-colors disabled:opacity-50"
              >
                {isSubmittingReview ? 'جاري الإرسال...' : 'إرسال التقييم'}
              </button>
            </div>}

            {/* List Reviews */}
            <div className="space-y-sm">
              {reviews.length === 0 ? (
                <p className="text-body-sm text-tertiary">لا توجد تقييمات حتى الآن. كن أول من يقيم هذه الورشة!</p>
              ) : (
                reviews.map(review => (
                  <div key={review.id} className="border-b border-border-light pb-sm last:border-0 last:pb-0">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-bold font-label-md text-text-primary">{review.users?.name || 'مستخدم'}</span>
                      <div className="flex text-accent-yellow">
                        {[...Array(5)].map((_, i) => (
                          <Icon name="star" className={`text-[14px] ${i < review.rating ? 'fill' : ''}`} key={i} />
                        ))}
                      </div>
                    </div>
                    <p className="font-body-sm text-on-surface mb-2">{review.content}</p>
                    {review.reply && (
                      <div className="bg-surface-container-low p-sm rounded-lg border-r-2 border-primary mr-4">
                        <p className="font-body-sm text-body-sm font-bold text-primary mb-1">رد الورشة:</p>
                        <p className="font-body-sm text-body-sm text-on-surface-variant italic">"{review.reply}"</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Column (Left) */}
        <aside className="space-y-md">
          {/* Contact Card */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl">
            <h3 className="text-label-lg font-label-lg font-bold text-text-primary mb-md">معلومات التواصل</h3>
            <div className="flex flex-col gap-sm">
              {!phone && !whatsappHref && (
                <p className="text-body-sm text-on-surface-variant">لم تُضف الورشة رقم تواصل بعد.</p>
              )}
              {phone && <a className="flex items-center justify-between p-3 border border-border-light rounded-lg hover:bg-surface-container-low transition-all active:scale-[0.98] hover:opacity-70" href={`tel:${phone}`} onClick={() => logAdContact('service', id!, 'call')}>
                <div className="flex items-center gap-xs">
                  <Icon name="call" className="text-accent-yellow" />
                  <span className="font-body-md text-body-md" dir="ltr">{phone}</span>
                </div>
                <span className="text-label-sm text-on-surface-variant">اتصل الآن</span>
              </a>}
              {whatsappHref && <a onClick={() => { incrementServiceAnalytics(id!, 'whatsapp_clicks'); logAdContact('service', id!, 'whatsapp'); }} className="flex items-center justify-center gap-xs p-3 bg-[#25D366] hover:bg-[#20bd5c] text-white rounded-lg transition-all font-bold active:scale-[0.98] hover:opacity-70" href={whatsappHref} target="_blank" rel="noreferrer">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766 0-3.18-2.587-5.771-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.747-2.874-2.512-2.96-2.626-.088-.113-.716-.953-.716-1.819 0-.866.454-1.292.614-1.457.16-.165.352-.206.468-.206s.232.004.334.009c.106.005.25-.04.391.302.144.35.496 1.208.54 1.298.043.09.073.197.015.312-.059.116-.088.188-.175.288-.088.1-.183.224-.263.302-.089.085-.182.179-.079.356.103.178.458.755.981 1.22.673.598 1.239.784 1.417.873.178.089.283.076.388-.045.105-.121.454-.528.575-.708.121-.18.243-.151.409-.09.167.061 1.06.501 1.241.591.182.091.303.136.347.21.045.075.045.432-.099.837z"></path></svg>
                واتساب
              </a>}
            </div>
          </div>

          {/* Hours Card */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl">
            <h3 className="text-label-lg font-label-lg font-bold text-text-primary mb-md">ساعات العمل</h3>
            <p className="text-body-sm font-body-sm text-text-primary font-bold leading-relaxed">
              {service.opening_hours || <span className="text-on-surface-variant font-normal">لم تُحدد الورشة أوقات العمل بعد.</span>}
            </p>
          </div>

          {/* Map Card */}
          <div className="bg-surface-white border border-border-light p-md rounded-xl">
            <h3 className="text-label-lg font-label-lg font-bold text-text-primary mb-md">موقع الورشة</h3>
            <a
              href={mapHref}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-sm p-3 border border-border-light rounded-lg hover:bg-surface-container-low transition-all active:scale-[0.98]"
            >
              <Icon name="location_on" className="text-accent-yellow text-[32px]" fill />
              <div className="flex-1">
                <div className="font-bold text-text-primary">{service.city || 'غير محدد'}</div>
                {service.address && <div className="text-body-sm text-on-surface-variant">{service.address}</div>}
              </div>
              <span className="text-label-sm text-secondary-bright font-bold">{service.maps_url ? 'افتح الخريطة' : 'ابحث في الخريطة'}</span>
            </a>
          </div>
        </aside>
      </div>
      </div>
    </>
  );
}
