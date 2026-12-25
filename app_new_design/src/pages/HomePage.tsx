import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CarCard from '../components/CarCard';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import { fetchListings, fetchUrgentListings, fetchGovernorates, fetchDistinctMakes, fetchDistinctModels, fetchServices } from '../lib/queries/index';
import { workshopRating, NEW_WORKSHOP_LABEL } from '../lib/workshopRating';
import BodyTypeGrid from '../components/BodyTypeGrid';
import { paramsFromFilters } from '../lib/listingSearch';
import { usePageView } from '../hooks/useAnalytics';
import SEO from '../components/SEO';
import { organizationSchema, websiteSchema } from '../lib/schemas';
import { useSiteSettings } from '../hooks/useSiteSettings';
import Icon from '../components/Icon';
import { SkeletonGrid } from '../components/ui/Skeletons';
import LoadError from '../components/ui/LoadError';
import AdSlot from '../components/AdSlot';

const BRANDS = [
  { name: 'تويوتا', img: '/brands/toyota.svg' },
  { name: 'كيا', img: '/brands/kia.svg' },
  { name: 'هيونداي', img: '/brands/hyundai.svg' },
  { name: 'هوندا', img: '/brands/honda.svg' },
  { name: 'نيسان', img: '/brands/nissan.svg' },
  { name: 'سوزوكي', img: '/brands/suzuki.svg' },
  { name: 'BMW', img: '/brands/bmw.svg' },
  { name: 'مرسيدس', img: '/brands/mercedes.svg' },
  { name: 'شيفروليه', img: '/brands/chevrolet.svg' },
  { name: 'فورد', img: '/brands/ford.svg' },
];

const SECTION = 'px-margin-mobile md:px-margin-desktop py-lg md:py-xl';
const H2 = 'text-[20px] leading-8 md:text-headline-md font-bold text-text-primary';
const FIELD = 'min-h-12 w-full rounded-lg border-border-light bg-surface-white text-on-surface text-[15px] md:text-body-md focus:ring-accent-yellow focus:border-accent-yellow disabled:opacity-60';
const FIELD_LABEL = 'text-[13px] leading-5 text-on-surface-variant';
const TILE = 'group grid grid-cols-[24px_1fr] sm:grid-cols-1 content-start gap-x-sm rounded-xl p-sm md:p-md border border-border-light bg-surface-white hover:border-outline transition-colors';

function SectionHead({ title, to, link }: { title: string; to?: string; link?: string }) {
  return (
    <div className="flex justify-between items-center gap-sm mb-sm md:mb-md">
      <h2 className={H2}>{title}</h2>
      {to && <Link to={to} className="shrink-0 inline-flex items-center min-h-11 text-label-lg text-on-surface underline underline-offset-4 decoration-outline hover:decoration-2">{link}</Link>}
    </div>
  );
}

