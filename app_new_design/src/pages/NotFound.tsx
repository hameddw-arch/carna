import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { BTN_OUTLINE, BTN_PRIMARY, H1, LEAD, PAGE } from '../components/ui/styles'

export default function NotFound() {
  return (
    <main className={`${PAGE} w-full`}>
      <Helmet>
        <title>الصفحة غير موجودة | كارنا — CARNA</title>
        <meta name="robots" content="noindex"/>
      </Helmet>
      <div className="py-xl max-w-xl">
        <h1 className={`${H1} mb-xs`}>الصفحة غير موجودة</h1>
        <p className={`${LEAD} mb-lg`}>ربما تغيّر الرابط أو حُذف الإعلان.</p>
        <div className="flex flex-wrap gap-sm">
          <Link to="/browse" className={BTN_PRIMARY}>تصفح السيارات</Link>
          <Link to="/" className={BTN_OUTLINE}>الصفحة الرئيسية</Link>
        </div>
      </div>
    </main>
  )
}
