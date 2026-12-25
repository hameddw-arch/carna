import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { fetchPageContent, PAGE_LIMITS, savePageContent, type PageKey, type PageSection } from '../../lib/queries/adminTools';
import { DEFAULT_PRIVACY, DEFAULT_TERMS } from '../../lib/staticPages';

const PAGES: { key: PageKey; label: string; path: string; fallback: PageSection[] }[] = [
  { key: 'page_terms', label: 'شروط الاستخدام', path: '/terms', fallback: DEFAULT_TERMS },
  { key: 'page_privacy', label: 'سياسة الخصوصية', path: '/privacy', fallback: DEFAULT_PRIVACY },
];

/** Edits the sections of the terms and privacy pages (stored in system_settings, admin-write only). */
export function StaticPagesTabContent({ onAddLog }: { onAddLog: (action: string, type: string, color: string, icon: string) => void }) {
  const [key, setKey] = useState<PageKey>('page_terms');
  const page = PAGES.find(p => p.key === key)!;
  const [sections, setSections] = useState<PageSection[] | null>(null);
  const [stored, setStored] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSections(null);
    setMsg(null);
    setDirty(false);
    fetchPageContent(key).then(c => {
      if (!alive) return;
      setSections(c ? c.sections : page.fallback.map(s => ({ ...s })));
      setStored(c?.updated_at ?? null);
    });
    return () => { alive = false; };
  }, [key, page.fallback]);

  const edit = (i: number, p: Partial<PageSection>) => { setSections(s => s && s.map((x, j) => (j === i ? { ...x, ...p } : x))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => {
    setSections(s => {
      if (!s || i + d < 0 || i + d >= s.length) return s;
      const n = [...s];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
    setDirty(true);
  };
  const remove = (i: number) => {
    if (!window.confirm('حذف هذا البند من الصفحة؟ لن يُحذف شيء قبل الضغط على «حفظ».')) return;
    setSections(s => s && s.filter((_, j) => j !== i));
    setDirty(true);
  };

  async function save() {
    if (!sections) return;
    setSaving(true);
    setMsg(null);
    try {
      await savePageContent(key, sections);
      setStored(new Date().toISOString());
      setDirty(false);
      setMsg('حُفظت الصفحة. تظهر للزوار فوراً.');
      onAddLog(`تعديل صفحة «${page.label}»`, 'edit', 'blue', 'description');
    } catch (err) {
      const m = (err as Error)?.message;
      setMsg(m === 'EMPTY' ? 'أضف بنداً واحداً على الأقل بعنوان ونص.' : m === 'TOO_LONG' ? `الحد: ${PAGE_LIMITS.sections} بنداً، العنوان ${PAGE_LIMITS.title} حرفاً، النص ${PAGE_LIMITS.body} حرف.` : 'تعذّر الحفظ.');
    } finally {
      setSaving(false);
    }
  }

  const field = 'w-full px-3 py-2 rounded-lg border border-border-light bg-surface text-body-sm text-on-surface';

  return (
    <div className="flex flex-col gap-md">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">الصفحات الثابتة</h2>
        <p className="text-body-sm text-text-muted mt-xs">عدّل نص الشروط والخصوصية. صفحة «من نحن» مصممة بعناصر بصرية، فتعديلها يبقى في الكود.</p>
      </div>

      <div role="tablist" aria-label="الصفحة" className="flex flex-wrap gap-xs">
        {PAGES.map(p => (
          <button key={p.key} role="tab" aria-selected={key === p.key}
            onClick={() => { if (!dirty || window.confirm('لديك تعديلات غير محفوظة. تجاهلها؟')) setKey(p.key); }}
            className={`px-md min-h-[44px] rounded-full border text-body-sm ${key === p.key ? 'bg-primary-container text-on-primary-container border-primary-container font-bold' : 'bg-surface text-text-muted border-border-light'}`}>
            {p.label}
          </button>
        ))}
        <Link to={page.path} target="_blank" className="ms-auto inline-flex items-center gap-1 min-h-[44px] text-body-sm text-primary dark:text-primary-container underline">
          <Icon name="open_in_new" className="text-[16px]" /> عرض الصفحة
        </Link>
      </div>

      <p className="text-body-sm text-text-muted" data-testid="page-source">
        {stored ? `آخر حفظ: ${new Date(stored).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus' })}` : 'يُعرض النص الأصلي المكتوب في الموقع؛ لم يُعدَّل من اللوحة بعد.'}
      </p>

      {!sections ? <p className="text-text-muted">جارٍ التحميل…</p> : (
        <>
          <ol className="flex flex-col gap-sm">
            {sections.map((s, i) => (
              <li key={i} data-testid="page-section" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-xs">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-xs">
                  <input value={s.title} maxLength={PAGE_LIMITS.title} onChange={e => edit(i, { title: e.target.value })}
                    aria-label={`عنوان البند ${i + 1}`} className={`${field} font-bold min-w-0 basis-full sm:basis-auto sm:flex-1`} />
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="تحريك للأعلى"
                    className="shrink-0 w-11 h-11 rounded-lg border border-border-light text-text-muted disabled:opacity-30 inline-flex items-center justify-center">
                    <Icon name="expand_less" className="text-[20px]" />
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === sections.length - 1} aria-label="تحريك للأسفل"
                    className="shrink-0 w-11 h-11 rounded-lg border border-border-light text-text-muted disabled:opacity-30 inline-flex items-center justify-center">
                    <Icon name="expand_more" className="text-[20px]" />
                  </button>
                  <button type="button" onClick={() => remove(i)} aria-label="حذف البند"
                    className="shrink-0 w-11 h-11 rounded-lg border border-border-light text-error inline-flex items-center justify-center">
                    <Icon name="delete" className="text-[18px]" />
                  </button>
                </div>
                <textarea value={s.body} rows={4} maxLength={PAGE_LIMITS.body} onChange={e => edit(i, { body: e.target.value })}
                  aria-label={`نص البند ${i + 1}`} className={field} />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-xs">
            <button type="button" onClick={() => { setSections(s => [...(s ?? []), { title: '', body: '' }]); setDirty(true); }}
              disabled={sections.length >= PAGE_LIMITS.sections}
              className="min-h-[44px] rounded-lg px-md border border-border-light text-on-surface inline-flex items-center gap-xs disabled:opacity-50">
              <Icon name="add" className="text-[18px]" /> إضافة بند
            </button>
            <button type="button" onClick={() => { if (window.confirm('استبدال المحرر بالنص الأصلي؟ لن يُحفظ قبل الضغط على «حفظ».')) { setSections(page.fallback.map(s => ({ ...s }))); setDirty(true); } }}
              className="min-h-[44px] rounded-lg px-md border border-border-light text-text-muted">
              استعادة النص الأصلي
            </button>
            <button type="button" onClick={save} disabled={saving || !dirty} data-testid="page-save"
              className="ms-auto min-h-[44px] rounded-lg px-lg font-bold bg-primary-container text-on-primary-container disabled:opacity-50 inline-flex items-center gap-xs">
              <Icon name="save" className="text-[18px]" /> {saving ? 'جارٍ الحفظ…' : 'حفظ'}
            </button>
          </div>
          {msg && <p role="status" data-testid="page-msg" className="text-body-md text-on-surface">{msg}</p>}
        </>
      )}
    </div>
  );
}
