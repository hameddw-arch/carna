import { Link } from 'react-router-dom'
import { usePageView } from '../hooks/useAnalytics'
import SEO from '../components/SEO'
import Icon from '../components/Icon'
import { BTN_OUTLINE, BTN_PRIMARY, CARD, H1, H2, LEAD, PAGE } from '../components/ui/styles'

const SERVICES = [
  { to: '/browse', icon: 'directions_car', title: 'سوق السيارات', text: 'تصفح السيارات المعروضة وصفِّها حسب الماركة والسعر والمحافظة، ثم راسل البائع مباشرة.' },
  { to: '/workshops', icon: 'handyman', title: 'دليل الورش', text: 'ابحث عن ورشة في مدينتك حسب الاختصاص، واقرأ تقييمات من تعاملوا معها.' },
  { to: '/inspection', icon: 'fact_check', title: 'فحص قبل الشراء', text: 'اطلب فحص السيارة لدى ورشة تختارها قبل أن تدفع.' },
  { to: '/rent', icon: 'key', title: 'تأجير السيارات', text: 'قارن سيارات مكاتب التأجير واطلب الحجز من المكتب.' },
]

export default function AboutCARNAPageNew() {
  usePageView('/about')
  return (
    <main className={`${PAGE} w-full`}>
      <SEO
        title="عن كارنا"
        url="/about"
        description="كارنا موقع سوري لبيع السيارات وشرائها وتأجيرها، مع دليل للورش وطلب فحص قبل الشراء."
      />

      <header className="mb-xl max-w-2xl">
        <h1 className={`${H1} mb-xs`}>كارنا... والكار كارنا</h1>
        <p className={LEAD}>
          كارنا موقع سوري يجمع في مكان واحد من يبيع سيارة ومن يبحث عنها، والورش ومكاتب التأجير التي يحتاجها صاحب السيارة بعد ذلك.
        </p>
      </header>

      <section className="mb-xl">
        <h2 className={`${H2} mb-md`}>ماذا تجد في كارنا</h2>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-md">
          {SERVICES.map(s => (
            <li key={s.to}>
              <Link to={s.to} className={`${CARD} h-full p-md flex gap-md hover:border-outline`}>
                <Icon name={s.icon} className="text-[28px] text-text-primary shrink-0" />
                <span>
                  <span className="block text-headline-sm font-bold text-text-primary">{s.title}</span>
                  <span className="block text-body-md text-on-surface-variant">{s.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-xl max-w-2xl">
        <h2 className={`${H2} mb-xs`}>دورنا في الصفقة</h2>
        <p className="text-body-md text-on-surface-variant">
          نعرض الإعلانات ونتيح التواصل بين الطرفين، ولا نشارك في البيع أو الشراء. لذلك افحص السيارة وتأكد من أوراقها بنفسك قبل الدفع.
        </p>
      </section>

      <section className="border-t border-border-light pt-lg pb-md">
        <h2 className={`${H2} mb-md`}>ابدأ من هنا</h2>
        <div className="flex flex-col sm:flex-row gap-sm">
          <Link to="/post-ad" className={BTN_PRIMARY}>أضف إعلانك</Link>
          <Link to="/workshop-registration" className={BTN_OUTLINE}>سجّل ورشتك</Link>
        </div>
      </section>
    </main>
  )
}
