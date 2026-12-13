import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { insertService, fetchGovernorates, uploadServiceImage, checkWorkshopStatus, fetchServiceCategories, fetchFreePlanMaxImages, workshopErrorMessage } from '../lib/queries/index';
import SEO from '../components/SEO';
import OpeningHoursPicker from '../components/OpeningHoursPicker';
import { formatHours } from '../lib/openingHours';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHONE_RE = /^\+?[0-9\s-]{7,15}$/;

export default function WorkshopRegistrationPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [photoWarning, setPhotoWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);
  const [existing, setExisting] = useState<{ id: string; name: string } | null>(null);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [openingHours, setOpeningHours] = useState(() => formatHours({ days: [true, true, true, true, true, true, false], from: 540, to: 1080, allDay: false }));
  const photosRef = useRef(photos);
  useEffect(() => { photosRef.current = photos; }, [photos]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);

  // New workshops start on the free plan, so they get its photo limit.
  const [MAX_PHOTOS, setMaxPhotos] = useState(1);
  useEffect(() => {
    fetchServiceCategories().then(setCategories).catch(console.error);
    fetchFreePlanMaxImages().then(setMaxPhotos).catch(console.error);
  }, []);

  // Errors show at the top of a long form: bring them into view.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useEffect(() => {
    fetchGovernorates().then(data => {
      setDbGovernorates(data.filter(g => g.is_active).map(g => g.name));
    }).catch(console.error);
  }, []);

  // One workshop per account: an owner who already registered goes to its dashboard.
  useEffect(() => {
    if (user) checkWorkshopStatus().then(setExisting).catch(console.error);
  }, [user]);

  // Free the preview URLs when the page closes (removed photos are freed in removePhoto).
  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.url)), []);

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    const accepted: { file: File; url: string }[] = [];
    for (const file of picked) {
      if (!PHOTO_TYPES.includes(file.type)) {
        setError('الصور المقبولة: JPG أو PNG أو WEBP');
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setError('حجم الصورة يجب ألا يتجاوز 5 ميغابايت');
        continue;
      }
      accepted.push({ file, url: URL.createObjectURL(file) });
    }
    const room = MAX_PHOTOS - photos.length;
    if (accepted.length > room) {
      accepted.slice(room).forEach(p => URL.revokeObjectURL(p.url));
      setError(MAX_PHOTOS === 1 ? 'الباقة المجانية تسمح بصورة واحدة' : `يمكنك إضافة ${MAX_PHOTOS} صور كحد أقصى`);
    }
    if (accepted.length) setPhotos([...photos, ...accepted.slice(0, room)]);
  };

  const removePhoto = (index: number) => {
    URL.revokeObjectURL(photos[index].url);
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) {
      setError('يجب تسجيل الدخول لتسجيل ورشة');
      return;
    }
    if (!openingHours) {
      setError('اختر يوم عمل واحداً على الأقل في أوقات العمل');
      return;
    }

    const formData = new FormData(e.currentTarget);
    const text = (key: string) => {
      const v = String(formData.get(key) ?? '').trim();
      return v || null;
    };
    if (!text('category_id')) {
      setError('اختر نوع الورشة');
      return;
    }
    if (!PHONE_RE.test(text('phone') || '')) {
      setError('رقم الهاتف غير صالح. اكتب أرقاماً فقط، مثل 0991000000');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    // Status, tier and counters are set by the server (services_guard).
    const serviceData = {
      user_id: user.id,
      name: text('name'),
      category_id: text('category_id'),
      description: text('description'),
      city: text('city'),
      address: text('address'),
      phone: text('phone'),
      opening_hours: openingHours,
      maps_url: text('maps_url'),
    };

    try {
      const created = await insertService(serviceData);
      let failed = 0;
      for (let i = 0; i < photos.length; i++) {
        try {
          await uploadServiceImage(created.id, photos[i].file, i);
        } catch (err) {
          console.error(err);
          failed++;
        }
      }
      if (failed) {
        setPhotoWarning(`تعذر رفع ${failed} من الصور. يمكنك إضافتها لاحقاً من لوحة الورشة.`);
      }
      setShowSuccess(true);
      setTimeout(() => navigate('/workshop-admin'), failed ? 6000 : 3000);
    } catch (err: any) {
      console.error(err);
      setError(workshopErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const schemaData = {
    "@context": "https://schema.org/",
    "@type": "LocalBusiness",
    "name": "تسجيل الورشات - كارنا",
    "description": "سجل ورشتك على منصة كارنا واستقبل عملاء جدد",
    "url": "https://carna.online/workshop-registration"
  };

  if (showSuccess) {
    return (
      <>
        <SEO
          title="تم تسجيل الورشة بنجاح"
          description="تم إرسال طلب تسجيل ورشتك. سيتواصل معك فريقنا قريباً لتفعيل الحساب"
          url="/workshop-registration"
          type="article"
          jsonLd={schemaData}
        />
        <div className="bg-background min-h-screen">
        <main className="mt-24 mb-16 px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
          <div className="bg-verification-blue/10 border border-verification-blue rounded-xl p-xl flex flex-col items-center justify-center text-center py-20">
            <span className="material-symbols-outlined text-[64px] text-verification-blue mb-md">check_circle</span>
            <h2 className="font-headline-md text-headline-md text-primary mb-sm font-bold">تم إرسال طلب تسجيل الورشة بنجاح!</h2>
            <p className="font-body-md text-body-md text-on-surface-variant">سيقوم فريقنا بمراجعة طلبك، وستظهر ورشتك في الدليل بعد الموافقة. يمكنك متابعة الطلب من لوحة الورشة.</p>
            {photoWarning && <p className="font-body-md text-body-md text-error mt-sm">{photoWarning}</p>}
          </div>
        </main>
      </div>
      </>
    );
  }

  if (existing) {
    return (
      <div className="bg-background min-h-screen">
        <main className="mt-24 mb-16 px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full">
          <div className="bg-surface-white border border-border-light rounded-xl p-xl flex flex-col items-center text-center gap-sm py-20">
            <span className="material-symbols-outlined text-[64px] text-primary">storefront</span>
            <h2 className="font-headline-md text-headline-md text-on-surface font-bold">لديك ورشة مسجلة: {existing.name}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant">يمكنك تعديل بياناتها وصورها ومتابعة حالة الطلب من لوحة الورشة.</p>
            <Link to="/workshop-admin" className="mt-sm bg-accent-yellow text-black font-bold px-lg py-sm rounded-lg hover:brightness-105">الذهاب إلى لوحة الورشة</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <>
      <SEO
        title="تسجيل ورشة جديدة"
        description="سجل ورشتك على كارنا واستقبل عملاء جدد. عملية تسجيل سهلة وسريعة للورشات والمعارض السوري"
        url="/workshop-registration"
        type="website"
        jsonLd={schemaData}
      />
      <div className="bg-background min-h-screen text-on-surface rtl">
      <main className="py-lg px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto w-full flex flex-col gap-lg">
        {/* Page Header */}
        <section className="flex flex-col gap-base">
          <h1 className="font-headline-lg text-headline-lg md:text-headline-lg text-primary">تسجيل ورشة جديدة</h1>
          <p className="font-body-md text-body-md text-tertiary">انضم إلى شبكة كارنا وابدأ في استقبال العملاء.</p>
          {error && <div ref={errorRef} role="alert" className="bg-error/10 text-error p-sm rounded-lg font-bold">{error}</div>}
        </section>
        
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
          {/* Form Body (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-lg">
            
            {/* Basic Info */}
            <div className="bg-surface-white border border-border-light rounded-xl p-lg flex flex-col gap-md">
              <div className="flex items-center gap-xs text-primary">
                <span className="material-symbols-outlined">storefront</span>
                <h2 className="font-headline-sm text-headline-sm">معلومات الورشة</h2>
              </div>
              <div className="grid grid-cols-1 gap-md">
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">اسم الورشة / المركز</label>
                  <input name="name" required className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all" placeholder="مثال: مركز العناية الملكي" type="text" />
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">نوع الورشة</label>
                  <select name="category_id" required defaultValue="" className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all">
                    <option value="">اختر نوع الورشة</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">وصف الورشة والخدمات المقدمة</label>
                  <textarea name="description" required rows={4} className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all" placeholder="اكتب وصفاً جذاباً للورشة والخدمات التي تقدمونها..."></textarea>
                </div>
              </div>
            </div>

            {/* Location & Contact */}
            <div className="bg-surface-white border border-border-light rounded-xl p-lg flex flex-col gap-md">
              <div className="flex items-center gap-xs text-primary">
                <span className="material-symbols-outlined">location_on</span>
                <h2 className="font-headline-sm text-headline-sm">الموقع والتواصل</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">المحافظة</label>
                  <select name="city" required className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all">
                    <option value="">اختر المحافظة</option>
                    {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">العنوان التفصيلي</label>
                  <input name="address" required className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all" placeholder="المنطقة، الشارع، علامة مميزة" type="text" />
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">رقم الهاتف للعملاء</label>
                  <input name="phone" required className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all" placeholder="مثال: 0991000000" type="tel" inputMode="tel" dir="ltr" />
                </div>
                <div className="flex flex-col gap-xs md:col-span-2">
                  <label className="font-label-lg text-label-lg text-on-surface-variant">أوقات العمل</label>
                  <OpeningHoursPicker
                    value={openingHours}
                    onChange={setOpeningHours}
                    selectClassName="bg-surface border border-border-light rounded-lg px-sm py-1 font-body-md text-body-md focus:border-accent-yellow outline-none"
                  />
                </div>
                <div className="flex flex-col gap-xs md:col-span-2">
                  <label className="font-label-lg text-label-lg text-on-surface-variant flex justify-between">
                    <span>رابط الموقع على الخريطة (Google Maps)</span>
                    <span className="text-tertiary">اختياري</span>
                  </label>
                  <input name="maps_url" className="bg-surface border border-border-light rounded-lg p-sm font-body-md text-body-md focus:border-accent-yellow outline-none transition-all" placeholder="انسخ رابط الموقع من Google Maps وألصقه هنا" type="url" dir="ltr" />
                </div>
              </div>
            </div>

            {/* Photos */}
            <div className="bg-surface-white border border-border-light rounded-xl p-lg flex flex-col gap-md">
              <div className="flex items-center gap-xs text-primary">
                <span className="material-symbols-outlined">photo_camera</span>
                <h2 className="font-headline-sm text-headline-sm">صور الورشة</h2>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant">{MAX_PHOTOS === 1 ? 'أضف صورة واحدة' : `أضف حتى ${MAX_PHOTOS} صور`} (JPG أو PNG أو WEBP، حتى 5 ميغابايت للصورة). الصورة الأولى هي الغلاف. اختياري، ويمكنك إضافة المزيد بعد ترقية الباقة.</p>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-sm">
                {photos.map((p, i) => (
                  <div key={p.url} className="aspect-square rounded-lg overflow-hidden relative border border-border-light">
                    <img src={p.url} alt={`صورة ${i + 1}`} className="w-full h-full object-cover" />
                    {i === 0 && <span className="absolute top-1 right-1 bg-primary text-white text-[10px] px-2 py-0.5 rounded">الغلاف</span>}
                    <button type="button" onClick={() => removePhoto(i)} aria-label="حذف الصورة" className="absolute top-1 left-1 w-7 h-7 rounded-full bg-error text-white flex items-center justify-center shadow">
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="aspect-square bg-surface-container-low border-2 border-dashed border-outline-variant rounded-lg flex flex-col items-center justify-center hover:border-accent-yellow transition-all gap-xs">
                    <span className="material-symbols-outlined text-outline text-[32px]">add_a_photo</span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">{photos.length === 0 ? 'صورة الواجهة' : 'إضافة صورة'}</span>
                  </button>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={handlePhotoPick} />
            </div>
          </div>

          {/* Sidebar (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-lg">
            <div className="bg-surface-white border border-border-light rounded-xl p-lg flex flex-col gap-md sticky top-24">
              <div className="flex items-center gap-xs text-primary">
                <span className="material-symbols-outlined">workspace_premium</span>
                <h2 className="font-headline-sm text-headline-sm">باقة الاشتراك</h2>
              </div>
              <div className="flex flex-col gap-sm">
                <p className="font-body-md text-body-md text-on-surface">
                  تبدأ كل ورشة على <strong>الباقة المجانية</strong> وتظهر في دليل الورشات بعد موافقة فريق كارنا.
                </p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  بعد الموافقة يمكنك الترقية إلى باقة مدفوعة من صفحة الباقات، ويُخصم المبلغ من رصيد محفظتك.
                </p>
                <Link to="/plans" className="font-label-lg text-label-lg text-secondary-bright hover:underline">عرض الباقات</Link>
              </div>

              <div className="pt-md border-t border-border-light mt-xs flex flex-col gap-sm">
                <button disabled={isSubmitting} className="w-full bg-accent-yellow text-black font-headline-sm text-headline-sm py-sm rounded-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-70" type="submit">
                  {isSubmitting ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                      جاري الإرسال...
                    </>
                  ) : (
                    'إرسال طلب التسجيل'
                  )}
                </button>
                <p className="text-[12px] text-tertiary text-center leading-relaxed">
                  بالضغط على إرسال، أنت توافق على شروط وأحكام كارنا لتسجيل الورشات. سيتم مراجعة الطلب قبل ظهور الورشة.
                </p>
              </div>
            </div>
          </div>
        </form>
      </main>
      </div>
    </>
  );
}
