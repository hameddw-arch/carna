import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import Breadcrumb from '../components/Breadcrumb';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import { FeaturedOffices } from '../components/RentalAdSlots';
import { BTN_PRIMARY, CARD, H1, H2, LEAD, PAGE } from '../components/ui/styles';
import { fetchAirportOffices, SERVICE_LABELS } from '../lib/queries/rentals';

type Office = Awaited<ReturnType<typeof fetchAirportOffices>>[number];

const STEPS: [string, string][] = [
  ['اختر السيارة', 'قارن الأسعار اليومية بين المكاتب في المحافظة التي ستصل إليها.'],
  ['تواصل مع المكتب', 'أرسل موعد وصولك ورقم رحلتك للمكتب قبل السفر.'],
  ['استلم من المطار', 'المكتب يسلّمك السيارة عند وصولك إلى مطار دمشق أو حلب.'],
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
    <div className={PAGE}>
      <SEO
        title="تأجير سيارات للمغتربين القادمين إلى سوريا - كارنا"
        description="احجز سيارتك قبل وصولك إلى سوريا واستلمها من مطار دمشق أو حلب. مكاتب تأجير بأسعار بالليرة السورية."
        url="/rent/expats"
      />
      <Breadcrumb items={[{ label: 'الرئيسية', href: '/' }, { label: 'تأجير السيارات', href: '/rent' }, { label: 'للمغتربين' }]} className="mb-sm" />

      <section className="mb-xl">
        <h1 className={`${H1} mb-xs`}>زيارتك لسوريا تبدأ بسيارة جاهزة</h1>
        <p className={`${LEAD} mb-lg`}>
          رتّب سيارتك قبل السفر مع مكاتب تقدّم الاستقبال من المطار. كل الأسعار بالليرة السورية ويتم الاتفاق عليها مع المكتب مباشرة.
        </p>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-md md:gap-lg border-t border-border-light pt-md">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-sm">
              <span className="text-[28px] leading-9 font-bold text-text-primary tabular-nums shrink-0 w-7" aria-hidden="true">{i + 1}</span>
              <div>
                <p className="text-[17px] leading-9 font-bold text-text-primary">{title}</p>
                <p className="text-[15px] leading-7 text-on-surface-variant">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <FeaturedOffices placement="expats_featured" className="mb-xl" />

      <section>
        <h2 className={`${H2} mb-sm`}>مكاتب تستقبلك من المطار</h2>
        {error ? (
          <LoadError onRetry={() => setAttempt(a => a + 1)} />
        ) : offices === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 bg-surface-container rounded-xl animate-pulse" />)}
          </div>
        ) : offices.length === 0 ? (
          <div className={`${CARD} p-md md:p-lg`}>
            <p className="font-body-md text-body-md mb-sm">لا توجد مكاتب تقدّم خدمة المطار حالياً.</p>
            <Link to="/rent" className={BTN_PRIMARY}>تصفح كل السيارات</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            {offices.map(o => (
              <li key={o.id}>
                <Link to={`/rent/office/${o.slug}`} className={`${CARD} block h-full p-sm md:p-md hover:border-outline`}>
                  <p className="text-[17px] leading-7 font-bold text-text-primary flex items-center gap-xs mb-xs">
                    {o.name}
                    {o.verified && <Icon name="verified" className="text-primary text-[18px]" label="مكتب موثّق" />}
                    <span className="ms-auto shrink-0 text-[14px] leading-6 font-normal text-on-surface-variant">
                      {o.governorate}
                    </span>
                  </p>
                  <ul className="space-y-0.5">
                    {o.services.map(s => (
                      <li key={s.service} className="text-[15px] leading-7 text-on-surface-variant flex items-start gap-xs">
                        <Icon name="check" className="text-primary text-[18px] mt-1" />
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
