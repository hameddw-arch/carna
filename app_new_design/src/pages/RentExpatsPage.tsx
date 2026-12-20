import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { FeaturedOffices } from '../components/RentalAdSlots';
import { fetchAirportOffices, SERVICE_LABELS } from '../lib/queries/rentals';

type Office = Awaited<ReturnType<typeof fetchAirportOffices>>[number];

const STEPS: [string, string, string][] = [
  ['search', 'اختر السيارة', 'قارن الأسعار اليومية بين المكاتب في المحافظة التي ستصل إليها.'],
  ['chat', 'تواصل مع المكتب', 'أرسل موعد وصولك ورقم رحلتك للمكتب قبل السفر.'],
  ['directions_car', 'استلم من المطار', 'المكتب يسلّمك السيارة عند وصولك إلى مطار دمشق أو حلب.'],
];

export default function RentExpatsPage() {
  const [offices, setOffices] = useState<Office[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    setOffices(null);
    fetchAirportOffices()
      .then(o => { if (alive) setOffices(o); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [attempt]);

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO
        title="تأجير سيارات للمغتربين القادمين إلى سوريا - كارنا"
        description="احجز سيارتك قبل وصولك إلى سوريا واستلمها من مطار دمشق أو حلب. مكاتب تأجير بأسعار بالليرة السورية."
        url="/rent/expats"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: 'للمغتربين' }]} />

      <section className="mb-xl">
        <h1 className="font-headline-lg text-headline-lg mb-xs">زيارتك لسوريا تبدأ بسيارة جاهزة</h1>
        <p className="font-body-md text-body-md text-text-muted dark:text-on-surface-variant mb-md max-w-2xl">
          رتّب سيارتك قبل السفر مع مكاتب تقدّم الاستقبال من المطار. كل الأسعار بالليرة السورية ويتم الاتفاق عليها مع المكتب مباشرة.
        </p>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-sm">
          {STEPS.map(([icon, title, text], i) => (
            <li key={title} className="bg-surface-white border border-border-light rounded-xl p-md flex gap-sm">
              <span className="w-10 h-10 rounded-full bg-accent-yellow text-black font-bold flex items-center justify-center shrink-0" aria-hidden="true">{i + 1}</span>
              <div>
                <p className="font-bold flex items-center gap-xs"><Icon name={icon} className="text-[18px]" /> {title}</p>
                <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <FeaturedOffices placement="expats_featured" className="mb-xl" />

      <section>
        <h2 className="font-headline-md text-headline-md mb-sm">مكاتب تستقبلك من المطار</h2>
        {error ? (
          <LoadError onRetry={() => setAttempt(a => a + 1)} />
        ) : offices === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 bg-surface-container rounded-xl animate-pulse" />)}
          </div>
        ) : offices.length === 0 ? (
          <div className="bg-surface-white border border-border-light rounded-xl p-lg text-center">
            <p className="font-body-md text-body-md mb-sm">لا توجد مكاتب تقدّم خدمة المطار حالياً.</p>
            <Link to="/rent" className="inline-flex items-center min-h-11 px-lg rounded-lg bg-accent-yellow text-black font-bold">تصفح كل السيارات</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            {offices.map(o => (
              <li key={o.id}>
                <Link to={`/rent/office/${o.slug}`} className="block bg-surface-white border border-border-light rounded-xl p-md hover:border-accent-yellow">
                  <p className="font-bold flex items-center gap-xs mb-xs">
                    {o.name}
                    {o.verified && <Icon name="verified" className="text-accent-yellow text-[18px]" label="مكتب موثّق" />}
                    <span className="ms-auto font-body-sm text-body-sm font-normal text-text-muted dark:text-on-surface-variant flex items-center gap-0.5">
                      <Icon name="location_on" className="text-[16px]" />{o.governorate}
                    </span>
                  </p>
                  <ul className="space-y-0.5">
                    {o.services.map(s => (
                      <li key={s.service} className="font-body-sm text-body-sm flex items-start gap-xs">
                        <Icon name="check_circle" className="text-accent-yellow text-[16px] mt-0.5" />
                        <span>{SERVICE_LABELS[s.service]}{s.price_note ? ` — ${s.price_note}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
