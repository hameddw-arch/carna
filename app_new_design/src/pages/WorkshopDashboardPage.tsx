import { COUNT, formatCount } from '../lib/format';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchUserService, updateService, uploadServiceImage, deleteServiceImage, fetchServiceReviews, replyToReview, fetchGovernorates, fetchServiceCategories, fetchServiceMaxImages, workshopErrorMessage } from '../lib/queries/index';
import logoDark from '../assets/carna-logo.svg';
import logoLight from '../assets/carna-logo-white.svg';
import OpeningHoursPicker from '../components/OpeningHoursPicker';
import NotificationBell from '../components/NotificationBell';
import Icon from '../components/Icon';
import PageLoading from '../components/ui/PageLoading';
import LoadError from '../components/ui/LoadError';

export default function WorkshopDashboardPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [service, setService] = useState<any>(null);
  const [serviceLoaded, setServiceLoaded] = useState(false);
  const [serviceError, setServiceError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [governorates, setGovernorates] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    category_id: '',
    description: '',
    city: '',
    address: '',
    maps_url: '',
    phone: '',
    opening_hours: ''
  });
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [newSpecialty, setNewSpecialty] = useState('');
  const [reviews, setReviews] = useState<any[]>([]);
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});
  const [activeTab, setActiveTab] = useState<'dashboard' | 'reviews'>('dashboard');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    fetchServiceCategories().then(setCategories).catch(console.error);
  }, []);

  // Photo limit comes from the workshop's plan (checked again on the server).
  const [maxImages, setMaxImages] = useState(1);
  useEffect(() => {
    if (service?.id) fetchServiceMaxImages(service.id).then(setMaxImages).catch(console.error);
  }, [service?.id]);

  useEffect(() => {
    fetchGovernorates()
      .then(data => setGovernorates(data.filter(g => g.is_active).map(g => g.name)))
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (user) {
      fetchUserService(user.id)
        .then(data => {
          if (data) {
            setService(data);
            setFormData({
              name: data.name || '',
              category_id: data.category_id || '',
              description: data.description || '',
              city: data.city || '',
              address: data.address || '',
              maps_url: data.maps_url || '',
              phone: data.phone || '',
              opening_hours: data.opening_hours || ''
            });
            setSpecialties(data.service_types || []);
            fetchServiceReviews(data.id).then(setReviews).catch(console.error);
          }
        })
        .catch(err => { console.error(err); setServiceError(true); })
        .finally(() => setServiceLoaded(true));
    }
  }, [user, attempt]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSave = async () => {
    if (!service) return;
    const name = formData.name.trim();
    const phone = formData.phone.trim();
    const mapsUrl = formData.maps_url.trim();
    if (!name) { alert('اسم الورشة مطلوب.'); return; }
    if (!formData.city) { alert('اختر المحافظة.'); return; }
    if (phone && !/^\+?[0-9\s-]{7,15}$/.test(phone)) { alert('رقم الهاتف غير صالح. اكتب أرقاماً فقط، مثل 0991000000.'); return; }
    if (mapsUrl && !/^https?:\/\//i.test(mapsUrl)) { alert('رابط الخريطة يجب أن يبدأ بـ https://'); return; }
    setIsSaving(true);
    try {
      const updates = {
        name,
        category_id: formData.category_id || null,
        description: formData.description.trim() || null,
        city: formData.city,
        address: formData.address.trim() || null,
        maps_url: mapsUrl || null,
        phone: phone || null,
        opening_hours: formData.opening_hours.trim() || null,
        service_types: specialties
      };
      const updated = await updateService(service.id, updates);
      // Keep the joined images and category the update response does not return.
      const category = categories.find(c => c.id === updated.category_id)?.name ?? '';
      setService({ ...service, ...updated, images: service.images, category });
      alert('تم حفظ البيانات بنجاح');
    } catch (err) {
      console.error(err);
      alert(workshopErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const addSpecialty = () => {
    if (newSpecialty.trim() && !specialties.includes(newSpecialty.trim())) {
      setSpecialties([...specialties, newSpecialty.trim()]);
      setNewSpecialty('');
    }
  };

  const removeSpecialty = (spec: string) => {
    setSpecialties(specialties.filter(s => s !== spec));
  };

  const handleReplyChange = (reviewId: string, text: string) => {
    setReplyText({ ...replyText, [reviewId]: text });
  };

  const handleSendReply = async (reviewId: string) => {
    const text = (replyText[reviewId] || '').trim();
    if (!text) return;
    if (text.length > 1000) { alert('الرد طويل جداً (الحد 1000 حرف).'); return; }
    try {
      await replyToReview(reviewId, text);
      alert('تم إرسال الرد بنجاح');
      setReviews(reviews.map(r => r.id === reviewId ? { ...r, reply: text } : r));
    } catch (e) {
      console.error(e);
      alert('خطأ في إرسال الرد');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again
    if (!file || !service) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('الصيغ المسموحة: JPG أو PNG أو WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('حجم الصورة أكبر من 5 ميغابايت.');
      return;
    }
    
    if (service.images && service.images.length >= maxImages) {
      alert(`باقتك تسمح بـ ${maxImages} ${maxImages === 1 ? 'صورة' : 'صور'}. احذف صورة أو رقِّ الباقة لإضافة المزيد.`);
      return;
    }
    
    setIsSaving(true);
    try {
      const order = (service.images || []).reduce((m: number, img: any) => Math.max(m, (img.order ?? 0) + 1), 0);
      const newImage = await uploadServiceImage(service.id, file, order);
      if (newImage) {
        setService({ 
          ...service, 
          images: [...(service.images || []), newImage] 
        });
      }
    } catch (err: any) {
      console.error(err);
      alert(String(err?.message || '').includes('MAX_IMAGES')
        ? 'وصلت إلى حد الصور في باقتك. احذف صورة أو رقِّ الباقة.'
        : 'حدث خطأ أثناء رفع الصورة');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageDelete = async (imageId: string) => {
    if (!confirm('هل أنت متأكد من حذف هذه الصورة؟')) return;
    setIsSaving(true);
    try {
      await deleteServiceImage(imageId);
      setService({
        ...service,
        images: service.images.filter((img: any) => img.id !== imageId)
      });
    } catch (err) {
      console.error(err);
      alert('حدث خطأ أثناء حذف الصورة');
    } finally {
      setIsSaving(false);
    }
  };

  if (authLoading) return <PageLoading />;
  if (!user) return <div className="p-xl text-center">الرجاء تسجيل الدخول</div>;
  if (!serviceLoaded) return <PageLoading />;
  if (serviceError) return <div className="p-md max-w-xl mx-auto"><LoadError onRetry={() => { setServiceError(false); setServiceLoaded(false); setAttempt(n => n + 1); }} /></div>;
  if (!service) {
    return (
      <div className="bg-background min-h-screen flex items-center justify-center p-xl rtl">
        <div className="bg-surface-white border border-border-light rounded-xl p-xl text-center flex flex-col items-center gap-sm max-w-md">
          <Icon name="storefront" className="text-[56px] text-primary" />
          <h1 className="font-headline-md text-headline-md text-on-surface font-bold">لا توجد ورشة مسجلة على حسابك</h1>
          <p className="font-body-md text-body-md text-on-surface-variant">سجّل ورشتك لتظهر في دليل الورشات بعد موافقة فريق كارنا.</p>
          <Link to="/workshop-registration" className="mt-sm bg-accent-yellow text-black font-bold px-lg py-sm rounded-lg hover:brightness-105">تسجيل ورشة</Link>
          <Link to="/dashboard" className="font-label-lg text-label-lg text-on-surface-variant hover:underline">العودة إلى لوحة التحكم</Link>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };
  const coverUrl = service.images?.[0]?.url || service.logo_url || null;

  return (
    <div className="bg-background text-on-surface min-h-screen flex flex-col overflow-x-hidden">
      
      {/* TopNavBar */}
      <nav className="bg-surface-white w-full sticky top-0 z-50 border-b border-border-light rtl">
        <div className="flex justify-between items-center h-16 px-gutter max-w-container-max mx-auto">
          <div className="flex items-center gap-sm">
            <div className="flex items-center gap-xs cursor-pointer group">
              <div className="text-left hidden md:block">
                <p className="font-label-lg text-label-lg text-on-surface font-bold text-right">{user.name || service.name}</p>
                <p className="font-label-sm text-label-sm text-tertiary text-right">{service.city}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-primary font-bold overflow-hidden border-2 border-border-light">
                {coverUrl ? (
                  <img alt={service.name} className="w-full h-full object-cover" src={coverUrl} />
                ) : (
                  <Icon name="storefront" />
                )}
              </div>
            </div>
            <div className="h-8 w-px bg-border-light mx-xs"></div>
            <NotificationBell />
            <Link to="/contact" aria-label="المساعدة" className="relative p-2 text-on-surface-variant hover:bg-surface-container transition-colors rounded-full active:scale-95">
              <Icon name="help" />
            </Link>
          </div>
          <div className="flex items-center gap-md">
            <div className="hidden md:flex items-center gap-md ml-10">
              <Link className="text-on-surface-variant font-medium hover:text-primary transition-colors active:scale-95" to="/">الرئيسية</Link>
              <Link className="text-on-surface-variant font-medium hover:text-primary transition-colors font-bold border-b-2 border-primary pb-1 active:scale-95" to="/workshops">ورشات الصيانة</Link>
              <Link className="text-on-surface-variant font-medium hover:text-primary transition-colors active:scale-95" to="/dashboard">لوحة حسابي</Link>
            </div>
            <Link to="/" className="h-10 flex items-center gap-2">
              <img src={logoDark} alt="CARNA" className="h-8 w-auto dark:hidden" />
              <img src={logoLight} alt="CARNA" className="h-8 w-auto hidden dark:block" />
            </Link>
          </div>
        </div>
      </nav>

      <div className="flex max-w-container-max mx-auto rtl w-full flex-grow">
        {/* SideNavBar */}
        <aside className="w-64 h-[calc(100vh-80px)] sticky top-20 border-l border-border-light flex flex-col py-md hidden md:flex bg-inverse-surface">
          <div className="flex flex-col gap-2 flex-grow">
            <a onClick={(e) => { e.preventDefault(); setActiveTab('dashboard'); }} className={`flex items-center gap-xs px-sm py-3 rounded-lg transition-all active:scale-95 cursor-pointer ${activeTab === 'dashboard' ? 'bg-white/10 text-white font-bold border-r-2 border-accent-yellow' : 'text-white/70 hover:bg-white/10'}`}>
              <div className="flex items-center gap-2">
                <Icon name="storefront" />
                <span className="font-label-lg text-label-lg">لوحة الورشة</span>
              </div>
            </a>
            <a onClick={(e) => { e.preventDefault(); setActiveTab('reviews'); }} className={`flex items-center gap-xs px-sm py-3 rounded-lg transition-all active:scale-95 cursor-pointer ${activeTab === 'reviews' ? 'bg-white/10 text-white font-bold border-r-2 border-accent-yellow' : 'text-white/70 hover:bg-white/10'}`}>
              <Icon name="star_rate" />
              <span className="font-label-lg text-label-lg">التقييمات</span>
            </a>
            <Link to="/plans" className="flex items-center gap-xs px-sm py-3 text-white/70 hover:bg-white/10 rounded-lg transition-all active:scale-95">
              <Icon name="workspace_premium" />
              <span className="font-label-lg text-label-lg">الباقات والاشتراكات</span>
            </Link>
            <Link to={`/workshop/${service.id}`} className="flex items-center gap-xs px-sm py-3 text-white/70 hover:bg-white/10 rounded-lg transition-all active:scale-95">
              <Icon name="open_in_new" />
              <span className="font-label-lg text-label-lg">صفحة الورشة كما يراها العملاء</span>
            </Link>
            <Link to="/account-settings" className="flex items-center gap-xs px-sm py-3 text-white/70 hover:bg-white/10 rounded-lg transition-all active:scale-95">
              <Icon name="settings" />
              <span className="font-label-lg text-label-lg">إعدادات الحساب</span>
            </Link>
          </div>
          <div className="border-t border-white/10 pt-4">
            <button type="button" onClick={handleLogout} className="w-full flex items-center gap-xs px-sm py-3 text-white/60 hover:text-white transition-all active:scale-95">
              <Icon name="logout" />
              <span className="font-label-lg text-label-lg">تسجيل الخروج</span>
            </button>
          </div>
        </aside>

        <main className="flex-grow p-gutter md:p-lg pb-24 md:pb-lg min-w-0">
          {activeTab === 'dashboard' ? (
            <>
              {/* Header Section */}
              <div className="mb-lg">
            <h1 className="font-headline-lg text-headline-lg text-on-surface mb-xs">لوحة تحكم الورشة</h1>
            <p className="font-body-md text-body-md text-on-surface-variant">إدارة بيانات ورشة "{service.name}" وتحليلات الأداء</p>
          </div>

          {service.status === 'pending' && (
            <div className="mb-lg flex items-start gap-sm p-md rounded-xl border border-accent-yellow bg-accent-yellow/10">
              <Icon name="hourglass_top" className="text-primary" />
              <p className="font-body-md text-body-md text-on-surface">طلبك قيد المراجعة. لن تظهر الورشة في الدليل قبل موافقة فريق كارنا، ويمكنك إكمال البيانات والصور الآن.</p>
            </div>
          )}
          {service.status === 'rejected' && (
            <div className="mb-lg flex items-start gap-sm p-md rounded-xl border border-error bg-error/10">
              <Icon name="block" className="text-error" />
              <p className="font-body-md text-body-md text-on-surface">لم تتم الموافقة على الورشة. راجع البيانات وتواصل مع فريق كارنا.</p>
            </div>
          )}

          {/* Analytics Bento Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-sm mb-lg">
            <div className="bg-surface-white border border-border-light p-md rounded-xl col-span-1 hover:shadow-sm hover:-translate-y-0.5 transition-all">
              <div className="flex justify-between items-start mb-base">
                <Icon name="visibility" className="text-secondary" />
              </div>
              <p className="font-body-sm text-body-sm text-tertiary">إجمالي المشاهدات</p>
              <h2 className="font-headline-sm text-headline-sm font-bold">{service?.views_count || 0}</h2>
            </div>
            <div className="bg-surface-white border border-border-light p-md rounded-xl col-span-1 hover:shadow-sm hover:-translate-y-0.5 transition-all">
              <div className="flex justify-between items-start mb-base">
                <Icon name="chat" className="text-verification-blue" />
              </div>
              <p className="font-body-sm text-body-sm text-tertiary">نقرات واتساب</p>
              <h2 className="font-headline-sm text-headline-sm font-bold">{service?.whatsapp_clicks || 0}</h2>
            </div>
            <div className="bg-surface-white border border-border-light p-md rounded-xl col-span-1 hover:shadow-sm hover:-translate-y-0.5 transition-all">
              <div className="flex justify-between items-start mb-base">
                <Icon name="star" className="text-accent-yellow fill" />
                <span className="text-tertiary text-xs font-bold font-label-sm text-label-sm">من {formatCount(service?.reviews_count || 0, COUNT.review, true)}</span>
              </div>
              <p className="font-body-sm text-body-sm text-tertiary">متوسط التقييم</p>
              <h2 className="font-headline-sm text-headline-sm font-bold">{service?.rating || 0}</h2>
            </div>
            <div className="bg-surface-white border border-border-light p-md rounded-xl col-span-1 hover:shadow-sm hover:-translate-y-0.5 transition-all">
              <div className="flex justify-between items-start mb-base">
                <Icon name="share" className="text-error" />
              </div>
              <p className="font-body-sm text-body-sm text-tertiary">عدد المشاركات</p>
              <h2 className="font-headline-sm text-headline-sm font-bold">{service?.shares_count || 0}</h2>
            </div>
          </div>

          {/* Content Split Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
            {/* Details & Specialities Column */}
            <div className="lg:col-span-2 space-y-lg">
              {/* Edit Workshop Details */}
              <section className="bg-surface-white border border-border-light p-lg rounded-xl">
                <div className="flex flex-wrap gap-sm justify-between items-center mb-md">
                  <h2 className="font-headline-sm text-headline-sm">بيانات الورشة</h2>
                  <button onClick={handleSave} disabled={isSaving} className="min-h-11 px-md rounded-lg bg-primary-container text-on-primary-container font-bold text-label-lg disabled:opacity-60">
                    {isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                  </button>
                </div>
                <div className="space-y-md">
                  <div>
                    <label className="block font-label-lg text-label-lg mb-base">اسم الورشة</label>
                    <input name="name" value={formData.name} onChange={handleInputChange} className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none" type="text" placeholder="مثال: ورشة النجم الذهبي لصيانة السيارات" />
                  </div>
                  <div>
                    <label className="block font-label-lg text-label-lg mb-base">نوع الورشة</label>
                    <select name="category_id" value={formData.category_id} onChange={handleInputChange} className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none">
                      <option value="">اختر نوع الورشة</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-label-lg text-label-lg mb-base">الوصف</label>
                    <textarea name="description" value={formData.description} onChange={handleInputChange} className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none" rows={3} placeholder="اكتب وصفاً جذاباً لورشتك..."></textarea>
                  </div>
                  
                  {/* Specialty Chips */}
                  <div>
                    <label className="block font-label-lg text-label-lg mb-xs">التخصصات</label>
                    <div className="flex flex-wrap gap-xs mb-sm">
                      {specialties.map(spec => (
                        <span key={spec} className="border border-border-light text-on-surface ps-sm rounded-lg text-body-md inline-flex items-center">
                          {spec} 
                          <button type="button" onClick={() => removeSpecialty(spec)} aria-label={`إزالة ${spec}`} className="w-11 h-11 flex items-center justify-center"><Icon name="close" className="text-[18px]" /></button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input type="text" value={newSpecialty} onChange={(e) => setNewSpecialty(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSpecialty()} placeholder="إضافة تخصص جديد..." aria-label="تخصص جديد" className="min-w-0 flex-1 min-h-11 bg-surface-container-low border border-border-light rounded-lg px-md text-body-md" />
                      <button onClick={addSpecialty} className="min-h-11 px-md rounded-lg border border-primary text-primary font-bold text-label-lg hover:bg-primary-container/10">إضافة</button>
                    </div>
                  </div>

                  {/* Photos Section */}
                  <div>
                    <div className="flex justify-between items-end mb-xs">
                      <label className="block font-label-lg text-label-lg">صور الورشة ({service?.images?.length || 0}/{maxImages})</label>
                      {service?.images?.length > 0 && <span className="text-tertiary text-xs">الصورة الأولى هي الغلاف</span>}
                    </div>
                    <div className="grid grid-cols-3 gap-sm">
                      {service?.images?.map((img: any, index: number) => (
                        <div key={img.id} className="aspect-square rounded-lg overflow-hidden relative group border border-border-light">
                          <img alt={`Workshop ${index + 1}`} className="w-full h-full object-cover" src={img.url} />
                          <div className="absolute top-1 end-1 md:inset-0 md:bg-black/40 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity flex flex-col items-center justify-center gap-sm">
                            <button type="button" onClick={() => handleImageDelete(img.id)} aria-label={`حذف الصورة ${index + 1}`} className="w-9 h-9 rounded-full bg-error text-white flex items-center justify-center hover:scale-110 transition-transform shadow-md">
                              <Icon name="delete" className="text-[18px]" />
                            </button>
                          </div>
                          {index === 0 && (
                            <div className="absolute top-1 right-1 bg-primary-container text-on-primary-container text-[10px] px-2 py-0.5 rounded shadow">
                              الرئيسية
                            </div>
                          )}
                        </div>
                      ))}
                      {(!service?.images || service.images.length < 5) && (
                        <div onClick={() => !isSaving && fileInputRef.current?.click()} className={`aspect-square border-2 border-dashed border-border-light rounded-lg flex flex-col items-center justify-center text-tertiary cursor-pointer hover:bg-surface-container-low transition-colors ${isSaving ? 'opacity-50 pointer-events-none' : 'active:scale-95'}`}>
                          <Icon name="add_a_photo" className="text-[32px] mb-xs" />
                          <span className="font-label-sm text-label-sm">رفع صورة</span>
                          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} disabled={isSaving} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Reviews Management */}
              <section className="bg-surface-white border border-border-light p-lg rounded-xl">
                <div className="flex justify-between items-center mb-md">
                  <h2 className="font-headline-sm text-headline-sm">آخر التقييمات</h2>
                  <button type="button" onClick={() => setActiveTab('reviews')} className="min-h-11 px-xs text-on-surface text-label-lg underline underline-offset-4 decoration-outline">مشاهدة الكل</button>
                </div>
                <div className="space-y-md">
                  {reviews.length === 0 ? (
                    <p className="text-tertiary font-body-sm">لا توجد تقييمات حتى الآن.</p>
                  ) : (
                    reviews.map(review => (
                      <div key={review.id} className="border-b border-border-light pb-md">
                        <div className="flex justify-between mb-xs">
                          <div className="flex items-center gap-sm">
                            <div className="w-8 h-8 bg-surface-container rounded-full flex items-center justify-center font-bold text-primary font-label-lg text-label-lg">
                              {review.users?.name?.charAt(0) || 'م'}
                            </div>
                            <span className="font-label-lg text-label-lg font-bold">{review.users?.name || 'مستخدم'}</span>
                          </div>
                          <div className="flex text-accent-yellow">
                            {[...Array(5)].map((_, i) => (
                              <Icon name="star" className={`text-sm ${i < review.rating ? 'fill' : ''}`} key={i} />
                            ))}
                          </div>
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface mb-sm">{review.content}</p>
                        
                        {review.reply ? (
                          <div className="bg-surface-container-low p-sm rounded-lg border-r-2 border-primary">
                            <p className="font-body-sm text-body-sm font-bold text-primary mb-1">ردك:</p>
                            <p className="font-body-sm text-body-sm text-on-surface-variant italic">"{review.reply}"</p>
                          </div>
                        ) : (
                          <div className="relative">
                            <input 
                              value={replyText[review.id] || ''}
                              onChange={(e) => handleReplyChange(review.id, e.target.value)}
                              className="w-full bg-surface-container-low border border-border-light rounded-lg pr-md pl-12 py-2 font-body-sm text-body-sm outline-none focus:ring-1 focus:ring-primary" 
                              placeholder="اكتب رداً..." 
                              type="text" 
                              onKeyDown={(e) => e.key === 'Enter' && handleSendReply(review.id)}
                            />
                            <button onClick={() => handleSendReply(review.id)} className="absolute left-2 top-1/2 -translate-y-1/2 text-primary font-bold font-label-sm text-label-sm hover:underline active:scale-95 transition-transform">إرسال</button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Secondary Info Column */}
            <div className="space-y-lg">
              {/* Quick Actions */}
              <div className="bg-surface-white border border-border-light p-lg rounded-xl">
                <h2 className="font-headline-sm text-headline-sm mb-md">إجراءات سريعة</h2>
                <div className="grid grid-cols-1 gap-sm">
                  <button onClick={() => alert('هذه الميزة قيد التطوير وقريباً سيتم إطلاقها')} className="flex items-center gap-sm p-sm rounded-lg hover:bg-surface-container-low border border-border-light transition-colors group active:scale-95 text-right w-full">
                    <span className="p-2 rounded bg-surface-container text-primary group-hover:bg-primary-container group-hover:text-on-primary-container transition-colors inline-flex"><Icon name="campaign" /></span>
                    <div>
                      <p className="font-label-lg text-label-lg font-bold">إنشاء إعلان ترويجي</p>
                      <p className="font-body-sm text-body-sm text-tertiary">زيادة ظهور ورشتك (قريباً)</p>
                    </div>
                  </button>
                  <button onClick={() => alert('هذه الميزة قيد التطوير وقريباً سيتم إطلاقها')} className="flex items-center gap-sm p-sm rounded-lg hover:bg-surface-container-low border border-border-light transition-colors group active:scale-95 text-right w-full">
                    <span className="p-2 rounded bg-surface-container text-verification-blue group-hover:bg-verification-blue group-hover:text-white transition-colors inline-flex"><Icon name="verified" /></span>
                    <div>
                      <p className="font-label-lg text-label-lg font-bold">توثيق الحساب</p>
                      <p className="font-body-sm text-body-sm text-tertiary">احصل على شارة التوثيق (قريباً)</p>
                    </div>
                  </button>
                  <button onClick={() => alert('هذه الميزة قيد التطوير وقريباً سيتم إطلاقها')} className="flex items-center gap-sm p-sm rounded-lg hover:bg-surface-container-low border border-border-light transition-colors group active:scale-95 text-right w-full">
                    <span className="p-2 rounded bg-surface-container text-error group-hover:bg-error group-hover:text-white transition-colors inline-flex"><Icon name="analytics" /></span>
                    <div>
                      <p className="font-label-lg text-label-lg font-bold">تقرير شهري</p>
                      <p className="font-body-sm text-body-sm text-tertiary">تحميل إحصائيات مفصلة (قريباً)</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Location Card */}
              <div className="bg-surface-white border border-border-light p-lg rounded-xl flex flex-col gap-md">
                <div className="flex justify-between items-center">
                  <h2 className="font-headline-sm text-headline-sm">الموقع الجغرافي</h2>
                  
                </div>
                
                <div className="flex flex-col gap-sm">
                  <div>
                    <label className="block font-label-sm text-label-sm text-on-surface-variant mb-xs">المحافظة</label>
                    <select name="city" value={formData.city} onChange={handleInputChange} className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none">
                      <option value="">اختر المحافظة</option>
                      {formData.city && !governorates.includes(formData.city) && <option value={formData.city}>{formData.city}</option>}
                      {governorates.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-label-sm text-label-sm text-on-surface-variant mb-xs">العنوان التفصيلي</label>
                    <input type="text" name="address" value={formData.address} onChange={handleInputChange} placeholder="المنطقة، الشارع، علامة مميزة" className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none" />
                  </div>
                  <div>
                    <label className="block font-label-sm text-label-sm text-on-surface-variant mb-xs">رابط خرائط جوجل (Google Maps)</label>
                    <div className="flex gap-2">
                      <input type="url" name="maps_url" value={formData.maps_url} onChange={handleInputChange} placeholder="https://maps.google.com/..." className="flex-grow bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none" dir="ltr" />
                      <a href="https://www.google.com/maps" target="_blank" rel="noreferrer" className="flex items-center justify-center bg-surface-container border border-border-light rounded-lg px-sm hover:bg-surface-container-high transition-colors text-primary" title="افتح الخرائط لتحديد الموقع">
                        <Icon name="map" className="text-[20px]" />
                      </a>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">يساعد هذا الرابط الزبائن في الوصول إلى ورشتك مباشرة باستخدام خرائط جوجل.</p>
                  </div>
                  <div>
                    <label className="block font-label-sm text-label-sm text-on-surface-variant mb-xs">رقم الهاتف للعملاء</label>
                    <input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} dir="ltr" className="w-full bg-surface-container-low border border-border-light rounded-lg px-md py-xs font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none" />
                  </div>
                  <div>
                    <label className="block font-label-sm text-label-sm text-on-surface-variant mb-xs">أوقات العمل</label>
                    <OpeningHoursPicker
                      value={formData.opening_hours}
                      onChange={v => setFormData(prev => ({ ...prev, opening_hours: v }))}
                      selectClassName="bg-surface-container-low border border-border-light rounded-lg px-sm py-1 font-body-md text-body-md focus:ring-1 focus:ring-primary outline-none"
                    />
                  </div>
                  <button onClick={handleSave} disabled={isSaving} className="self-start min-h-11 px-md rounded-lg bg-primary-container text-on-primary-container font-bold text-label-lg disabled:opacity-60">
                    {isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                  </button>
                </div>


              </div>
            </div>
          </div>
        </>
      ) : (
            <div className="mb-lg">
              <h1 className="font-headline-lg text-headline-lg text-on-surface mb-xs">التقييمات والمراجعات</h1>
              <p className="font-body-md text-body-md text-tertiary">شاهد آراء عملائك ورد عليها لزيادة ثقتهم</p>
              
              <div className="mt-md space-y-md">
                {reviews.length === 0 ? (
                  <div className="bg-surface-white border border-border-light p-xl rounded-xl text-center">
                    <Icon name="star_rate" className="text-[48px] text-tertiary mb-sm" />
                    <h3 className="font-headline-sm text-headline-sm text-text-primary">لا توجد تقييمات حتى الآن</h3>
                    <p className="text-body-md text-tertiary mt-2">ستظهر هنا تقييمات العملاء فور إضافتها.</p>
                  </div>
                ) : (
                  reviews.map(review => (
                    <div key={review.id} className="bg-surface-white border border-border-light p-md rounded-xl">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <span className="font-bold font-label-lg text-text-primary block">{review.users?.name || 'مستخدم'}</span>
                          <span className="text-label-sm text-tertiary block mt-1">{new Date(review.created_at).toLocaleDateString('ar-SY-u-ca-gregory')}</span>
                        </div>
                        <div className="flex text-accent-yellow">
                          {[...Array(5)].map((_, i) => (
                            <Icon name="star" className={`text-[16px] ${i < review.rating ? 'fill' : ''}`} key={i} />
                          ))}
                        </div>
                      </div>
                      <p className="font-body-md text-on-surface mb-md bg-surface-container-low p-sm rounded-lg">{review.content}</p>
                      
                      {review.reply ? (
                        <div className="bg-primary-container/20 p-sm rounded-lg border-r-2 border-primary mr-4">
                          <p className="font-body-sm font-bold text-primary mb-1">ردك:</p>
                          <p className="font-body-sm text-on-surface">{review.reply}</p>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            value={replyText[review.id] || ''}
                            onChange={(e) => setReplyText({...replyText, [review.id]: e.target.value})}
                            placeholder="اكتب ردك هنا..." 
                            className="flex-grow bg-surface-container-low border border-border-light rounded-lg px-sm py-2 font-body-sm outline-none focus:ring-1 focus:ring-primary"
                          />
                          <button 
                            onClick={() => handleSendReply(review.id)}
                            disabled={!replyText[review.id]?.trim()}
                            className="bg-primary-container text-on-primary-container px-md py-2 rounded-lg font-bold font-label-sm active:scale-95 transition-all disabled:opacity-50"
                          >
                            إضافة رد
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-surface-container-highest w-full mt-auto border-t border-border-light py-lg px-margin-desktop flex flex-col items-center gap-sm rtl">
        <div className="flex gap-md flex-wrap justify-center">
          <Link className="text-tertiary hover:text-primary transition-opacity duration-200 hover:underline font-body-sm text-body-sm" to="/about">عن كارنا</Link>
          <Link className="text-tertiary hover:text-primary transition-opacity duration-200 hover:underline font-body-sm text-body-sm" to="/terms">الشروط والأحكام</Link>
          <Link className="text-tertiary hover:text-primary transition-opacity duration-200 hover:underline font-body-sm text-body-sm" to="/privacy">سياسة الخصوصية</Link>
          <Link className="text-tertiary hover:text-primary transition-opacity duration-200 hover:underline font-body-sm text-body-sm" to="/contact">تواصل معنا</Link>
        </div>
        <p className="text-on-surface font-body-sm text-body-sm">© {new Date().getFullYear()} كارنا. جميع الحقوق محفوظة.</p>
      </footer>

      {/* Mobile Bottom NavBar (Workshop Specific) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-surface-white border-t border-border-light flex justify-around items-center py-xs z-50">
        <button onClick={() => setActiveTab('dashboard')} className={`flex flex-col items-center active:scale-95 transition-transform ${activeTab === 'dashboard' ? 'text-primary' : 'text-tertiary'}`}>
          <Icon name="storefront" />
          <span className="text-[10px] font-label-sm">الورشة</span>
        </button>
        <button onClick={() => setActiveTab('reviews')} className={`flex flex-col items-center active:scale-95 transition-transform ${activeTab === 'reviews' ? 'text-primary' : 'text-tertiary'}`}>
          <Icon name="star_rate" />
          <span className="text-[10px] font-label-sm">التقييمات</span>
        </button>
        <button onClick={() => navigate('/plans')} className="flex flex-col items-center text-tertiary active:scale-95 transition-transform">
          <Icon name="workspace_premium" />
          <span className="text-[10px] font-label-sm">الباقات</span>
        </button>
        <button onClick={() => navigate('/dashboard')} className="flex flex-col items-center text-tertiary active:scale-95 transition-transform">
          <Icon name="person" />
          <span className="text-[10px] font-label-sm">حسابي</span>
        </button>
        <button onClick={handleLogout} className="flex flex-col items-center text-tertiary active:scale-95 transition-transform">
          <Icon name="logout" />
          <span className="text-[10px] font-label-sm">خروج</span>
        </button>
      </div>
    </div>
  );
}
