import SEO from '../components/SEO'
import { Link } from 'react-router-dom';
import { DEFAULT_TERMS, usePageContent } from '../lib/staticPages';

export default function Terms() {
  const { sections: terms, updatedAt } = usePageContent('page_terms', DEFAULT_TERMS);
  return (
    <main className="bg-background text-on-surface min-h-screen rtl flex flex-col">
      <SEO title="شروط الاستخدام" url="/terms"/>
      
      {/* Header Pattern Background */}
      <div className="bg-surface-bright border-b border-border-light relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
        <div className="max-w-3xl mx-auto px-margin-mobile md:px-margin-desktop py-16 relative z-10 text-center">
          <h1 className="font-display-lg text-display-lg font-black text-text-primary mb-sm">شروط الاستخدام</h1>
          {updatedAt && <p className="font-body-lg text-body-lg text-text-muted">آخر تحديث: {new Date(updatedAt).toLocaleDateString('ar-SY', { timeZone: 'Asia/Damascus' })}</p>}
        </div>
      </div>

      <div className="flex-1 max-w-3xl mx-auto px-margin-mobile md:px-margin-desktop py-xl">
        <div className="flat-card p-lg space-y-xl">
          {terms.map((term) => (
            <div key={term.title}>
              <h2 className="font-headline-sm text-headline-sm font-bold text-text-primary mb-sm border-r-4 border-primary pr-sm">{term.title}</h2>
              <p className="font-body-md text-body-md text-text-muted leading-relaxed whitespace-pre-line">{term.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-xl text-center pb-xl">
          <p className="font-body-md text-body-md text-text-muted mb-md">هل لديك استفسار حول الشروط؟</p>
          <Link to="/contact" className="inline-block bg-primary-container text-on-primary-container px-lg py-sm rounded-lg font-label-lg transition-all hover:brightness-110 active:scale-95">تواصل معنا</Link>
        </div>
      </div>
    </main>
  );
}
