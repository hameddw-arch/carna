import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCompare } from '../hooks/useCompare';
import { clearCompare, COMPARE_FULL_EVENT, MAX_COMPARE } from '../lib/compare';
import { BTN_PRIMARY } from './ui/styles';

/** Cars picked with «مقارنة» on the cards of /browse. Fixed under the results; src/index.css moves the phone buttons above it. */
export default function CompareBar() {
  const ids = useCompare();
  const [fullAt, setFullAt] = useState<string | null>(null);
  const visible = ids.length > 0;
  const key = ids.join(',');

  useEffect(() => {
    if (!visible) return;
    document.body.classList.add('has-compare-bar');
    return () => document.body.classList.remove('has-compare-bar');
  }, [visible]);

  useEffect(() => {
    const onFull = () => setFullAt(key);
    window.addEventListener(COMPARE_FULL_EVENT, onFull);
    return () => window.removeEventListener(COMPARE_FULL_EVENT, onFull);
  }, [key]);

  if (!visible) return null;

  // The message goes away as soon as the list changes.
  const text = fullAt === key
    ? `المقارنة تتسع لـ ${MAX_COMPARE} سيارات. أزل واحدة أولاً.`
    : ids.length === 1 ? 'سيارة واحدة، اختر أخرى' : ids.length === 2 ? 'سيارتان للمقارنة' : `${ids.length} سيارات للمقارنة`;

  return (
    <div role="region" aria-label="مقارنة السيارات" className="compare-bar fixed bottom-0 inset-x-0 z-40 bg-surface-white border-t border-border-light">
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-xs flex items-center justify-between gap-sm">
        <p role="status" className="text-[14px] leading-6 md:text-body-md font-medium text-text-primary">{text}</p>
        <div className="flex items-center gap-xs shrink-0">
          <button type="button" onClick={clearCompare} className="min-h-11 px-xs text-label-lg text-on-surface-variant hover:text-text-primary">إلغاء</button>
          {ids.length > 1 && <Link to={`/compare?ids=${key}`} className={`${BTN_PRIMARY} !px-md`}>قارن الآن</Link>}
        </div>
      </div>
    </div>
  );
}
