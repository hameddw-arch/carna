import { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { fetchServices, fetchGovernorates, fetchServiceCategories } from '../lib/queries/index';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import { localBusinessSchema } from '../lib/schemas';
import WorkshopCard from '../components/WorkshopCard';
import Icon from '../components/Icon';
import { SkeletonGrid } from '../components/ui/Skeletons';
import LoadError from '../components/ui/LoadError';
import { formatNumber } from '../lib/format';
import { paidFirst } from '../lib/workshopTier';
import AdSlot from '../components/AdSlot';
import { BTN_OUTLINE, FIELD, FIELD_LABEL, H1, H2, LEAD, PAGE, TEXT_LINK } from '../components/ui/styles';

// P1-04: the directory shows this many rows, then «مشاهدة المزيد» adds the same again.
const WORKSHOPS_PAGE_SIZE = 12;
const GRID = 'grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-sm';

export default function WorkshopsDirectoryPage() {
  const sliderRef = useRef<HTMLDivElement>(null);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  // Nothing is selected by default: every active workshop shows until the visitor narrows it.
  const [city, setCity] = useState('');
  const [types, setTypes] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(WORKSHOPS_PAGE_SIZE);

  useEffect(() => {
    setLoading(true);
    setError(false);
    fetchServices()
      .then(data => setServices(paidFirst(data)))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [retry]);

  // Filter options only; if they fail the list still works, just without that filter.
  useEffect(() => {
    fetchGovernorates()
      .then(data => setDbGovernorates(data.filter(g => g.is_active).map(g => g.name)))
      .catch(() => setDbGovernorates([]));
    fetchServiceCategories()
      .then(data => setCategories(data.map(c => c.name)))
      .catch(() => setCategories([]));
  }, []);

  const filtered = useMemo(
    () => services.filter(s => (!city || s.city === city) && (types.size === 0 || types.has(s.category))),
    [services, city, types],
  );
  const featured = services.filter(s => s.paid_tier);

  const toggleType = (name: string) => {
    setTypes(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
    setShown(WORKSHOPS_PAGE_SIZE);
  };

  const clearFilters = () => { setCity(''); setTypes(new Set()); setShown(WORKSHOPS_PAGE_SIZE); };

  // Right-to-left: the next cards are to the left (negative distance).
  const scrollSlider = (distance: number) => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: distance, behavior: 'smooth' });
    }
  };

  const hasFilters = !!city || types.size > 0;
  const ownerLinks = (
    <div className="border-t border-border-light pt-sm">
      <p className="text-body-md font-bold text-text-primary">هل أنت صاحب ورشة؟</p>
      <div className="flex flex-wrap gap-x-md">
        <Link className={TEXT_LINK} to="/workshop-registration">سجّل ورشتك مجاناً</Link>
        <Link className={TEXT_LINK} to="/plans">باقات الورشات</Link>
      </div>
    </div>
  );

  return (
    <div className={PAGE}>
      <SEO
        title="دليل الورشات والخدمات - كارنا"
        description="ابحث عن أفضل الورشات والخدمات للسيارات في سوريا. ميكانيكا، كهرباء، دهان، فحص فني وأكثر. شاهد التقييمات والتخصصات والعناوين والأرقام."
        image="/carna-logo.svg"
        url="/workshops"
        type="website"
        jsonLd={localBusinessSchema()}
      />
      <Breadcrumb className="mb-xs" items={[
        { label: 'الرئيسية', href: '/' },
        { label: 'الورشات والخدمات' }
      ]} />

      <h1 className={`${H1} mb-xs`}>دليل الورشات والخدمات</h1>
      <p className={`${LEAD} mb-md`}>ورشات صيانة وفحص في المحافظات السورية. تواصل مع الورشة مباشرة.</p>

      {/* P2-02: workshops_top slot, matched to the chosen governorate */}
      <AdSlot placement="workshops_top" governorate={city || null} className="mb-lg" />

      {/* Paid tiers. Shown only when there are any. */}
      {featured.length > 0 && (
        <section className="mb-lg">
          <div className="flex justify-between items-center gap-sm mb-sm min-h-11">
            <h2 className={H2}>ورشات مميزة</h2>
            {featured.length > 1 && (
              <div className={`flex gap-xs ${featured.length <= 3 ? 'lg:hidden' : ''}`}>
                <button type="button" aria-label="السابق" className="w-11 h-11 flex items-center justify-center border border-border-light rounded-full hover:border-outline" onClick={() => scrollSlider(300)}>
                  <Icon name="arrow_forward" />
                </button>
                <button type="button" aria-label="التالي" className="w-11 h-11 flex items-center justify-center border border-border-light rounded-full hover:border-outline" onClick={() => scrollSlider(-300)}>
                  <Icon name="arrow_back" />
                </button>
              </div>
            )}
          </div>
          <div ref={sliderRef} className="flex gap-3 md:gap-sm overflow-x-auto scrollbar-hide scroll-smooth">
            {featured.map(service => (
              <WorkshopCard key={service.id} workshop={service} className="shrink-0 w-[300px] md:w-[360px] max-w-full" />
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col md:flex-row gap-md lg:gap-lg">
        <aside className="md:w-60 lg:w-72 md:shrink-0 min-w-0">
          <div className="md:bg-surface-white md:border border-border-light rounded-xl md:p-sm lg:p-md">
            <label htmlFor="workshops-city" className={FIELD_LABEL}>المحافظة</label>
            <select
              id="workshops-city"
              value={city}
              onChange={e => { setCity(e.target.value); setShown(WORKSHOPS_PAGE_SIZE); }}
              className={FIELD}
            >
              <option value="">كل المحافظات</option>
              {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
            </select>
            {categories.length > 0 && (
              <fieldset className="mt-sm min-w-0">
                <legend className={FIELD_LABEL}>نوع الورشة</legend>
                {/* One scrolling row on phones, a list beside the results from 768px */}
                <div className="flex md:flex-col gap-xs md:gap-0 overflow-x-auto scrollbar-hide -mx-margin-mobile px-margin-mobile md:mx-0 md:px-0">
                  {categories.map(name => (
                    <label key={name} className="shrink-0 flex items-center gap-xs min-h-11 px-sm md:px-0 border md:border-0 border-border-light rounded-lg bg-surface-white cursor-pointer has-[:checked]:border-primary">
                      <input
                        type="checkbox"
                        checked={types.has(name)}
                        onChange={() => toggleType(name)}
                        className="rounded h-5 w-5 border-outline text-[#101010] focus:ring-accent-yellow"
                      />
                      <span className="text-body-sm text-on-surface">{name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
          <div className="hidden md:block mt-md">{ownerLinks}</div>
        </aside>

        <section className="flex-1 min-w-0" aria-label="الورشات">
          <div className="flex justify-between items-center gap-sm min-h-11 mb-xs">
            <p aria-live="polite" className="text-[16px] leading-6 font-bold text-on-surface tabular-nums">
              {!loading && !error && `${formatNumber(filtered.length)} ورشة`}
            </p>
            {hasFilters && <button type="button" onClick={clearFilters} className={TEXT_LINK}>مسح الفلاتر</button>}
          </div>
          {!loading && !error && filtered.some(s => s.paid_tier) && (
            <p className="text-body-sm text-on-surface-variant mb-sm">الورش «المميزة» مشتركة في باقة مدفوعة وتظهر أولاً، ثم الأعلى تقييماً.</p>
          )}
          {loading ? (
            <SkeletonGrid workshop className={GRID} />
          ) : error ? (
            <LoadError onRetry={() => setRetry(r => r + 1)} />
          ) : filtered.length === 0 ? (
            <div className="border border-border-light rounded-xl bg-surface-white p-lg text-center">
              <h2 className="text-[22px] leading-8 font-bold text-text-primary">لم يتم العثور على ورشات.</h2>
              {hasFilters ? (
                <>
                  <p className="text-body-md text-on-surface-variant mt-xs mb-md">جرّب محافظة أخرى أو نوعاً آخر.</p>
                  <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>عرض كل الورشات</button>
                </>
              ) : (
                <p className="text-body-md text-on-surface-variant mt-xs">لا توجد ورشات مسجّلة بعد.</p>
              )}
            </div>
          ) : (
            <div className={GRID}>
              {filtered.slice(0, shown).map(service => <WorkshopCard key={service.id} workshop={service} />)}
            </div>
          )}

          {!loading && !error && filtered.length > WORKSHOPS_PAGE_SIZE && (
            <div className="mt-lg flex flex-col items-center gap-sm">
              <p className="text-body-sm text-on-surface-variant tabular-nums">
                عرض {formatNumber(Math.min(shown, filtered.length))} من أصل {formatNumber(filtered.length)}
              </p>
              {shown < filtered.length && (
                <button type="button" onClick={() => setShown(n => n + WORKSHOPS_PAGE_SIZE)} className={BTN_OUTLINE}>عرض المزيد</button>
              )}
            </div>
          )}
        </section>

        <div className="md:hidden">{ownerLinks}</div>
      </div>
    </div>
  );
}
