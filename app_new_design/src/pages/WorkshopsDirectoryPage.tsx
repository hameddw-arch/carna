import { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { fetchServices, fetchGovernorates, fetchServiceCategories } from '../lib/queries/index';
import PlansTable from '../components/plans/PlansTable';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import { localBusinessSchema } from '../lib/schemas';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import Icon from '../components/Icon';
import { SkeletonGrid } from '../components/ui/Skeletons';
import LoadError from '../components/ui/LoadError';
import { formatNumber } from '../lib/format';

// P1-04: the directory shows this many rows, then «مشاهدة المزيد» adds the same again.
const WORKSHOPS_PAGE_SIZE = 12;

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
      .then(data => setServices(data))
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
  const featured = services.filter(s => s.subscription_tier === 'premium' || s.subscription_tier === 'حصري');

  const toggleType = (name: string) => {
    setTypes(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
    setShown(WORKSHOPS_PAGE_SIZE);
  };

  const scrollSlider = (distance: number) => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: distance, behavior: 'smooth' });
    }
  };

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO
        title="دليل الورشات والخدمات - كارنا"
        description="ابحث عن أفضل الورشات والخدمات للسيارات في سوريا. ميكانيكا، كهرباء، دهان، فحص فني وأكثر. شاهد التقييمات والتخصصات والعناوين والأرقام."
        image="/carna-logo.svg"
        url="/workshops"
        type="website"
        jsonLd={localBusinessSchema()}
      />
      <Breadcrumb items={[
        { label: 'الرئيسية', href: '/' },
        { label: 'الورشات والخدمات' }
      ]} />

      {/* Subscription Plans Section */}
      <section className="mb-xl text-center">
        <h2 className="font-headline-lg text-headline-lg mb-md">اختر باقة التميز لورشتك</h2>
        <p className="font-body-md text-body-md text-tertiary mb-lg max-w-2xl mx-auto">زد من وصول عملائك واجعل ورشتك تتصدر نتائج البحث في منطقتك بضغطة زر واحدة.</p>
        <PlansTable audience="workshop" ctaTo="/plans" freeTo="/workshop-registration" />
      </section>

      {/* Featured Workshops Section */}
      {(loading || featured.length > 0) && (
      <section className="mb-xl">
        <div className="flex justify-between items-center mb-md">
          <h3 className="font-headline-md text-headline-md">ورشات مميزة (Featured)</h3>
          <div className="flex gap-xs">
            <button type="button" aria-label="السابق" className="w-11 h-11 flex items-center justify-center border border-border-light rounded-full hover:bg-surface-container transition-all" onClick={() => scrollSlider(-300)}>
              <Icon name="arrow_forward" />
            </button>
            <button type="button" aria-label="التالي" className="w-11 h-11 flex items-center justify-center border border-border-light rounded-full hover:bg-surface-container transition-all" onClick={() => scrollSlider(300)}>
              <Icon name="arrow_back" />
            </button>
          </div>
        </div>
        
        <div ref={sliderRef} className="flex gap-md overflow-x-auto scrollbar-hide scroll-smooth pb-md px-1">
          {loading ? (
            Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="min-w-[280px] md:min-w-[320px] h-72 bg-surface-white dark:bg-surface border border-border-light rounded-xl animate-pulse" aria-hidden="true" />
            ))
          ) : (
            featured.map(service => {
              const isInspectionCenter = service.category?.includes('فحص') || (service.specialties && service.specialties.includes('فحص فني'));
              return (
              <Link to={`/workshop/${service.id}`} key={service.id} className={`min-w-[280px] md:min-w-[320px] bg-surface-white border ${isInspectionCenter ? 'border-[#2196F3] shadow-[0_0_10px_rgba(33,150,243,0.2)]' : 'border-border-light'} rounded-xl overflow-hidden cursor-pointer active:scale-95 transition-transform block`}>
                <div className="h-40 bg-surface-container relative">
                  <img className="w-full h-full object-cover" src={service.image || '/placeholder-car.svg'} alt={service.name} />
                  <span className="absolute top-sm right-sm bg-accent-yellow text-on-primary-container px-sm py-1 rounded font-label-sm text-label-sm font-bold">مميزة</span>
                  {isInspectionCenter && (
                    <span className="absolute top-sm left-sm bg-[#E3F2FD] text-[#1976D2] px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 border border-[#90CAF9]">
                      <Icon name="plumbing" className="text-[14px]" />
                      فحص قبل الشراء
                    </span>
                  )}
                </div>
                <div className="p-md">
                  <h4 className="font-headline-sm text-headline-sm mb-xs">{service.name}</h4>
                  <div className="flex items-center gap-xs text-tertiary mb-base">
                    <Icon name="location_on" className="text-[18px]" />
                    <span className="font-body-sm text-body-sm">{service.city || 'غير محدد'}</span>
                  </div>
                  {(() => {
                    const r = workshopRating(service);
                    return r ? (
                      <div className="flex items-center gap-xs">
                        <Icon name="star" className="text-accent-yellow text-[20px]" fill />
                        <span className="font-label-lg text-label-lg">{r.value}</span>
                        <span className="text-tertiary font-body-sm text-body-sm">({r.count} تقييم)</span>
                      </div>
                    ) : (
                      <span className="font-body-sm text-body-sm text-tertiary">{NEW_WORKSHOP_LABEL}</span>
                    );
                  })()}
                </div>
              </Link>
              );
            })
          )}
        </div>
      </section>
      )}

      {/* Sponsorship Banner */}
      <section className="mb-xl">
        <div className="w-full h-32 md:h-48 bg-surface-container-highest rounded-xl flex items-center justify-between px-lg overflow-hidden relative border border-border-light">
          <div className="z-10 text-right">
            <h3 className="font-headline-md text-headline-md text-text-primary mb-xs">أعلن هنا لمن يبحث عن سيارة أو ورشة</h3>
            <p className="font-body-md text-body-md text-tertiary">روّج لورشتك أو قطع غيارك بأقل التكاليف.</p>
          </div>
          <div className="hidden md:flex flex-col items-center justify-center bg-accent-yellow px-xl py-md transform rotate-12 -ml-20">
            <Link to="/contact" className="font-headline-lg text-headline-lg font-black text-on-primary-container">أعلن هنا</Link>
          </div>
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary via-transparent to-transparent"></div>
        </div>
      </section>

      {/* Workshop Directory with Filters */}
      <section className="grid grid-cols-1 lg:grid-cols-4 gap-lg">
        {/* Sidebar Filters */}
        <aside className="lg:col-span-1 space-y-lg">
          <div className="bg-surface-white border border-border-light p-md rounded-lg">
            <h4 className="font-headline-sm text-headline-sm mb-md flex items-center gap-xs">
              <Icon name="filter_list" /> الفلترة
            </h4>
            <div className="mb-md">
              <label className="font-label-lg text-label-lg block mb-sm">المدينة (مدن سوريا)</label>
              <select
                value={city}
                onChange={e => { setCity(e.target.value); setShown(WORKSHOPS_PAGE_SIZE); }}
                className="w-full min-h-11 bg-surface-container-low border-border-light rounded-lg p-sm font-body-sm text-body-sm outline-none focus:border-primary"
              >
                <option value="">كل المحافظات</option>
                {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
              </select>
            </div>
            {categories.length > 0 && (
              <div className="mb-md">
                <span className="font-label-lg text-label-lg block mb-sm">نوع الورشة</span>
                <div className="space-y-xs">
                  {categories.map(name => (
                    <label key={name} className="flex items-center gap-xs min-h-11 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={types.has(name)}
                        onChange={() => toggleType(name)}
                        className="rounded text-primary focus:ring-primary h-5 w-5 border-border-light"
                      />
                      <span className="font-body-sm text-body-sm group-hover:text-primary transition-colors">{name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {(city || types.size > 0) && (
              <button
                type="button"
                onClick={() => { setCity(''); setTypes(new Set()); setShown(WORKSHOPS_PAGE_SIZE); }}
                className="w-full min-h-11 border border-border-light rounded-lg font-label-lg text-label-lg hover:bg-surface-container transition-all"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
          <div className="bg-surface-container p-md rounded-lg">
            <p className="font-body-sm text-body-sm text-tertiary">هل أنت صاحب ورشة؟</p>
            <Link className="inline-flex items-center min-h-11 text-primary font-bold font-label-lg text-label-lg hover:underline" to="/workshop-registration">سجل ورشتك اليوم مجاناً</Link>
          </div>
        </aside>

        {/* Main List */}
        <div className="lg:col-span-3">
          <div className="flex justify-between items-center mb-md">
            <h3 className="font-headline-sm text-headline-sm">
              نتائج البحث{!loading && !error && ` (${formatNumber(filtered.length)} ورشة)`}
            </h3>
          </div>
          {loading ? (
            <SkeletonGrid workshop className="grid grid-cols-1 md:grid-cols-2 gap-md" />
          ) : error ? (
            <LoadError onRetry={() => setRetry(r => r + 1)} />
          ) : filtered.length === 0 ? (
            <div className="text-center py-xl text-tertiary font-body-md">لم يتم العثور على ورشات.</div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
            {filtered.slice(0, shown).map(service => {
                const isInspectionCenter = service.category?.includes('فحص') || (service.specialties && service.specialties.includes('فحص فني'));
                return (
                <Link to={`/workshop/${service.id}`} key={service.id} className={`bg-surface-white border ${isInspectionCenter ? 'border-[#2196F3] shadow-[0_0_10px_rgba(33,150,243,0.2)]' : 'border-border-light'} rounded-lg flex overflow-hidden hover:border-primary transition-all group cursor-pointer h-24 block relative`}>
                  <div className="w-24 h-full bg-surface-container-high shrink-0 float-right relative">
                    <img className="w-full h-full object-cover" src={service.image || '/placeholder-car.svg'} alt={service.name} />
                  </div>
                  <div className="p-md flex-1">
                    <div className="flex justify-between items-start mb-base">
                      <div className="flex items-center gap-xs">
                        <h5 className="font-label-lg text-label-lg font-bold group-hover:text-primary transition-colors">{service.name}</h5>
                        {isInspectionCenter && (
                          <span className="bg-[#E3F2FD] text-[#1976D2] px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border border-[#90CAF9]">
                            <Icon name="plumbing" className="text-[12px]" />
                            فحص قبل الشراء
                          </span>
                        )}
                      </div>
                      {service.verified ? (
                        <span className="bg-verification-blue/10 text-verification-blue px-xs py-0.5 rounded-full text-[10px] font-bold shrink-0">موثوق</span>
                      ) : (
                        <span className="bg-surface-container-highest text-tertiary px-xs py-0.5 rounded-full text-[10px] font-bold shrink-0">نشط</span>
                      )}
                    </div>
                    <div className="flex gap-md mb-xs">
                      <span className="text-tertiary text-[12px] flex items-center gap-xs"><Icon name="location_on" className="text-[14px]" /> {service.city || 'غير محدد'}</span>
                      <span className="text-tertiary text-[12px] flex items-center gap-xs"><Icon name="build" className="text-[14px]" /> {service.category || 'صيانة عامة'}</span>
                    </div>
                    {(() => {
                      const r = workshopRating(service);
                      return r ? (
                        <div className="flex items-center gap-xs">
                          <Icon name="star" className="text-accent-yellow text-[16px]" fill />
                          <span className="font-label-sm text-label-sm">{r.value}</span>
                          <span className="text-tertiary text-[12px]">({r.count})</span>
                        </div>
                      ) : (
                        <span className="text-tertiary text-[12px]">{NEW_WORKSHOP_LABEL}</span>
                      );
                    })()}
                  </div>
                </Link>
                );
              })}
          </div>
          )}

          {!loading && !error && filtered.length > 0 && (
            <div className="mt-lg flex flex-col items-center gap-sm">
              <p className="font-label-lg text-label-lg text-tertiary">
                عرض {formatNumber(Math.min(shown, filtered.length))} من أصل {formatNumber(filtered.length)}
              </p>
              {shown < filtered.length && (
                <button
                  type="button"
                  onClick={() => setShown(n => n + WORKSHOPS_PAGE_SIZE)}
                  className="min-h-11 px-xl border border-primary dark:border-yellow-400 text-primary dark:text-yellow-400 rounded-lg font-label-lg hover:bg-primary-container/10 dark:hover:bg-yellow-500/10 transition-all"
                >
                  مشاهدة المزيد
                </button>
              )}
            </div>
          )}
        </div>
      </section>


    </div>
  );
}
