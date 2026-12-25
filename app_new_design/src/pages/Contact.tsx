import { Link } from 'react-router-dom'
import { Mail, MessageCircle } from 'lucide-react'
import SEO from '../components/SEO'
import { useSiteSettings, whatsappLink } from '../hooks/useSiteSettings';
import { BTN_OUTLINE, CARD, H1, H2, LEAD, PAGE } from '../components/ui/styles';

export default function Contact() {
  const waHref = whatsappLink(useSiteSettings()?.admin_whatsapp);
  const channel = `${CARD} flex items-center gap-md p-md hover:border-outline`;
  return (
    <main className={`${PAGE} w-full`}>
      <SEO title="اتصل بنا" url="/contact"/>
      <h1 className={`${H1} mb-xs`}>اتصل بنا</h1>
      <p className={`${LEAD} mb-lg`}>اكتب لنا إن واجهت مشكلة في الموقع أو كان لديك سؤال أو اقتراح.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-lg md:gap-xl">
        <section>
          <h2 className={`${H2} mb-md`}>قنوات التواصل</h2>
          <div className="space-y-sm">
            <a href="mailto:info@carna.online" className={channel}>
              <Mail size={24} className="shrink-0 text-text-primary" />
              <span>
                <span className="block text-[14px] leading-6 text-on-surface-variant">البريد الإلكتروني</span>
                <span className="block text-body-lg font-bold text-text-primary" dir="ltr">info@carna.online</span>
              </span>
            </a>
            {waHref && (
              <a href={waHref} target="_blank" rel="noopener noreferrer" className={channel}>
                <MessageCircle size={24} className="shrink-0 text-text-primary" />
                <span>
                  <span className="block text-[14px] leading-6 text-on-surface-variant">للورش والاستفسارات التجارية</span>
                  <span className="block text-body-lg font-bold text-text-primary">واتساب</span>
                </span>
              </a>
            )}
          </div>
        </section>

        <section>
          <h2 className={`${H2} mb-md`}>أوقات الدعم</h2>
          <dl className={`${CARD} px-md divide-y divide-border-light text-body-md`}>
            <div className="flex justify-between gap-md py-sm">
              <dt className="text-on-surface-variant">السبت إلى الخميس</dt>
              <dd className="font-bold text-text-primary">9:00 ص حتى 9:00 م</dd>
            </div>
            <div className="flex justify-between gap-md py-sm">
              <dt className="text-on-surface-variant">الجمعة</dt>
              <dd className="font-bold text-text-primary">مغلق</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="mt-xl border-t border-border-light pt-lg pb-md">
        <h2 className={`${H2} mb-xs`}>لديك ورشة؟</h2>
        <p className={`${LEAD} mb-md`}>سجّلها من الموقع مباشرة، ويراجع فريقنا الطلب قبل ظهورها في الدليل.</p>
        <Link to="/workshop-registration" className={BTN_OUTLINE}>سجّل ورشتك</Link>
      </section>
    </main>
  );
}
