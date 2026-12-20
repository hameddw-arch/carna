import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon';
import {
  fetchMySavedSearches, setSavedSearchActive, SavedSearchError, type SavedSearch,
} from '../lib/queries/index';
import { paramsFromFilters } from '../lib/listingSearch';
import { arDate } from '../lib/promotionErrors';

/** P2-08: the user's «أعلمني بالسيارات الجديدة» alerts, with pause / resume (nothing is deleted). */
export default function SavedSearchesSection() {
  const [items, setItems] = useState<SavedSearch[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const location = useLocation();

  useEffect(() => {
    let alive = true;
    fetchMySavedSearches()
      .then(rows => { if (alive) setItems(rows); })
      .catch(() => { if (alive) { setItems([]); setError('تعذّر تحميل عمليات البحث المحفوظة.'); } });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (items && location.hash === '#saved-searches') ref.current?.scrollIntoView({ block: 'start' });
  }, [items, location.hash]);

  const toggle = async (s: SavedSearch) => {
    setBusy(s.id);
    setError('');
    try {
      await setSavedSearchActive(s.id, !s.active);
      setItems(list => list?.map(x => (x.id === s.id ? { ...x, active: !s.active } : x)) ?? list);
    } catch (e) {
      setError(e instanceof SavedSearchError ? e.message : 'تعذّر التحديث. حاول مرة أخرى.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section id="saved-searches" ref={ref} className="mt-xl scroll-mt-24" aria-labelledby="saved-searches-title">
      <h2 id="saved-searches-title" className="font-headline-sm text-headline-sm font-bold text-on-surface flex items-center gap-xs">
        <Icon name="notifications_active" className="text-[22px] text-primary dark:text-yellow-400" />
        تنبيهات البحث
      </h2>
      <p className="text-body-sm text-text-muted dark:text-on-surface-variant mt-1 mb-md">
        نُعلمك عند نشر سيارة تطابق بحثاً محفوظاً، بحد أقصى 3 إشعارات يومياً.
      </p>
      {error && <p role="alert" className="text-body-sm text-error mb-sm">{error}</p>}
      {items === null ? (
        <div className="h-20 rounded-lg bg-surface-container animate-pulse" />
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-light p-md text-body-md text-text-muted dark:text-on-surface-variant">
          لا توجد تنبيهات بعد. اختر فلاتر في{' '}
          <Link to="/browse" className="text-primary dark:text-yellow-400 font-bold hover:underline">صفحة التصفح</Link>{' '}
          ثم اضغط «أعلمني بالسيارات الجديدة».
        </div>
      ) : (
        <ul className="flex flex-col gap-sm">
          {items.map(s => {
            const qs = paramsFromFilters(s.filters).toString();
            return (
              <li key={s.id} data-testid="saved-search" data-active={s.active}
                className="flex flex-col sm:flex-row sm:items-center gap-sm justify-between rounded-lg border border-border-light bg-surface-container-lowest dark:bg-surface-container p-md">
                <div className="min-w-0 sm:flex-1">
                  <p className={`font-label-lg text-label-lg break-words ${s.active ? 'text-on-surface' : 'text-text-muted dark:text-on-surface-variant line-through'}`}>{s.label}</p>
                  <p className="text-body-sm text-text-muted dark:text-on-surface-variant">
                    {s.active ? 'مفعّل' : 'متوقف'}
                    {s.last_notified_at ? ` · آخر إشعار ${arDate(s.last_notified_at)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-xs self-end sm:self-auto shrink-0">
                  <Link to={`/browse${qs ? `?${qs}` : ''}`}
                    className="inline-flex items-center gap-1 min-h-[44px] px-sm rounded-lg text-primary dark:text-yellow-400 font-label-lg hover:bg-surface-container">
                    <Icon name="search" className="text-[18px]" /> النتائج
                  </Link>
                  <button type="button" onClick={() => toggle(s)} disabled={busy === s.id}
                    aria-pressed={s.active} data-testid="saved-search-toggle"
                    className="inline-flex items-center gap-1 min-h-[44px] px-sm rounded-lg border border-border-light text-on-surface font-label-lg hover:bg-surface-container disabled:opacity-60">
                    <Icon name={s.active ? 'toggle_on' : 'toggle_off'} className={`text-[22px] ${s.active ? 'text-primary dark:text-yellow-400' : ''}`} />
                    {s.active ? 'إيقاف' : 'تفعيل'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
