import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CarCard from '../components/CarCard';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import { fetchListings, fetchGovernorates, fetchDistinctMakes, fetchDistinctModels, fetchServices } from '../lib/queries/index';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import CarFilters from '../components/CarFilters';
import BodyTypeGrid from '../components/BodyTypeGrid';
import { paramsFromFilters } from '../lib/listingSearch';
import { usePageView } from '../hooks/useAnalytics';
import PlansTable from '../components/plans/PlansTable';
import SEO from '../components/SEO';
import { organizationSchema, websiteSchema } from '../lib/schemas';
import { useSiteSettings } from '../hooks/useSiteSettings';
import Icon from '../components/Icon';
import { SkeletonGrid } from '../components/ui/Skeletons';
import LoadError from '../components/ui/LoadError';

export default function HomePage() {
  usePageView('/');
  const navigate = useNavigate();

  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);
  const brands = [
    { name: 'تويوتا',   img: '/brands/toyota.svg',   color: '#EB0A1E' },
    { name: 'كيا',      img: '/brands/kia.svg',       color: '#BB162B' },
    { name: 'هيونداي',  img: '/brands/hyundai.svg',   color: '#002C5F' },
    { name: 'هوندا',    img: '/brands/honda.svg',     color: '#E40521' },
    { name: 'نيسان',    img: '/brands/nissan.svg',    color: '#C40C3A' },
    { name: 'سوزوكي',   img: '/brands/suzuki.svg',    color: '#1A4B9A' },
    { name: 'BMW',      img: '/brands/bmw.svg',        color: '#1C69D4' },
    { name: 'مرسيدس',   img: '/brands/mercedes.svg',  color: '#1F1F1F' },
    { name: 'شيفروليه', img: '/brands/chevrolet.svg', color: '#C8A200' },
    { name: 'فورد',     img: '/brands/ford.svg',       color: '#003478' },
  ];

  // null while loading, so the grid can show placeholders instead of "no cars".
  const [latestCars, setLatestCars] = useState<CarCardData[] | null>(null);
  const [latestError, setLatestError] = useState(false);
  const [latestRetry, setLatestRetry] = useState(0);
  const [urgentCars, setUrgentCars] = useState<CarCardData[]>([]);
  // real active workshops; the section is hidden when there are none
  const [topWorkshops, setTopWorkshops] = useState<any[] | null>(null);
  const siteSettings = useSiteSettings();

  const [heroMakes, setHeroMakes] = useState<string[]>([]);
  const [heroModels, setHeroModels] = useState<string[]>([]);
  const [heroMake, setHeroMake] = useState('');
  const [heroModel, setHeroModel] = useState('');
  const [heroCity, setHeroCity] = useState('');

  useEffect(() => {
    fetchGovernorates().then(data => {
      setDbGovernorates(data.filter(g => g.is_active).map(g => g.name));
    }).catch(console.error);
    fetchDistinctMakes().then(setHeroMakes).catch(console.error);
    fetchServices({ sortBy: 'rating' })
      .then(list => {
        // verified first, then by a rating that is actually shown (3+ reviews), then newest
        const score = (w: any) => (w.verified ? 2 : 0) + (workshopRating(w) ? 1 : 0);
        setTopWorkshops([...list].sort((a, b) => score(b) - score(a)).slice(0, 6));
      })
      // Secondary section: on failure it is hidden rather than shown empty.
      .catch(() => setTopWorkshops([]));
  }, []);

  // Latest cars: a failed request shows «إعادة المحاولة», never the "no cars yet" message.
  useEffect(() => {
    setLatestCars(null);
    setLatestError(false);
    Promise.all([
      fetchListings({ pageSize: 12 }),
      fetchListings({ tag: 'عاجل', pageSize: 4 }),
    ]).then(([latest, urgent]) => {
      const mapped = latest.rows.map(toCarCard);
      setLatestCars(mapped);
      const urgentMapped = urgent.rows.map(toCarCard);
      setUrgentCars(urgentMapped.length ? urgentMapped : mapped.slice(0, 4));
    }).catch(() => setLatestError(true));
  }, [latestRetry]);

  useEffect(() => {
    if (!heroMake) { setHeroModels([]); return; }
    let alive = true;
    fetchDistinctModels(heroMake).then(m => { if (alive) setHeroModels(m); }).catch(console.error);
    return () => { alive = false; };
  }, [heroMake]);

  const searchFromHero = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = paramsFromFilters({ make: heroMake || undefined, model: heroModel || undefined, city: heroCity || undefined }).toString();
    navigate(qs ? `/browse?${qs}` : '/browse');
  };


  return (
    <>
      <SEO
        title="كارنا - منصة بيع وشراء السيارات والورشات في سوريا"
        description="منصة كارنا للسيارات - ابحث عن السيارات المستعملة والجديدة من أفضل البائعين والموزعين في سوريا. تصفّح الإعلانات بالصور والتفاصيل، وتواصل مع البائع مباشرة."
        image="/carna-logo.svg"
        url="/"
        type="website"
        jsonLd={[organizationSchema(siteSettings), websiteSchema()]}
      />
      <section className="relative py-24 px-margin-mobile md:px-margin-desktop overflow-hidden bg-surface-container-low">
        {/* Hero image: 640px WebP on phones, 1024px WebP on larger screens, JPEG fallback */}
        <picture>
          <source media="(max-width: 640px)" srcSet="/images/hero-mobile.webp" type="image/webp" />
          <source srcSet="/images/hero-desktop.webp" type="image/webp" />
          <img
            src="/images/hero.jpg"
            alt=""
            width={1024}
            height={1024}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
        </picture>
        {/* Overlay gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 to-black/80 z-0"></div>

        <div className="max-w-container-max mx-auto flex flex-col items-center text-center relative z-10">
          <h1 className="font-headline-lg text-[2.5rem] md:text-[3.5rem] font-black text-white mb-lg leading-tight drop-shadow-md">
            كارنا... والكار كارنا <br />
            <span className="text-accent-yellow drop-shadow-md">وجهتك الأولى للسيارات والورشات</span>
          </h1>
          <form
            onSubmit={searchFromHero}
            className="w-full max-w-4xl bg-surface-white/95 dark:bg-surface/95 backdrop-blur-md rounded-2xl shadow-xl border border-white/20 p-md grid grid-cols-1 md:grid-cols-4 gap-sm items-end mt-2"
          >
            <div className="flex flex-col gap-xs text-start">
              <label htmlFor="hero-make" className="font-label-sm text-label-sm text-text-muted">الماركة</label>
              <select id="hero-make" value={heroMake} onChange={e => { setHeroMake(e.target.value); setHeroModel(''); }} className="min-h-11 border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow dark:bg-surface dark:text-on-surface">
                <option value="">كل الماركات</option>
                {heroMakes.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-xs text-start">
              <label htmlFor="hero-model" className="font-label-sm text-label-sm text-text-muted">الموديل</label>
              <select id="hero-model" value={heroModel} onChange={e => setHeroModel(e.target.value)} disabled={!heroMake} className="min-h-11 border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow disabled:opacity-50 dark:bg-surface dark:text-on-surface">
                <option value="">{heroMake ? 'كل الموديلات' : 'اختر الماركة أولاً'}</option>
                {heroModels.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-xs text-start">
              <label htmlFor="hero-city" className="font-label-sm text-label-sm text-text-muted">المحافظة</label>
              <select id="hero-city" value={heroCity} onChange={e => setHeroCity(e.target.value)} className="min-h-11 border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow dark:bg-surface dark:text-on-surface">
                <option value="">كل المحافظات</option>
                {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
              </select>
            </div>
            <button type="submit" className="bg-accent-yellow text-text-primary min-h-11 h-11 rounded-lg font-headline-sm text-headline-sm hover:brightness-95 transition-all">
              ابحث
            </button>
          </form>
        </div>
      </section>

      <section className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-white dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-end mb-lg">
            <div>
              <div className="font-label-lg text-label-lg text-primary dark:text-yellow-400 mb-1">ابحث بالماركة</div>
              <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">كل الماركات، مكان واحد</h2>
            </div>
            <Link
              to="/browse"
              className="flex items-center min-h-11 gap-1 font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors">
              كل الماركات <Icon name="chevron_right" className="text-[16px] rtl:rotate-180" />
            </Link>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-10 gap-sm">
            {brands.map(b => (
              <Link
                key={b.name}
                to={`/browse?make=${encodeURIComponent(b.name)}`}
                className="border rounded-2xl p-sm text-center transition-all flex flex-col items-center justify-center gap-xs bg-surface-white dark:bg-surface border-border-light text-text-primary dark:text-on-surface hover:shadow-sm"
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center p-2 mb-1"
                  style={{ backgroundColor: b.color }}
                >
                  <img className="w-full h-full object-contain" style={{ filter: 'brightness(0) invert(1)' }} alt="" src={b.img} />
                </div>
                <span className="font-label-lg text-label-lg font-bold">{b.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-white dark:bg-background border-b border-border-light">
        <div className="max-w-container-max mx-auto">
          <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-lg text-start">تصفح حسب نوع الهيكل</h2>
          <BodyTypeGrid />
        </div>
      </section>

      <section id="all-cars-section" className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-container-low dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-center mb-lg">
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">أحدث السيارات المعروضة</h2>
            <Link className="inline-flex items-center min-h-11 text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/browse">عرض الكل</Link>
          </div>
          <div className="flex flex-col md:flex-row gap-lg">
            <aside className="w-full md:w-1/4 flex flex-col gap-sm">
              <CarFilters governorates={dbGovernorates} />
            </aside>
            <main className="w-full md:w-3/4">
              {latestError ? (
                <LoadError onRetry={() => setLatestRetry(r => r + 1)} />
              ) : latestCars === null ? (
                <SkeletonGrid className="grid grid-cols-2 lg:grid-cols-3 gap-sm md:gap-md" />
              ) : latestCars.length > 0 ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-sm md:gap-md">
                  {latestCars.map(car => (
                    <CarCard key={car.id} car={car} urgent={car.tags.includes('عاجل')} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center bg-surface-white dark:bg-surface border border-border-light rounded-lg py-xl px-md h-full">
                  <Icon name="directions_car" className="text-[64px] text-text-muted dark:text-on-surface-variant opacity-50 mb-sm" />
                  <h3 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-xs">لا توجد سيارات معروضة بعد</h3>
                  <Link to="/post-ad" className="bg-primary-container dark:bg-yellow-500 text-on-primary-container dark:text-black px-lg py-xs rounded-lg font-label-lg mt-sm">أضف سيارتك</Link>
                </div>
              )}
              <div className="mt-xl flex justify-center">
                <Link to="/browse" className="px-xl py-sm border border-primary dark:border-yellow-400 text-primary dark:text-yellow-400 rounded-lg font-label-lg hover:bg-primary-container/10 dark:hover:bg-yellow-500/10 transition-all">مشاهدة المزيد من السيارات</Link>
              </div>
            </main>
          </div>
        </div>
      </section>

      <section className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-white dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-center mb-lg">
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">سيارات... على السريع</h2>
            <Link className="inline-flex items-center min-h-11 text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/browse">عرض الكل</Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-sm md:gap-md">
            {urgentCars.map((car, idx) => (
              <CarCard key={car.id ?? idx} car={car} urgent={car.tags.includes('عاجل')} />
            ))}
          </div>
        </div>
      </section>

      <section className="bg-surface-container dark:bg-background py-md">
        <div className="max-w-container-max mx-auto px-margin-desktop">
          <div className="bg-secondary-container/10 dark:bg-blue-900/30 border border-secondary-container/30 dark:border-blue-800/50 rounded-lg p-sm flex items-center justify-between text-secondary dark:text-blue-400">
            <div className="flex items-center gap-sm">
              <Icon name="verified_user" className="text-[24px]" />
              <p className="font-body-md text-body-md font-medium">اطلب فحص أي سيارة في ورشة معتمدة قبل الشراء</p>
            </div>
            <Link to="/inspection" className="shrink-0 bg-secondary dark:bg-blue-600 text-on-secondary dark:text-white inline-flex items-center min-h-11 px-sm py-1 rounded-lg font-label-lg text-label-lg hover:bg-secondary/90 dark:hover:bg-blue-700 transition-all">اعرف المزيد</Link>
          </div>
        </div>
      </section>

      {/* Sponsorship Banner */}
      <section className="py-lg px-margin-desktop">
        <div className="max-w-container-max mx-auto">
          <div className="w-full h-32 md:h-48 bg-surface-container-highest dark:bg-surface rounded-xl flex items-center justify-between px-lg overflow-hidden relative border border-border-light dark:border-border-light shadow-sm">
            <div className="z-10 text-right">
              <h3 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-xs">أعلن هنا لمن يبحث عن سيارة أو ورشة</h3>
              <p className="font-body-md text-body-md text-tertiary dark:text-on-surface-variant">روّج لورشتك أو قطع غيارك بأقل التكاليف.</p>
            </div>
            <div className="hidden md:flex flex-col items-center justify-center bg-accent-yellow px-xl py-md transform rotate-12 -ml-20">
              <Link to="/contact" className="font-headline-lg text-headline-lg font-black text-on-primary-container">أعلن هنا</Link>
            </div>
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary via-transparent to-transparent"></div>
          </div>
        </div>
      </section>

      {topWorkshops && topWorkshops.length > 0 && (
      <section className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-container-low dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-center mb-lg">
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">أبرز ورشات الصيانة</h2>
            <Link className="inline-flex items-center min-h-11 text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/workshops">استكشف الورشات</Link>
          </div>
          <div className="flex gap-md overflow-x-auto pb-sm no-scrollbar">
            {topWorkshops.map(w => {
              const r = workshopRating(w);
              return (
                <Link key={w.id} to={`/workshop/${w.id}`} className="min-w-[280px] bg-surface-white dark:bg-surface border border-border-light dark:border-border-light rounded-lg p-sm flex items-center gap-sm hover:border-verification-blue dark:hover:border-blue-400 transition-all">
                  <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
                    {w.image ? (
                      <img className="w-full h-full object-cover" src={w.image} alt={w.name} loading="lazy" />
                    ) : (
                      <Icon name="home_repair_service" className="text-[28px] text-tertiary" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface truncate">{w.name}</h3>
                      {w.verified && (
                        <Icon name="verified" className="text-verification-blue dark:text-blue-400 text-[18px]" label="ورشة موثّقة" fill />
                      )}
                    </div>
                    <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-xs truncate">{[w.category, w.city].filter(Boolean).join(' · ') || 'ورشة صيانة'}</p>
                    {r ? (
                      <div className="flex items-center text-accent-yellow">
                        <Icon name="star" className="text-[14px]" fill />
                        <span className="font-label-sm text-label-sm text-text-primary dark:text-on-surface ms-1">{r.value}</span>
                        <span className="font-label-sm text-label-sm text-text-muted ms-1">({r.count} تقييم)</span>
                      </div>
                    ) : (
                      <span className="font-label-sm text-label-sm text-text-muted">{NEW_WORKSHOP_LABEL}</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
      )}

      <section className="py-xl px-margin-mobile md:px-margin-desktop bg-surface-container-low dark:bg-background">
        <div className="max-w-container-max mx-auto text-center">
          <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-md">باقات اشتراك الورشات</h2>
          <p className="font-body-lg text-body-lg text-text-muted dark:text-on-surface-variant mb-xl max-w-2xl mx-auto">انضم إلى كارنا ووصّل خدماتك لآلاف المهتمين بالسيارات في سوريا</p>
          <div className="max-w-5xl mx-auto">
            <PlansTable audience="workshop" ctaTo="/plans" freeTo="/workshop-registration" />
          </div>
        </div>
      </section>
    </>
  );
}
