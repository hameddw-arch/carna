import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import Icon from '../components/Icon';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings, whatsappLink } from '../hooks/useSiteSettings';
import { toLocalPhone } from '../lib/phone';
import { fetchActivePromotionPrices, LISTING_PROMOTION_TYPES, type PromotionPrice } from '../lib/queries/promotions';
import { submitAdInquiry, AdInquiryError } from '../lib/queries/adInquiries';

// P2-07: «أعلن معنا». Types and prices come from promotion_prices (set by the
// admin); a type that is switched off or has no price yet is not shown.

const fmtSyp = (n: number) => `${n.toLocaleString('en-US')} ل.س`;
const durationText = (p: PromotionPrice) =>
  p.duration_days > 0 ? `لمدة ${p.duration_days.toLocaleString('en-US')} يوماً` : 'مرة واحدة';
const isListingType = (t: string) => (LISTING_PROMOTION_TYPES as string[]).includes(t);

const ERRORS: Record<string, string> = {
  INVALID_NAME: 'اكتب اسمك (حرفان على الأقل).',
  INVALID_PHONE: 'رقم الهاتف غير صحيح. اكتبه بالأرقام فقط، مثل 0912345678.',
  INVALID_MESSAGE: 'اكتب رسالتك (10 أحرف على الأقل).',
  INVALID_TYPE: 'نوع الإعلان غير متاح، اختر نوعاً آخر.',
  TOO_MANY: 'وصلتنا رسائل كثيرة من هذا الرقم اليوم. سنتواصل معك قريباً، أو راسلنا على واتساب.',
};

const inputCls = 'w-full min-h-[44px] px-md py-2 rounded-lg border border-border-light dark:border-gray-700 bg-surface dark:bg-gray-900 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary';

function PriceCard({ p, action }: { p: PromotionPrice; action: React.ReactNode }) {
  return (
    <li data-testid="advertise-price" className="bg-surface-container-lowest dark:bg-gray-900 border border-border-light dark:border-gray-700 rounded-xl p-md flex flex-col gap-xs min-w-0">
      <h3 className="font-bold text-on-surface text-title-md">{p.name_ar}</h3>
      {p.description_ar && <p className="text-body-md text-on-surface-variant">{p.description_ar}</p>}
      <p className="mt-auto pt-xs">
        <span className="font-black text-on-surface text-headline-sm">{fmtSyp(p.price_syp)}</span>
        <span className="text-body-sm text-on-surface-variant ms-xs">{durationText(p)}</span>
      </p>
      {action}
    </li>
  );
}

