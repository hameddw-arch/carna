import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { useAuth } from '../contexts/AuthContext';
import { fetchGovernorates } from '../lib/queries/index';
import {
  fetchMyRentalOffice, fetchOfficeLicense, createRentalOffice, updateRentalOffice, saveOfficeLicense,
  type RentalOffice, type OfficeInput,
} from '../lib/queries/rentals';
import { uploadImage, uploadLicense, validateImage } from '../lib/imageUpload';
import { toInternationalPhone, toLocalPhone } from '../lib/phone';
import { STATUS_INFO } from '../components/rentals/rentalLabels';

const inputCls = 'w-full bg-surface border border-border-light rounded-lg p-sm min-h-11 font-body-md text-body-md focus:border-accent-yellow outline-none';
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PHONE_RE = /^09\d{8}$/;


function errorText(err: unknown): string {
  const e = err as { code?: string; message?: string };
  if (e?.code === '23505' || /duplicate key/.test(e?.message ?? '')) return 'رابط الصفحة مستخدم من مكتب آخر، اختر رابطاً مختلفاً.';
  if (e?.message === 'INVALID_FILE') return 'الملف يجب أن يكون صورة JPG أو PNG أو WebP بحجم أقل من 10 ميغابايت.';
  if (e?.message === 'UPLOAD_FAILED') return 'تعذّر رفع صورة الرخصة، حاول مرة أخرى.';
  if (/INVALID_LICENSE_KEY/.test(e?.message ?? '')) return 'تعذّر حفظ الرخصة، ارفع الصورة من جديد.';
  return 'تعذّر الحفظ، تحقق من الحقول وحاول مرة أخرى.';
}

