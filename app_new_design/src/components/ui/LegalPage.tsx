import type { PageSection } from '../../lib/queries/adminTools'
import { Link } from 'react-router-dom'
import { H1, H2, LEAD, PAGE, TEXT_LINK } from './styles'

/** Shared layout of the terms and privacy pages: plain text at a readable width. */
export default function LegalPage({ title, lead, sections, updatedAt }: {
  title: string; lead?: string; sections: PageSection[]; updatedAt: string | null
}) {
  return (
    <div className={`${PAGE} w-full`}>
      <article className="max-w-2xl">
        <h1 className={`${H1} mb-xs`}>{title}</h1>
        {lead && <p className={LEAD}>{lead}</p>}
        {updatedAt && (
          <p className="text-[14px] leading-6 text-on-surface-variant">
            آخر تحديث: {new Date(updatedAt).toLocaleDateString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus' })}
          </p>
        )}
        <div className="mt-lg space-y-lg">
          {sections.map(s => (
            <section key={s.title}>
              <h2 className={`${H2} mb-xs`}>{s.title}</h2>
              <p className="text-body-md leading-8 text-on-surface-variant whitespace-pre-line">{s.body}</p>
            </section>
          ))}
        </div>
        <p className="mt-lg border-t border-border-light pt-sm">
          <Link to="/contact" className={TEXT_LINK}>لديك سؤال؟ اتصل بنا</Link>
        </p>
      </article>
    </div>
  )
}
