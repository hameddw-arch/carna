import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CarCard from '../components/CarCard';
import { toCarCard, type CarCardData } from '../lib/listingMapper';
import { fetchListings, fetchGovernorates, fetchDistinctMakes, fetchDistinctModels } from '../lib/queries/index';
import CarFilters from '../components/CarFilters';
import BodyTypeGrid from '../components/BodyTypeGrid';
import { paramsFromFilters } from '../lib/listingSearch';
import { usePageView } from '../hooks/useAnalytics';
import SEO from '../components/SEO';
import { organizationSchema, websiteSchema } from '../lib/schemas';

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
  const [urgentCars, setUrgentCars] = useState<CarCardData[]>([]);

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

    Promise.all([
      fetchListings({ pageSize: 12 }),
      fetchListings({ tag: 'عاجل', pageSize: 4 }),
    ]).then(([latest, urgent]) => {
      const mapped = latest.rows.map(toCarCard);
      setLatestCars(mapped);
      const urgentMapped = urgent.rows.map(toCarCard);
      setUrgentCars(urgentMapped.length ? urgentMapped : mapped.slice(0, 4));
    }).catch(err => { console.error(err); setLatestCars([]); });
  }, []);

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
        description="منصة كارنا للسيارات - ابحث عن السيارات المستعملة والجديدة من أفضل البائعين والموزعين في سوريا. اكتشف آلاف الإعلانات مع صور عالية الجودة وتفاصيل دقيقة."
        image="/carna-logo.svg"
        url="/"
        type="website"
        jsonLd={[organizationSchema(), websiteSchema()]}
      />
      <section 
        className="relative py-24 px-margin-mobile md:px-margin-desktop overflow-hidden bg-surface-container-low"
        style={{
          backgroundImage: 'url("/images/hero-bg.png")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
      >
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
              <select id="hero-make" value={heroMake} onChange={e => { setHeroMake(e.target.value); setHeroModel(''); }} className="border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow dark:bg-surface dark:text-on-surface">
                <option value="">كل الماركات</option>
                {heroMakes.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-xs text-start">
              <label htmlFor="hero-model" className="font-label-sm text-label-sm text-text-muted">الموديل</label>
              <select id="hero-model" value={heroModel} onChange={e => setHeroModel(e.target.value)} disabled={!heroMake} className="border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow disabled:opacity-50 dark:bg-surface dark:text-on-surface">
                <option value="">{heroMake ? 'كل الموديلات' : 'اختر الماركة أولاً'}</option>
                {heroModels.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-xs text-start">
              <label htmlFor="hero-city" className="font-label-sm text-label-sm text-text-muted">المحافظة</label>
              <select id="hero-city" value={heroCity} onChange={e => setHeroCity(e.target.value)} className="border-border-light rounded-lg font-body-md text-body-md w-full focus:ring-accent-yellow focus:border-accent-yellow dark:bg-surface dark:text-on-surface">
                <option value="">كل المحافظات</option>
                {dbGovernorates.map(gov => <option key={gov} value={gov}>{gov}</option>)}
              </select>
            </div>
            <button type="submit" className="bg-accent-yellow text-text-primary h-[42px] rounded-lg font-headline-sm text-headline-sm hover:brightness-95 transition-all">
              ابحث
            </button>
          </form>
        </div>
      </section>

      <section className="py-xl px-margin-desktop bg-surface-white dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-end mb-lg">
            <div>
              <div className="font-label-lg text-label-lg text-primary dark:text-yellow-400 mb-1">ابحث بالماركة</div>
              <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">كل الماركات، مكان واحد</h2>
            </div>
            <Link
              to="/browse"
              className="flex items-center gap-1 font-label-lg text-label-lg text-text-muted dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors">
              كل الماركات <span className="material-symbols-outlined text-[16px] rtl:rotate-180">chevron_right</span>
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
            <Link className="text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/browse">عرض الكل</Link>
          </div>
          <div className="flex flex-col md:flex-row gap-lg">
            <aside className="w-full md:w-1/4 flex flex-col gap-sm">
              <CarFilters governorates={dbGovernorates} />
            </aside>
            <main className="w-full md:w-3/4">
              {latestCars === null ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-md" aria-busy="true">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="h-72 rounded-xl bg-surface-white dark:bg-surface border border-border-light animate-pulse" />
                  ))}
                </div>
              ) : latestCars.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-md">
                  {latestCars.map(car => (
                    <CarCard key={car.id} car={car} urgent={car.tags.includes('عاجل')} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center bg-surface-white dark:bg-surface border border-border-light rounded-lg py-xl px-md h-full">
                  <span className="material-symbols-outlined text-[64px] text-text-muted dark:text-on-surface-variant opacity-50 mb-sm">directions_car</span>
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

      <section className="py-xl px-margin-desktop bg-surface-white dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-center mb-lg">
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">سيارات... على السريع</h2>
            <Link className="text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/browse">عرض الكل</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-md">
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
              <span className="material-symbols-outlined text-[24px]">verified_user</span>
              <p className="font-body-md text-body-md font-medium">سوق آمن وموثوق: جميع السيارات المستعجلة تخضع للفحص المبدئي</p>
            </div>
            <button className="bg-secondary dark:bg-blue-600 text-on-secondary dark:text-white px-sm py-1 rounded-lg font-label-lg text-label-lg hover:bg-secondary/90 dark:hover:bg-blue-700 transition-all">اعرف المزيد</button>
          </div>
        </div>
      </section>

      {/* Sponsorship Banner */}
      <section className="py-lg px-margin-desktop">
        <div className="max-w-container-max mx-auto">
          <div className="w-full h-32 md:h-48 bg-surface-container-highest dark:bg-surface rounded-xl flex items-center justify-between px-lg overflow-hidden relative border border-border-light dark:border-border-light shadow-sm">
            <div className="z-10 text-right">
              <h3 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-xs">إعلانك هنا يراه آلاف المهتمين</h3>
              <p className="font-body-md text-body-md text-tertiary dark:text-on-surface-variant">روّج لورشتك أو قطع غيارك بأقل التكاليف.</p>
            </div>
            <div className="hidden md:flex flex-col items-center justify-center bg-accent-yellow px-xl py-md transform rotate-12 -ml-20">
              <span className="font-headline-lg text-headline-lg font-black text-on-primary-container">AD SPACE</span>
            </div>
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary via-transparent to-transparent"></div>
          </div>
        </div>
      </section>

      <section className="py-xl px-margin-desktop bg-surface-container-low dark:bg-background">
        <div className="max-w-container-max mx-auto">
          <div className="flex justify-between items-center mb-lg">
            <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface">أبرز ورشات الصيانة</h2>
            <Link className="text-secondary dark:text-blue-400 font-label-lg text-label-lg hover:underline" to="/workshops">استكشف الورشات</Link>
          </div>
          <div className="flex gap-md overflow-x-auto pb-sm no-scrollbar">
            <div className="min-w-[300px] bg-surface-white dark:bg-surface border border-border-light dark:border-border-light rounded-lg p-sm flex items-center gap-sm hover:border-verification-blue dark:hover:border-blue-400 transition-all">
              <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
                <img className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDVVQkJJxTeMD1sbzbo4RghEqYS_PRNSnaTUDUaYogrnzkSH--C6yosPeO5lz442Um10NKrlXpH8kGa3YbF3EmBk2-3gqTWhdulXQzi9BnbIf7zrk8jeAujCGzQyB5AptccKpOd9knZ9wy4GR3k63iMlCqYlNinsyRKlRqd8SNr-qPICdxcvtvNpV5kuefNnkn6i35VLqe_Vv36-CVOYoWWi2Zg4alU4T0za1CUa1y4SzWPl58dJ84LsYJwP-A5PiBCdnZM8LTGs9mI" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <h4 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface">مركز التميز</h4>
                  <span className="material-symbols-outlined text-verification-blue dark:text-blue-400 text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                </div>
                <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-xs">صيانة المحركات والبرمجة</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-accent-yellow">
                    <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                    <span className="font-label-sm text-label-sm text-text-primary dark:text-on-surface mr-1">4.8</span>
                  </div>
                  <button className="text-secondary dark:text-blue-400 font-label-sm text-label-sm border border-secondary dark:border-blue-400 rounded px-2 py-0.5 hover:bg-secondary dark:hover:bg-blue-900 hover:text-white transition-all">عرض الخدمات</button>
                </div>
              </div>
            </div>
            {/* Workshop 2 */}
            <div className="min-w-[300px] bg-surface-white dark:bg-surface border border-border-light dark:border-border-light rounded-lg p-sm flex items-center gap-sm hover:border-verification-blue dark:hover:border-blue-400 transition-all">
              <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
                <img className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDYOhTTNVnEYR1jcyoaLhoMDCBAgwEfoAim2n677F6K-abIKwkqtlVHr2JPfwqYZ8fZIZGzPAdp6KUp5WfJwsrBAVTiIhVzbOQ_mghrNkmUkyn4kqc_qNyZkn-1CBCb_sEbkSEupakG1uI25WrRPboOUE7pT4DMj-Frgysa9WTRlHGwaNidP2kojM4io7WrIkA7k5UYNkkzsiYDx0xqivil9JQjZjOsv7I2FXqAO6Ty4g6xxQHKfTymg5kaIr9xI-VOYC7LANEIM0Hb" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <h4 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface">ورشة المحترف</h4>
                  <span className="material-symbols-outlined text-verification-blue dark:text-blue-400 text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                </div>
                <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-xs">كهرباء وتكييف سيارات</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-accent-yellow">
                    <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                    <span className="font-label-sm text-label-sm text-text-primary dark:text-on-surface mr-1">4.9</span>
                  </div>
                  <button className="text-secondary dark:text-blue-400 font-label-sm text-label-sm border border-secondary dark:border-blue-400 rounded px-2 py-0.5 hover:bg-secondary dark:hover:bg-blue-900 hover:text-white transition-all">عرض الخدمات</button>
                </div>
              </div>
            </div>
            {/* Workshop 3 */}
            <div className="min-w-[300px] bg-surface-white dark:bg-surface border border-border-light dark:border-border-light rounded-lg p-sm flex items-center gap-sm hover:border-verification-blue dark:hover:border-blue-400 transition-all">
              <div className="w-16 h-16 rounded-lg bg-surface-container dark:bg-surface-white flex items-center justify-center overflow-hidden flex-shrink-0">
                <img className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuB9dc2AUftFJspg3YT0WlNALirbst_mtIeT67VLNAWjYBz-Jf1_rZTSSzprHHIzJj-cmBWItNS0u6mpMfIdIkWClvPDvdlsSdckKmDqft6jRRKQfLRhnBKq1fTu-CIDsyNizsBfmt4ORqoqpAnsEpekLFZRUJK1R2i-sYVPyuPuXjpUZWShEzWbFFb51zkd3YlXisxF_v1KlRWG7Qh5np7Vu9FdVhpcPSRR4zh-RPvQfluAr1_YCw84_hCCD5HB3uNQXCKOmTa7ib_N" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <h4 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface">الأمانة للأصباغ</h4>
                  <span className="material-symbols-outlined text-verification-blue dark:text-blue-400 text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                </div>
                <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mb-xs">حدادة وصبغ حراري</p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-accent-yellow">
                    <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                    <span className="font-label-sm text-label-sm text-text-primary dark:text-on-surface mr-1">4.5</span>
                  </div>
                  <button className="text-secondary dark:text-blue-400 font-label-sm text-label-sm border border-secondary dark:border-blue-400 rounded px-2 py-0.5 hover:bg-secondary dark:hover:bg-blue-900 hover:text-white transition-all">عرض الخدمات</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-xl px-margin-desktop bg-surface-container-low dark:bg-background">
        <div className="max-w-container-max mx-auto text-center">
          <h2 className="font-headline-md text-headline-md text-text-primary dark:text-on-surface mb-md">باقات اشتراك الورشات والمعارض</h2>
          <p className="font-body-lg text-body-lg text-text-muted dark:text-on-surface-variant mb-xl max-w-2xl mx-auto">انضم إلى أكبر منصة سيارات في المنطقة وعزز مبيعاتك وأعمالك عبر باقاتنا الاحترافية</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-lg max-w-5xl mx-auto">
            <div className="bg-surface-white dark:bg-surface border border-border-light dark:border-border-light rounded-xl p-lg flex flex-col items-center hover:border-text-muted dark:hover:border-border-light transition-all">
              <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-xs">باقة مجانية</h3>
              <div className="text-display-lg font-display-lg text-text-primary dark:text-on-surface mb-md">$0 <span className="text-body-sm font-body-sm text-text-muted dark:text-on-surface-variant">/شهرياً</span></div>
              <ul className="text-right w-full space-y-sm mb-lg">
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> 3 إعلانات سيارات</li>
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> ملف ورشة أساسي</li>
                <li className="flex items-center gap-xs font-body-md text-body-md opacity-40 dark:text-on-surface-variant"><span className="material-symbols-outlined">close</span> ترويج الإعلانات</li>
              </ul>
              <button className="mt-auto w-full border border-border-light dark:border-border-light dark:text-on-surface py-xs rounded-lg font-label-lg text-label-lg hover:bg-surface-container dark:hover:bg-surface transition-all">ابدأ الآن</button>
            </div>
            <div className="bg-surface-white dark:bg-surface border-2 border-secondary dark:border-blue-600 rounded-xl p-lg flex flex-col items-center relative overflow-hidden scale-105 shadow-md">
              <div className="absolute top-4 left-[-35px] bg-secondary dark:bg-blue-600 text-white py-1 px-10 -rotate-45 font-label-sm text-label-sm">رائجة</div>
              <h3 className="font-headline-sm text-headline-sm text-secondary dark:text-blue-400 mb-xs">باقة متوسطة</h3>
              <div className="text-display-lg font-display-lg text-text-primary dark:text-on-surface mb-md">$49 <span className="text-body-sm font-body-sm text-text-muted dark:text-on-surface-variant">/شهرياً</span></div>
              <ul className="text-right w-full space-y-sm mb-lg">
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> 15 إعلان سيارة</li>
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> ملف ورشة موثق</li>
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> 3 إعلانات مميزة</li>
              </ul>
              <button className="mt-auto w-full bg-secondary dark:bg-blue-600 text-on-secondary dark:text-white py-xs rounded-lg font-label-lg text-label-lg hover:brightness-110 dark:hover:brightness-125 transition-all">اختر الباقة</button>
            </div>
            <div className="bg-surface-white dark:bg-surface border-2 border-accent-yellow dark:border-yellow-500 rounded-xl p-lg flex flex-col items-center hover:shadow-lg dark:hover:shadow-lg dark:shadow-yellow-500/20 transition-all">
              <div className="bg-accent-yellow dark:bg-yellow-500 text-text-primary dark:text-black px-3 py-1 rounded-full font-label-sm text-label-sm mb-sm">الأكثر طلباً</div>
              <h3 className="font-headline-sm text-headline-sm text-primary dark:text-yellow-400 mb-xs font-bold">باقة مميزة</h3>
              <div className="text-display-lg font-display-lg text-text-primary dark:text-on-surface mb-md">$99 <span className="text-body-sm font-body-sm text-text-muted dark:text-on-surface-variant">/شهرياً</span></div>
              <ul className="text-right w-full space-y-sm mb-lg">
                <li className="flex items-center gap-xs font-body-md text-body-md font-bold dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> إعلانات غير محدودة</li>
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> إدارة كاملة للمخزون</li>
                <li className="flex items-center gap-xs font-body-md text-body-md dark:text-on-surface"><span className="material-symbols-outlined text-verification-blue dark:text-blue-400">check</span> ترويج VIP دائم</li>
              </ul>
              <button className="mt-auto w-full bg-accent-yellow dark:bg-yellow-500 text-text-primary dark:text-black py-xs rounded-lg font-label-lg text-label-lg hover:brightness-95 dark:hover:brightness-110 transition-all">تواصل للمزيد</button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
