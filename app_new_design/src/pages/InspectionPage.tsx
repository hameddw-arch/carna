import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import { BTN_OUTLINE, BTN_PRIMARY, H1 } from '../components/ui/styles';

// P1-06: honest explainer for the pre-purchase inspection banner on the home
// page. Carna lists workshops; it does not inspect cars or guarantee them.
const STEPS = [
  { title: 'اختر السيارة', body: 'تصفّح الإعلانات وتواصل مع البائع للاتفاق على موعد للمعاينة.' },
  { title: 'اختر ورشة', body: 'ابحث في دليل الورشات عن ورشة قريبة تقدّم الفحص قبل الشراء، وتواصل معها مباشرة.' },
  { title: 'افحص قبل أن تدفع', body: 'خذ السيارة إلى الورشة مع البائع، واطلب تقريراً عن المحرك والهيكل والدهان والحوادث.' },
];

export default function InspectionPage() {
  return (
    <div className="text-on-surface">
      <SEO title="فحص السيارة قبل الشراء" description="اطلب فحص أي سيارة في ورشة تختارها قبل الشراء عبر دليل ورشات كارنا." url="/inspection" />
      <div className="max-w-3xl mx-auto px-margin-mobile md:px-margin-desktop py-lg">
        <h1 className={`${H1} mb-xs`}>فحص السيارة قبل الشراء</h1>
        <p className="text-body-md text-on-surface-variant mb-lg">اطلب فحص أي سيارة في ورشة تختارها قبل الشراء</p>

        <ol className="border-t border-border-light mb-lg">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-md py-md border-b border-border-light">
              <span aria-hidden="true" className="text-[28px] leading-8 font-bold text-text-primary w-8 shrink-0">{i + 1}</span>
              <div>
                <h2 className="text-[20px] leading-8 font-bold text-text-primary">{s.title}</h2>
                <p className="text-body-md text-on-surface-variant">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="text-body-md text-on-surface mb-lg">
          كارنا منصة إعلانات، ولا تفحص السيارات بنفسها ولا تضمن حالتها. الفحص اتفاق مباشر بينك وبين الورشة.
        </p>

        <div className="flex flex-col sm:flex-row gap-sm">
          <Link to="/workshops" className={BTN_PRIMARY}>ابحث عن ورشة</Link>
          <Link to="/browse" className={BTN_OUTLINE}>تصفّح السيارات</Link>
        </div>
      </div>
    </div>
  );
}
