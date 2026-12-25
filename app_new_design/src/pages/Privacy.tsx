import SEO from '../components/SEO'
import LegalPage from '../components/ui/LegalPage'
import { DEFAULT_PRIVACY, usePageContent } from '../lib/staticPages'

export default function Privacy() {
  const { sections, updatedAt } = usePageContent('page_privacy', DEFAULT_PRIVACY)
  return (
    <main>
      <SEO title="سياسة الخصوصية" url="/privacy"/>
      <LegalPage title="سياسة الخصوصية" lead="ما البيانات التي نجمعها، ولماذا نحتاجها، وكيف تطلب حذفها." sections={sections} updatedAt={updatedAt} />
    </main>
  )
}