export default function HomePage() {
  usePageView('/');
  const navigate = useNavigate();

  const [dbGovernorates, setDbGovernorates] = useState<string[]>([]);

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
      fetchListings({ pageSize: 8 }),
      // Paid extra section: if it fails, the latest cars still show.
      fetchUrgentListings(4).catch(() => []),
    ]).then(([latest, urgent]) => {
      setLatestCars(latest.rows.map(toCarCard));
      setUrgentCars(urgent.map(toCarCard));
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
      <section className="bg-surface-white">
        {/* The picture shows the cars in full: the title sits on the sky and the search below them. */}
        <div className="relative h-[380px] md:h-[460px] lg:h-[540px] overflow-hidden bg-[#3d6fa3]">
          <picture>
            <source media="(max-width: 767px)" srcSet="/images/home-hero-m-480.webp 480w, /images/home-hero-m-828.webp 828w" sizes="100vw" type="image/webp" />
            <source srcSet="/images/home-hero-1024.webp 1024w, /images/home-hero-1600.webp 1600w, /images/home-hero-2200.webp 2200w" sizes="100vw" type="image/webp" />
            <img
              src="/images/home-hero.jpg"
              alt=""
              width={1280}
              height={549}
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-[50%_75%]"
            />
          </picture>
          <div className="absolute inset-x-0 top-0 h-3/5 bg-gradient-to-b from-black/70 via-black/45 to-transparent" aria-hidden="true" />
          <div className="relative px-margin-mobile md:px-margin-desktop pt-lg lg:pt-xl">
            <div className="max-w-container-max mx-auto text-white text-start">
              <p className="text-[16px] leading-6 md:text-[18px] md:leading-7 font-medium mb-1">كارنا... والكار كارنا</p>
              <h1 className="text-[27px] leading-10 sm:text-[32px] sm:leading-[44px] md:text-[36px] md:leading-[50px] font-bold">سيارات وورش في سوريا</h1>
              <p className="mt-1 text-[15px] leading-6 md:text-[17px] md:leading-7 max-w-md">سيارات للبيع والإيجار، وورش صيانة وفحص، في مكان واحد.</p>
            </div>
          </div>
        </div>
        <div className="px-margin-mobile md:px-margin-desktop">
          <form
            onSubmit={searchFromHero}
            className="relative max-w-container-max mx-auto py-sm md:p-md md:-mt-14 md:rounded-xl md:border md:border-border-light bg-surface-white grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-sm md:gap-sm items-end"
          >
            <div className="flex flex-col gap-1 min-w-0">
              <label htmlFor="hero-make" className={FIELD_LABEL}>الماركة</label>
              <select id="hero-make" value={heroMake} onChange={e => { setHeroMake(e.target.value); setHeroModel(''); }} className={FIELD}>
                <option value="">كل الماركات</option>
                {heroMakes.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <label htmlFor="hero-model" className={FIELD_LABEL}>الموديل</label>
              <select id="hero-model" value={heroModel} onChange={e => setHeroModel(e.target.value)} disabled={!heroMake} className={FIELD}>
                <option value="">{heroMake ? 'كل الموديلات' : 'اختر الماركة'}</option>
                {heroModels.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <label htmlFor="hero-city" className={FIELD_LABEL}>المحافظة</label>
              <select id="hero-city" value={heroCity} onChange={e => setHeroCity(e.target.value)} className={FIELD}>
                <option value="">كل المحافظات</option>
                {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
              </select>
            </div>
            <button type="submit" className="min-h-12 rounded-lg bg-primary-container text-on-primary-container text-[17px] font-bold hover:brightness-95 transition">
              ابحث
            </button>
          </form>
        </div>
      </section>

      <section className={`${SECTION} bg-surface-white`}>
        <div className="max-w-container-max mx-auto">
          <SectionHead title="ابحث بالماركة" to="/browse" link="كل السيارات" />
          <div className="grid grid-cols-5 lg:grid-cols-10 gap-xs md:gap-sm">
            {BRANDS.map(b => (
              <Link
                key={b.name}
                to={`/browse?make=${encodeURIComponent(b.name)}`}
                className="flex flex-col items-center justify-center gap-xs py-sm rounded-xl bg-surface-container-low hover:bg-surface-container-high transition-colors min-w-0"
              >
                <img className="w-8 h-8 md:w-10 md:h-10 object-contain brightness-0 dark:invert" alt="" src={b.img} width={40} height={40} loading="lazy" />
                <span className="text-[12px] leading-5 md:text-[14px] text-on-surface">{b.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={`${SECTION} bg-background`}>
        <div className="max-w-container-max mx-auto">
          <SectionHead title="أحدث السيارات المعروضة" to="/browse" link="عرض الكل" />
          {latestError ? (
            <LoadError onRetry={() => setLatestRetry(r => r + 1)} />
          ) : latestCars === null ? (
            <SkeletonGrid count={8} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-sm" />
          ) : latestCars.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-sm">
              {latestCars.map(car => <CarCard key={car.id} car={car} />)}
            </div>
          ) : (
            <div className="flex flex-col items-center bg-surface-white border border-border-light rounded-xl py-xl px-md text-center">
              <h3 className="text-headline-sm font-bold text-text-primary mb-sm">لا توجد سيارات معروضة بعد</h3>
              <Link to="/post-ad" className="inline-flex items-center min-h-11 px-lg rounded-lg bg-primary-container text-on-primary-container text-label-lg font-bold">أضف سيارتك</Link>
            </div>
          )}
        </div>
      </section>

      {/* Only cars whose owners paid for «مستعجل»; no stand-ins when there are none. */}
      {urgentCars.length > 0 && (
        <section className={`${SECTION} bg-surface-white`}>
          <div className="max-w-container-max mx-auto">
            <SectionHead title="سيارات... على السريع" />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-sm">
              {urgentCars.map(car => <CarCard key={car.id} car={car} />)}
            </div>
          </div>
        </section>
      )}

      <section className={`${SECTION} bg-surface-white`}>
        <div className="max-w-container-max mx-auto">
          <SectionHead title="خدمات كارنا" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-sm">
            <div className="sm:col-span-2 lg:row-span-2 flex flex-col rounded-xl p-md lg:p-lg bg-[#101010] dark:bg-surface-container-highest text-white">
              <h3 className="text-[22px] leading-8 lg:text-[26px] lg:leading-10 font-bold">استأجر سيارة</h3>
              <p className="mt-xs text-[15px] leading-7 text-white/80 max-w-md">سيارات من مكاتب تأجير في المحافظات السورية. قارن السعر اليومي والشروط، ثم أرسل طلبك إلى المكتب.</p>
              <div className="mt-md lg:mt-auto lg:pt-md flex flex-wrap items-center gap-x-md gap-y-xs">
                <Link to="/rent" className="inline-flex items-center min-h-11 px-md rounded-lg bg-primary-container text-on-primary-container text-label-lg font-bold hover:brightness-95">سيارات للإيجار</Link>
                <Link to="/rent/expats" className="inline-flex items-center min-h-11 text-label-lg underline underline-offset-4">للمغتربين والزوار</Link>
              </div>
            </div>
            <Link to="/workshops" className={`${TILE} sm:col-span-2`}>
              <Icon name="build" className="text-[24px] text-on-surface mt-0.5 sm:mt-0 sm:mb-sm row-span-2 sm:row-span-1" />
              <h3 className="text-[18px] leading-7 font-bold text-text-primary group-hover:underline underline-offset-4">ورش الصيانة</h3>
              <p className="text-[14px] leading-6 text-on-surface-variant">ابحث عن ورشة حسب المحافظة ونوع الخدمة، واقرأ تقييمات الزبائن.</p>
            </Link>
            <Link to="/inspection" className={TILE}>
              <Icon name="fact_check" className="text-[24px] text-on-surface mt-0.5 sm:mt-0 sm:mb-sm row-span-2 sm:row-span-1" />
              <h3 className="text-[18px] leading-7 font-bold text-text-primary group-hover:underline underline-offset-4">فحص قبل الشراء</h3>
              <p className="text-[14px] leading-6 text-on-surface-variant">اطلب فحص السيارة في ورشة معتمدة قبل أن تدفع.</p>
            </Link>
            <Link to="/post-ad" className={TILE}>
              <Icon name="sell" className="text-[24px] text-on-surface mt-0.5 sm:mt-0 sm:mb-sm row-span-2 sm:row-span-1" />
              <h3 className="text-[18px] leading-7 font-bold text-text-primary group-hover:underline underline-offset-4">بِع سيارتك</h3>
              <p className="text-[14px] leading-6 text-on-surface-variant">أضف الصور والتفاصيل، ويتواصل معك المشتري مباشرة.</p>
            </Link>
          </div>
        </div>
      </section>

      <section className={`${SECTION} bg-background`}>
        <div className="max-w-container-max mx-auto">
          <SectionHead title="تصفح حسب نوع الهيكل" />
          <BodyTypeGrid />
          {/* P2-02: home_banner slot («أعلن هنا» when no campaign) */}
          <AdSlot placement="home_banner" className="mt-lg md:mt-xl" />
        </div>
      </section>

      {topWorkshops && topWorkshops.length > 0 && (
      <section className={`${SECTION} bg-surface-white`}>
        <div className="max-w-container-max mx-auto">
          <SectionHead title="أبرز ورشات الصيانة" to="/workshops" link="كل الورشات" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-sm">
            {topWorkshops.map(w => {
              const r = workshopRating(w);
              return (
                <Link key={w.id} to={`/workshop/${w.id}`} className="min-w-0 bg-surface-white border border-border-light rounded-xl p-3 md:p-sm flex items-center gap-sm hover:border-outline transition-colors">
                  <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
                    {w.image ? (
                      <img className="w-full h-full object-cover" src={w.image} alt={w.name} loading="lazy" />
                    ) : (
                      <Icon name="home_repair_service" className="text-[28px] text-tertiary" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <h3 className="text-[17px] leading-7 font-bold text-text-primary truncate">{w.name}</h3>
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

      <section className={`${SECTION} bg-background`}>
        <div className="max-w-container-max mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-sm">
          <div>
            <h2 className={H2}>عندك ورشة؟</h2>
            <p className="mt-1 text-[15px] leading-6 text-on-surface-variant">سجّلها في كارنا ليجدها أصحاب السيارات في محافظتك.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
            <Link to="/workshop-registration" className="inline-flex items-center min-h-11 px-md rounded-lg border border-outline text-on-surface text-label-lg font-bold hover:bg-surface-container-high">سجّل ورشتك</Link>
            <Link to="/plans" className="inline-flex items-center min-h-11 text-label-lg text-on-surface underline underline-offset-4">باقات الاشتراك</Link>
          </div>
        </div>
      </section>
    </>
  );
}
