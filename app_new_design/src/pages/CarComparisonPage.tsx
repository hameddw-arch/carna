import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Icon from '../components/Icon';
import PageLoading from '../components/ui/PageLoading';
import LoadError from '../components/ui/LoadError';
import { supabase } from '../lib/supabase';
import { getCompare, removeFromCompare } from '../lib/compare';
import { listingTitle, firstImage } from '../lib/listingMapper';
import { PLACEHOLDER } from '../lib/queries/utils';
import { formatPrice, formatKm } from '../lib/format';
import {
  BODY_TYPE_LABELS, CONDITION_LABELS, CUSTOMS_STATUS_LABELS,
  PAINT_STATUS_LABELS, ACCIDENT_HISTORY_LABELS,
} from '../lib/listingFields';
import type { ListingRow } from '../types';

// Real comparison of the cars the visitor picked (CompareBar → /compare?ids=…,
// or the ids stored by lib/compare). Only active listings are shown; a missing
// value shows «—», nothing is invented.

const MAX = 3;
const UUID = /^[0-9a-f-]{36}$/i;

function label<K extends string>(map: Record<K, string>, v: K | null | undefined): string {
  return v ? map[v] ?? '—' : '—';
}

const ROWS: { title: string; value: (c: ListingRow) => string }[] = [
  { title: 'السعر', value: c => (c.price ? formatPrice(c.price, c.price_currency ?? 'SYP') : '—') },
  { title: 'الماركة', value: c => c.make || '—' },
  { title: 'الموديل', value: c => c.model || '—' },
  { title: 'سنة الصنع', value: c => (c.year ? String(c.year) : '—') },
  { title: 'المسافة المقطوعة', value: c => (c.km != null ? formatKm(c.km) : '—') },
  { title: 'الوقود', value: c => c.fuel || '—' },
  { title: 'ناقل الحركة', value: c => c.transmission || '—' },
  { title: 'نوع الهيكل', value: c => label(BODY_TYPE_LABELS, c.body_type) },
  { title: 'الحالة', value: c => label(CONDITION_LABELS, c.condition) },
  { title: 'اللون', value: c => c.color || '—' },
  { title: 'الجمرك', value: c => label(CUSTOMS_STATUS_LABELS, c.customs_status) },
  { title: 'الدهان', value: c => label(PAINT_STATUS_LABELS, c.paint_status) },
  { title: 'الحوادث', value: c => label(ACCIDENT_HISTORY_LABELS, c.accident_history) },
  { title: 'المدينة', value: c => c.city || '—' },
];

