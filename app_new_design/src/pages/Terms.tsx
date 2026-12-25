import SEO from '../components/SEO'
import LegalPage from '../components/ui/LegalPage'
import { DEFAULT_TERMS, usePageContent } from '../lib/staticPages'

export default function Terms() {
  const { sections, updatedAt } = usePageContent('page_terms', DEFAULT_TERMS)
  return (
    <main>
      <SEO title="شروط الاستخدام" url="/terms"/>
      <LegalPage title="شروط الاستخدام" sections={sections} updatedAt={updatedAt} />
    </main>
  )
}
