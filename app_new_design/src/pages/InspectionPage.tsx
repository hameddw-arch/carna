import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import Icon from '../components/Icon';

// P1-06: honest explainer for the pre-purchase inspection banner on the home
// page. Carna lists workshops; it does not inspect cars or guarantee them.
const STEPS = [
  { icon: 'search', title: 'اختر السيارة', body: 'تصفّح الإعلانات وتواصل مع البائع للاتفاق على موعد للمعاينة.' },
  { icon: 'home_repair_service', title: 'اختر ورشة', body: 'ابحث في دليل الورشات عن ورشة قريبة تقدّم الفحص قبل الشراء، وتواصل معها مباشرة.' },
  { icon: 'fact_check', title: 'افحص قبل أن تدفع', body: 'خذ السيارة إلى الورشة مع البائع، واطلب تقريراً عن المحرك والهيكل والدهان والحوادث.' },
];

export default function InspectionPage() {
  return (
    <main className="bg-background text-on-surface min-h-screen">
      <SEO title="فحص السيارة قبل الشراء" description="اطلب فحص أي سيارة في ورشة معتمدة قبل الشراء عبر دليل ورشات كارنا." url="/inspection" />
      <div className="max-w-3xl mx-auto px-margin-mobile md:px-margin-desktop py-xl">
        <h1 className="font-headline-lg text-headline-lg font-bold text-text-primary mb-sm">فحص السيارة قبل الشراء</h1>
        <p className="font-body-lg text-body-lg text-text-muted mb-xl">اطلب فحص أي سيارة في ورشة معتمدة قبل الشراء</p>

        <ol className="flex flex-col gap-md mb-xl">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-md bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
              <div className="w-12 h-12 rounded-lg bg-accent-yellow/15 text-accent-yellow flex items-center justify-center shrink-0">
                <Icon name={s.icon} />
              </div>
              <div>
                <h2 className="font-headline-sm text-headline-sm font-bold text-text-primary mb-xs">{i + 1}. {s.title}</h2>
                <p className="font-body-md text-body-md text-text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="bg-surface-container-low border border-border-light rounded-xl p-md mb-xl">
          <p className="font-body-sm text-body-sm text-text-muted">
            كارنا منصة إعلانات، ولا تفحص السيارات بنفسها ولا تضمن حالتها. الفحص اتفاق مباشر بينك وبين الورشة.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-sm">
          <Link to="/workshops" className="bg-accent-yellow text-black font-label-lg text-label-lg font-bold px-lg py-sm rounded-lg text-center hover:brightness-105">ابحث عن ورشة</Link>
          <Link to="/browse" className="border border-border-light font-label-lg text-label-lg px-lg py-sm rounded-lg text-center hover:bg-surface-container">تصفّح السيارات</Link>
        </div>
      </div>
    </main>
  );
}