export default function CarComparisonPage() {
  const [params, setParams] = useSearchParams();
  const ids = useMemo(() => {
    const fromUrl = (params.get('ids') ?? '').split(',').filter(id => UUID.test(id));
    return (fromUrl.length ? fromUrl : getCompare()).slice(0, MAX);
  }, [params]);

  const [cars, setCars] = useState<ListingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    if (!ids.length) { setCars([]); setLoading(false); return; }
    setLoading(true);
    setError(false);
    supabase
      .from('listings')
      .select('id, title, make, model, year, price, price_currency, km, fuel, transmission, color, body_type, condition, customs_status, paint_status, accident_history, city, listing_images(url, order)')
      .in('id', ids)
      .eq('status', 'active')
      .then(({ data, error: err }) => {
        if (!alive) return;
        if (err) { setError(true); setCars([]); }
        else {
          const rows = (data ?? []) as ListingRow[];
          setCars(ids.map(id => rows.find(r => r.id === id)).filter((r): r is ListingRow => !!r));
        }
        setLoading(false);
      });
    return () => { alive = false; };
  }, [ids, attempt]);

  const shown = cars.filter(c => !removed.includes(c.id));

  // Only takes effect on phones, where the table rows are grids.
  const columns = { gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` };

  function remove(id: string) {
    removeFromCompare(id);
    setRemoved(r => [...r, id]);
    // Keep a shared /compare?ids=… link in step with what is on screen.
    if (params.get('ids')) {
      const rest = ids.filter(x => x !== id && !removed.includes(x));
      setParams(rest.length ? { ids: rest.join(',') } : {}, { replace: true });
    }
  }

  return (
    <>
      <SEO
        title="مقارنة السيارات"
        description="قارن بين مواصفات السيارات وأسعارها على كارنا قبل أن تقرر."
        url="/compare"
        type="website"
      />
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
        <div className="mb-lg flex flex-col md:flex-row md:items-end justify-between gap-md">
          <div>
            <h1 className="font-headline-lg text-headline-lg text-primary mb-xs">مقارنة السيارات</h1>
            <p className="font-body-md text-body-md text-tertiary">قارن بين المواصفات والأسعار قبل أن تقرر. يمكنك مقارنة حتى {MAX} سيارات.</p>
          </div>
          {shown.length > 0 && shown.length < MAX && (
            <Link to="/browse" className="inline-flex items-center gap-xs min-h-11 bg-surface-white border border-border-light px-md py-sm rounded-lg hover:bg-surface-container-low transition-colors font-label-lg text-label-lg">
              <Icon name="add" className="text-primary" />
              <span>إضافة سيارة أخرى</span>
            </Link>
          )}
        </div>

        {loading ? (
          <PageLoading className="py-xl" />
        ) : error ? (
          <LoadError onRetry={() => setAttempt(a => a + 1)} />
        ) : shown.length === 0 ? (
          <div className="text-center py-xl bg-surface-white border border-border-light rounded-xl px-md">
            <Icon name="directions_car" className="text-[48px] text-tertiary" />
            <h2 className="font-headline-sm text-headline-sm mt-sm">لا توجد سيارات للمقارنة</h2>
            <p className="text-tertiary mt-xs">اختر «مقارنة» على بطاقات السيارات في المعرض، ثم عد إلى هنا.</p>
            <Link to="/browse" className="mt-md inline-flex items-center min-h-11 bg-primary-container text-on-primary-container px-lg py-2 rounded-lg font-bold hover:brightness-105">
              تصفح السيارات
            </Link>
          </div>
        ) : (
          <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              {/* Phones: the cars sit side by side and each spec's name is a line above its values.
                  A third car keeps a readable width, so its edge shows there is more to scroll to.
                  The roles keep the table readable by screen readers once its rows are grids. */}
              <table role="table" className={`w-full border-collapse max-md:block md:table-fixed ${shown.length === 3 ? 'max-md:min-w-[27.5rem]' : ''}`}>
                <caption className="sr-only">مقارنة مواصفات السيارات المختارة</caption>
                <thead role="rowgroup" className="max-md:block">
                  <tr role="row" className="max-md:grid" style={columns}>
                    <th scope="col" role="columnheader" className="max-md:hidden w-36 p-sm bg-surface-container-low border-b border-e border-border-light text-start font-label-lg text-label-lg text-primary">المواصفات</th>
                    {shown.map(c => (
                      <th key={c.id} scope="col" role="columnheader" className="max-md:p-2 p-sm border-b border-border-light align-top relative">
                        <button
                          type="button"
                          onClick={() => remove(c.id)}
                          aria-label={`إزالة ${listingTitle(c)} من المقارنة`}
                          className="absolute top-2 end-2 w-9 h-9 inline-flex items-center justify-center text-tertiary hover:text-error bg-surface-white rounded-full border border-border-light shadow-sm"
                        >
                          <Icon name="close" className="text-[18px]" />
                        </button>
                        <Link to={`/car/${c.id}`} className="block">
                          <img src={firstImage(c)} alt={listingTitle(c)} className="w-full aspect-video md:max-h-52 object-cover rounded-lg mb-xs" loading="lazy" onError={e => { if (!e.currentTarget.src.endsWith(PLACEHOLDER)) e.currentTarget.src = PLACEHOLDER; }} />
                          <span className="block font-label-lg text-label-lg hover:text-primary">{listingTitle(c)}</span>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody role="rowgroup" className="max-md:block">
                  {ROWS.map(row => (
                    <tr key={row.title} role="row" className="max-md:grid" style={columns}>
                      <th scope="row" role="rowheader" className="max-md:col-span-full max-md:py-1.5 max-md:border-e-0 p-sm bg-surface-container-low border-b border-e border-border-light text-start font-label-md text-label-md text-tertiary">
                        <span className="inline-block max-md:sticky max-md:start-3">{row.title}</span>
                      </th>
                      {shown.map(c => (
                        <td key={c.id} role="cell" className={`max-md:px-2 max-md:text-sm p-sm border-b border-border-light text-center break-words ${row.title === 'السعر' ? 'font-bold text-primary' : ''}`}>{row.value(c)}</td>
                      ))}
                    </tr>
                  ))}
                  <tr role="row" className="max-md:grid" style={columns}>
                    <td role="cell" className="max-md:hidden p-sm bg-surface-container-low border-e border-border-light" />
                    {shown.map(c => (
                      <td key={c.id} role="cell" className="max-md:p-2 p-sm text-center">
                        <Link to={`/car/${c.id}`} className="inline-flex items-center justify-center w-full min-h-11 max-md:text-sm bg-primary-container text-on-primary-container rounded-lg font-bold hover:brightness-105">
                          عرض الإعلان
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && !error && ids.length > cars.length && (
          <p className="text-tertiary text-sm mt-sm">بعض السيارات المختارة لم تعد معروضة فأزيلت من المقارنة.</p>
        )}
      </div>
    </>
  );
}