/** P3-02: an owner registers one office; it stays pending until an admin approves it. */
export default function RentalRegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [office, setOffice] = useState<RentalOffice | null | undefined>(undefined);
  const [hasLicense, setHasLicense] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [governorates, setGovernorates] = useState<string[]>([]);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetchGovernorates(true).then(g => setGovernorates(g.map((x: { name: string }) => x.name))).catch(() => setGovernorates([]));
  }, []);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    setLoadError(false);
    fetchMyRentalOffice(user.id)
      .then(async o => {
        const lic = o ? await fetchOfficeLicense(o.id) : null;
        if (!alive) return;
        setOffice(o);
        setLogoUrl(o?.logo_url ?? null);
        setHasLicense(!!lic);
      })
      .catch(() => { if (alive) setLoadError(true); });
    return () => { alive = false; };
  }, [user, attempt]);

  async function onLogo(file: File | undefined) {
    if (!file) return;
    setLogoBusy(true);
    try {
      const res = await uploadImage(file);
      if (res) setLogoUrl(res.url); else setError('تعذّر رفع الشعار.');
    } finally {
      setLogoBusy(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const numOrNull = (k: string) => { const v = text(k); if (!v) return null; const n = Number(v); return Number.isFinite(n) ? n : NaN; };

    const slug = text('slug').toLowerCase();
    const phone = text('phone').replace(/[\s-]/g, '');
    const whatsapp = text('whatsapp').replace(/[\s-]/g, '');
    const lat = numOrNull('lat');
    const lng = numOrNull('lng');
    if (text('name').length < 2) return setError('اكتب اسم المكتب.');
    if (!SLUG_RE.test(slug) || slug.length < 3 || slug.length > 60) return setError('رابط الصفحة: أحرف إنجليزية صغيرة وأرقام وشرطات فقط (3 إلى 60 حرفاً).');
    if (!text('governorate')) return setError('اختر المحافظة.');
    if (!PHONE_RE.test(phone)) return setError('رقم الهاتف غير صحيح. مثال: 0991000000');
    if (whatsapp && !PHONE_RE.test(whatsapp)) return setError('رقم واتساب غير صحيح. مثال: 0991000000');
    if (Number.isNaN(lat) || Number.isNaN(lng) || (lat === null) !== (lng === null)) return setError('اكتب خط العرض وخط الطول معاً كأرقام، أو اتركهما فارغين.');
    if (!hasLicense && !licenseFile) return setError('ارفع صورة رخصة المكتب.');
    if (licenseFile && !validateImage(licenseFile).valid) return setError(errorText(new Error('INVALID_FILE')));

    const input: OfficeInput = {
      name: text('name'),
      slug,
      governorate: text('governorate'),
      address: text('address') || null,
      lat, lng,
      phone: toInternationalPhone(phone),
      whatsapp: whatsapp ? toInternationalPhone(whatsapp) : null,
      license_number: text('license_number') || null,
      description: text('description') || null,
      logo_url: logoUrl,
    };

    setBusy(true);
    try {
      // Upload first: a failed upload leaves no half-registered office behind.
      const key = licenseFile ? await uploadLicense(licenseFile) : null;
      const row = office ? await updateRentalOffice(office.id, input) : await createRentalOffice(input);
      if (key) await saveOfficeLicense(row.id, key);
      setOffice(row);
      setHasLicense(hasLicense || !!key);
      setLicenseFile(null);
      setSaved(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('rental office save failed:', err);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg"><LoadError onRetry={() => setAttempt(a => a + 1)} /></div>;
  if (office === undefined) {
    return <div className="max-w-2xl mx-auto px-margin-mobile py-lg" aria-busy="true"><div className="h-96 bg-surface-container rounded-xl animate-pulse" /></div>;
  }

  return (
    <div className="max-w-2xl mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO title="تسجيل مكتب تأجير سيارات - كارنا" description="سجّل مكتب تأجير السيارات الخاص بك على كارنا واعرض أسطولك لعملاء من كل سوريا." url="/rent/register" />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: 'تسجيل مكتب' }]} />

      <h1 className="font-headline-lg text-headline-lg mb-xs">{office ? 'بيانات مكتب التأجير' : 'سجّل مكتب التأجير'}</h1>
      <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant mb-md">
        يراجع فريق كارنا الرخصة والبيانات قبل ظهور المكتب للزوار. الرخصة لا تظهر لأحد غيرك وغير فريق المراجعة.
      </p>

      {office && (
        <div className="bg-surface-white border border-border-light rounded-xl p-md mb-md space-y-sm">
          <p className="flex items-center gap-sm flex-wrap">
            <span className="font-label-lg text-label-lg">حالة الطلب:</span>
            <span className={`px-sm py-0.5 rounded-full font-body-sm text-body-sm font-bold ${STATUS_INFO[office.status].cls}`}>{STATUS_INFO[office.status].label}</span>
            {office.verified && <span className="inline-flex items-center gap-0.5 font-body-sm text-body-sm"><Icon name="verified" className="text-accent-yellow text-[18px]" /> موثّق</span>}
          </p>
          {office.reject_reason && (
            <div role="alert" className="p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">
              <p className="font-bold">لم تتم الموافقة بعد:</p>
              <p>{office.reject_reason}</p>
              <p className="mt-xs">عدّل البيانات المطلوبة واحفظ لإعادة الإرسال للمراجعة.</p>
            </div>
          )}
          {office.status === 'pending' && !office.reject_reason && (
            <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">طلبك قيد المراجعة. يمكنك إضافة سياراتك الآن وستظهر للزوار بعد الموافقة.</p>
          )}
          {office.status === 'suspended' && (
            <p className="font-body-sm text-body-sm">المكتب موقوف حالياً. تواصل مع فريق كارنا لمعرفة السبب.</p>
          )}
          <Link to="/rent/dashboard" className="inline-flex items-center gap-xs min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold">
            <Icon name="dashboard" /> لوحة المكتب
          </Link>
        </div>
      )}

      {saved && <p role="status" className="mb-md p-sm rounded-lg bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200 font-body-sm text-body-sm">تم حفظ بيانات المكتب.</p>}

      <form onSubmit={onSubmit} noValidate className="bg-surface-white border border-border-light rounded-xl p-lg space-y-md">
        <label className="block">
          <span className="block font-label-lg text-label-lg mb-1">اسم المكتب *</span>
          <input name="name" required maxLength={80} defaultValue={office?.name} className={inputCls} />
        </label>
        <label className="block">
          <span className="block font-label-lg text-label-lg mb-1">رابط الصفحة *</span>
          <div className="flex items-center gap-xs" dir="ltr">
            <span className="font-body-sm text-body-sm text-text-muted">carna.online/rent/office/</span>
            <input name="slug" required maxLength={60} defaultValue={office?.slug} placeholder="damascus-cars" className={inputCls} dir="ltr" autoCapitalize="none" />
          </div>
          <span className="block font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mt-1">أحرف إنجليزية صغيرة وأرقام وشرطات.</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <label className="block">
            <span className="block font-label-lg text-label-lg mb-1">المحافظة *</span>
            <select name="governorate" required defaultValue={office?.governorate ?? ''} className={inputCls}>
              <option value="" disabled>اختر</option>
              {office?.governorate && !governorates.includes(office.governorate) && <option value={office.governorate}>{office.governorate}</option>}
              {governorates.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block font-label-lg text-label-lg mb-1">رقم الرخصة</span>
            <input name="license_number" maxLength={60} defaultValue={office?.license_number ?? ''} className={inputCls} />
          </label>
        </div>
        <label className="block">
          <span className="block font-label-lg text-label-lg mb-1">العنوان</span>
          <input name="address" maxLength={200} defaultValue={office?.address ?? ''} className={inputCls} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <label className="block">
            <span className="block font-label-lg text-label-lg mb-1">رقم الهاتف *</span>
            <input name="phone" type="tel" inputMode="tel" dir="ltr" required defaultValue={toLocalPhone(office?.phone)} placeholder="0991000000" className={inputCls} />
          </label>
          <label className="block">
            <span className="block font-label-lg text-label-lg mb-1">واتساب</span>
            <input name="whatsapp" type="tel" inputMode="tel" dir="ltr" defaultValue={toLocalPhone(office?.whatsapp)} placeholder="0991000000" className={inputCls} />
          </label>
        </div>
        <fieldset>
          <legend className="font-label-lg text-label-lg mb-1">موقع المكتب على الخريطة (اختياري)</legend>
          <div className="grid grid-cols-2 gap-md">
            <input name="lat" inputMode="decimal" dir="ltr" aria-label="خط العرض" placeholder="33.5138" defaultValue={office?.lat ?? ''} className={inputCls} />
            <input name="lng" inputMode="decimal" dir="ltr" aria-label="خط الطول" placeholder="36.2765" defaultValue={office?.lng ?? ''} className={inputCls} />
          </div>
          <span className="block font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mt-1">من خرائط Google: اضغط مطولاً على موقع المكتب وانسخ الرقمين.</span>
        </fieldset>
        <label className="block">
          <span className="block font-label-lg text-label-lg mb-1">نبذة عن المكتب</span>
          <textarea name="description" rows={4} maxLength={2000} defaultValue={office?.description ?? ''} className={inputCls} />
        </label>

        <div>
          <span className="block font-label-lg text-label-lg mb-1">شعار المكتب</span>
          <div className="flex items-center gap-md">
            <div className="w-16 h-16 rounded-full bg-surface-container overflow-hidden flex items-center justify-center">
              {logoUrl ? <img src={logoUrl} alt="شعار المكتب" className="w-full h-full object-cover" /> : <Icon name="storefront" />}
            </div>
            <label className="min-h-11 px-md inline-flex items-center gap-xs rounded-lg border border-border-light cursor-pointer">
              <Icon name="add_a_photo" /> {logoBusy ? 'جارٍ الرفع…' : 'اختيار صورة'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={logoBusy} onChange={e => onLogo(e.target.files?.[0])} />
            </label>
          </div>
        </div>

        <div>
          <span className="block font-label-lg text-label-lg mb-1">صورة رخصة المكتب {hasLicense ? '' : '*'}</span>
          {hasLicense && <p className="font-body-sm text-body-sm mb-xs flex items-center gap-xs"><Icon name="check_circle" className="text-green-600 text-[18px]" /> تم رفع الرخصة. اختر صورة جديدة فقط إن أردت استبدالها.</p>}
          <label className="min-h-11 px-md inline-flex items-center gap-xs rounded-lg border border-dashed border-border-light cursor-pointer">
            <Icon name="upload_file" /> {licenseFile ? licenseFile.name : 'اختيار صورة الرخصة'}
            <input type="file" name="license" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => setLicenseFile(e.target.files?.[0] ?? null)} />
          </label>
          <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mt-1 flex items-center gap-xs"><Icon name="lock" className="text-[16px]" /> تُحفظ بشكل خاص ولا تظهر في صفحة المكتب.</p>
        </div>

        {error && <p role="alert" className="p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">{error}</p>}

        <div className="flex flex-wrap gap-sm">
          <button type="submit" disabled={busy || logoBusy} className="min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-60">
            {busy ? 'جارٍ الحفظ…' : office ? 'حفظ التعديلات' : 'إرسال للمراجعة'}
          </button>
          {office && <button type="button" onClick={() => navigate('/rent/dashboard')} className="min-h-11 px-lg rounded-lg border border-border-light font-bold">إلغاء</button>}
        </div>
      </form>
    </div>
  );
}