export default function AdvertisePage() {
  const { user } = useAuth();
  const settings = useSiteSettings();
  const waHref = whatsappLink(settings?.admin_whatsapp);

  const [prices, setPrices] = useState<PromotionPrice[] | null>(null);
  const [pricesFailed, setPricesFailed] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [business, setBusiness] = useState('');
  const [adType, setAdType] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    fetchActivePromotionPrices().then(setPrices).catch(() => setPricesFailed(true));
  }, []);

  // Fill in what we know about a signed-in visitor, once.
  useEffect(() => {
    if (!user) return;
    setName(n => n || user.name || '');
    setPhone(p => p || toLocalPhone(user.phone));
  }, [user]);

  const listingTypes = (prices ?? []).filter(p => isListingType(p.type));
  const businessTypes = (prices ?? []).filter(p => !isListingType(p.type));

  function chooseType(type: string) {
    setAdType(type);
    document.getElementById('advertise-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim(), ph = phone.replace(/[\s\-()]/g, ''), m = message.trim();
    if (n.length < 2) return setError(ERRORS.INVALID_NAME);
    if (!/^\+?[0-9]{7,15}$/.test(ph)) return setError(ERRORS.INVALID_PHONE);
    if (m.length < 10) return setError(ERRORS.INVALID_MESSAGE);
    setSending(true);
    try {
      await submitAdInquiry({ name: n, phone: ph, business: business.trim() || undefined, adType: adType || undefined, message: m });
      setSent(true);
    } catch (err) {
      const code = err instanceof AdInquiryError ? err.message : '';
      setError(ERRORS[code] ?? 'تعذّر إرسال الرسالة. حاول مرة أخرى بعد قليل.');
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="bg-background text-on-surface min-h-screen">
      <SEO title="أعلن معنا" url="/advertise" description="أنواع الإعلانات في كرنا وأسعارها، وطلب حملة إعلانية لنشاطك التجاري." />

      <header className="bg-surface-bright dark:bg-gray-900 border-b border-border-light dark:border-gray-800">
        <div className="max-w-5xl mx-auto px-margin-mobile md:px-margin-desktop py-xl text-center">
          <Icon name="campaign" className="text-[40px] text-primary" />
          <h1 className="font-display-lg text-display-lg font-black text-on-surface mt-xs">أعلن معنا</h1>
          <p className="text-body-lg text-on-surface-variant max-w-2xl mx-auto mt-xs">
            وصّل سيارتك أو نشاطك إلى من يبحث عن سيارة في سوريا. الأسعار بالليرة السورية، ويحددها فريق كرنا.
          </p>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-margin-mobile md:px-margin-desktop py-xl flex flex-col gap-xl">
        {pricesFailed ? (
          <p className="text-on-surface-variant text-center">تعذّر تحميل الأسعار. يمكنك مراسلتنا بالنموذج أدناه.</p>
        ) : !prices ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md" aria-busy="true">
            {[0, 1, 2, 3].map(i => <div key={i} className="h-40 rounded-xl bg-surface-container-low dark:bg-gray-800 animate-pulse" />)}
          </div>
        ) : (
          <>
            {listingTypes.length > 0 && (
              <section aria-labelledby="adv-listing">
                <h2 id="adv-listing" className="font-bold text-on-surface text-headline-sm">روّج إعلان سيارتك</h2>
                <p className="text-body-md text-on-surface-variant mt-1 mb-md">تشتريها بنفسك من لوحة التحكم بزر «ترويج» بجانب إعلانك، ويُخصم المبلغ من محفظتك.</p>
                <ul className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                  {listingTypes.map(p => (
                    <PriceCard key={p.type} p={p} action={
                      <Link to={user ? '/dashboard' : '/login'} className="mt-xs inline-flex items-center justify-center min-h-[44px] rounded-lg border border-border-light dark:border-gray-700 font-bold text-on-surface hover:border-primary">
                        {user ? 'إلى إعلاناتي' : 'سجّل الدخول للترويج'}
                      </Link>
                    } />
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="adv-business">
              <h2 id="adv-business" className="font-bold text-on-surface text-headline-sm">إعلانات للمعارض والورشات والشركات</h2>
              <p className="text-body-md text-on-surface-variant mt-1 mb-md">بانرات وظهور مميز يجهّزها فريقنا معك. أرسل طلبك ونتواصل معك لتحديد الصورة والموعد.</p>
              <p className="text-body-md text-on-surface-variant -mt-sm mb-md" data-testid="adv-rental-note">
                مكاتب التأجير: «مكتب مميز» و«سيارة ممولة» تشتريها بنفسك من <Link to="/rent/dashboard?tab=ads" className="font-bold underline">لوحة المكتب، تبويب الإعلانات</Link>.
              </p>
              {businessTypes.length > 0 ? (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  {businessTypes.map(p => (
                    <PriceCard key={p.type} p={p} action={
                      <button type="button" onClick={() => chooseType(p.type)} className="mt-xs min-h-[44px] rounded-lg bg-primary-container text-on-primary-container font-bold">
                        اطلب هذا الإعلان
                      </button>
                    } />
                  ))}
                </ul>
              ) : (
                <p className="border border-dashed border-border-light dark:border-gray-700 rounded-xl p-md text-on-surface-variant">
                  لم تُحدَّد أسعار هذه الإعلانات بعد. أرسل طلبك وسنخبرك بالتفاصيل.
                </p>
              )}
            </section>
          </>
        )}

        <section id="advertise-form" aria-labelledby="adv-form" className="grid grid-cols-1 md:grid-cols-[1fr_18rem] gap-lg scroll-mt-24">
          <div className="bg-surface-container-lowest dark:bg-gray-900 border border-border-light dark:border-gray-700 rounded-xl p-md md:p-lg min-w-0">
            <h2 id="adv-form" className="font-bold text-on-surface text-headline-sm mb-md">اطلب حملة إعلانية</h2>
            {sent ? (
              <div role="status" data-testid="advertise-sent" className="text-center py-lg">
                <Icon name="check_circle" className="text-[40px] text-green-600 dark:text-green-400" />
                <p className="font-bold text-on-surface mt-xs">وصلتنا رسالتك</p>
                <p className="text-on-surface-variant mt-1">سيتواصل معك فريق كرنا على الرقم الذي كتبته.</p>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate className="flex flex-col gap-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  <label className="flex flex-col gap-1">
                    <span className="text-body-sm font-bold text-on-surface">الاسم</span>
                    <input value={name} onChange={e => setName(e.target.value)} maxLength={80} autoComplete="name" required className={inputCls} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-body-sm font-bold text-on-surface">رقم الهاتف أو واتساب</span>
                    <input value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} inputMode="tel" autoComplete="tel" dir="ltr" required className={`${inputCls} text-end`} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-body-sm font-bold text-on-surface">اسم النشاط <span className="font-normal text-on-surface-variant">(اختياري)</span></span>
                    <input value={business} onChange={e => setBusiness(e.target.value)} maxLength={120} autoComplete="organization" className={inputCls} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-body-sm font-bold text-on-surface">نوع الإعلان</span>
                    <select value={adType} onChange={e => setAdType(e.target.value)} className={inputCls}>
                      <option value="">لم أقرر بعد</option>
                      {(prices ?? []).map(p => <option key={p.type} value={p.type}>{p.name_ar}</option>)}
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-body-sm font-bold text-on-surface">رسالتك</span>
                  <textarea value={message} onChange={e => setMessage(e.target.value)} rows={4} maxLength={1000} required
                    placeholder="ماذا تريد أن تعلن، وفي أي محافظة، ومتى؟" className={`${inputCls} resize-y`} />
                </label>
                {error && <p role="alert" className="text-error text-body-sm">{error}</p>}
                <button type="submit" disabled={sending} className="min-h-[48px] rounded-lg bg-primary-container text-on-primary-container font-bold disabled:opacity-60 flex items-center justify-center gap-xs">
                  <Icon name="send" className="text-[18px]" /> {sending ? 'جارٍ الإرسال…' : 'أرسل الطلب'}
                </button>
                <p className="text-body-sm text-on-surface-variant">لا نستعمل رقمك إلا للتواصل بخصوص هذا الطلب.</p>
              </form>
            )}
          </div>

          <aside className="flex flex-col gap-md">
            {waHref && (
              <a href={waHref} target="_blank" rel="noopener noreferrer" data-testid="advertise-whatsapp"
                className="flex items-center gap-md bg-surface-container-lowest dark:bg-gray-900 border border-border-light dark:border-gray-700 rounded-xl p-md hover:border-green-600 min-h-[44px]">
                <span className="w-11 h-11 rounded-lg bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300 flex items-center justify-center shrink-0">
                  <Icon name="chat" />
                </span>
                <span>
                  <span className="block font-bold text-on-surface">تحدّث معنا على واتساب</span>
                  <span className="block text-body-sm text-on-surface-variant">أسرع طريقة لحجز بانر</span>
                </span>
              </a>
            )}
            <div className="bg-surface-container-lowest dark:bg-gray-900 border border-border-light dark:border-gray-700 rounded-xl p-md text-body-md text-on-surface-variant flex flex-col gap-xs">
              <p className="font-bold text-on-surface">كيف تسير الحملة؟</p>
              <p>١. ترسل الطلب ونتفق على الصورة والنص والموعد.</p>
              <p>٢. يراجع فريقنا الإعلان قبل نشره.</p>
              <p>٣. تتابع الظهور والنقرات من «حملاتي الإعلانية».</p>
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
