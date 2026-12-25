import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import Icon from '../components/Icon';
import LoadError from '../components/ui/LoadError';
import PlansTable from '../components/plans/PlansTable';
import RentalCarForm from '../components/rentals/RentalCarForm';
import OfficeServicesEditor from '../components/rentals/OfficeServicesEditor';
import RentalAdsPanel from '../components/rentals/RentalAdsPanel';
import { STATUS_INFO } from '../components/rentals/rentalLabels';
import { useAuth } from '../contexts/AuthContext';
import { purchasePlan, InsufficientFundsError, type Plan } from '../lib/queries/index';
import {
  fetchMyRentalOffice, fetchOfficeCars, fetchOfficeServices, fetchOfficeRequests, fetchOfficeSubscription, fetchOfficeMaxCars,
  updateRentalCar, setRentalRequestStatus, rentalErrorMessage, type RentalOffice, type RentalCar, type OfficeServiceRow, type RentalRequestRow,
} from '../lib/queries/rentals';
import { formatNumber, formatSyp, COUNT, formatCount } from '../lib/format';
import { getOptimizedImageUrl } from '../lib/imageUrl';
import { toLocalPhone, whatsappLink } from '../lib/phone';

type Tab = 'cars' | 'requests' | 'services' | 'ads' | 'plan';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'cars', label: 'السيارات', icon: 'directions_car' },
  { id: 'requests', label: 'الطلبات', icon: 'receipt_long' },
  { id: 'services', label: 'الخدمات', icon: 'handyman' },
  { id: 'ads', label: 'الإعلانات', icon: 'campaign' },
  { id: 'plan', label: 'الباقة', icon: 'workspace_premium' },
];
const REQUEST_STATUS: Record<RentalRequestRow['status'], string> = {
  sent: 'جديد', confirmed: 'مؤكد', cancelled: 'ملغى', completed: 'مكتمل',
};

interface Data {
  office: RentalOffice;
  cars: RentalCar[];
  services: OfficeServiceRow[];
  requests: RentalRequestRow[];
  maxCars: number | null;
  planName: string | null;
  planEnds: string | null;
  planId: string | null;
}

/** P3-02: the office owner's dashboard. Limits and prices are enforced by the database; this page only shows them. */
export default function RentalDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const t = params.get('tab');
    return TABS.some(x => x.id === t) ? (t as Tab) : 'cars';
  });
  // At 375px the tab row scrolls sideways; keep the chosen tab (e.g. ?tab=ads) in view without moving the page.
  const tabsRef = useRef<HTMLDivElement>(null);
  const loaded = !!data;
  useEffect(() => {
    const list = tabsRef.current;
    const el = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !el) return;
    const l = list.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.left < l.left || r.right > l.right) list.scrollLeft += r.left < l.left ? r.left - l.left : r.right - l.right;
  }, [tab, loaded]);
  const [editing, setEditing] = useState<RentalCar | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoadError(false);
    try {
      const office = await fetchMyRentalOffice(user.id);
      if (!office) { setData(null); return; }
      const [cars, services, sub, maxCars] = await Promise.all([
        fetchOfficeCars(office.id, true),
        fetchOfficeServices(office.id),
        fetchOfficeSubscription(office.id),
        fetchOfficeMaxCars(office.id),
      ]);
      const requests = await fetchOfficeRequests(cars.map(c => c.id));
      setData({ office, cars, services, requests, maxCars, planName: sub?.plan?.name_ar ?? null, planEnds: sub?.ends_at ?? null, planId: sub?.plan_id ?? null });
    } catch (err) {
      console.error('rental dashboard load failed:', err);
      setLoadError(true);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const activeCount = useMemo(() => data?.cars.filter(c => c.is_active).length ?? 0, [data]);
  const newRequests = useMemo(() => data?.requests.filter(r => r.status === 'sent').length ?? 0, [data]);

  if (loadError) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg"><LoadError onRetry={load} /></div>;
  if (data === undefined) return <div className="max-w-container-max mx-auto px-margin-mobile py-lg" aria-busy="true"><div className="h-96 bg-surface-container rounded-xl animate-pulse" /></div>;
  if (data === null) return <Navigate to="/rent/register" replace />;

  const { office, cars, services, requests, maxCars } = data;
  const atLimit = maxCars !== null && activeCount >= maxCars;
  const carTitle = (id: string) => { const c = cars.find(x => x.id === id); return c ? `${c.make} ${c.model}` : '—'; };

  async function changeRequest(r: RentalRequestRow, status: 'confirmed' | 'cancelled' | 'completed') {
    if (status === 'cancelled' && !window.confirm('إلغاء هذا الطلب؟ سيصل إشعار للزبون.')) return;
    setBusyId(r.id);
    setNotice(null);
    try {
      await setRentalRequestStatus(r.id, status);
      setData(d => d && { ...d, requests: d.requests.map(x => x.id === r.id ? { ...x, status } : x) });
    } catch (err) {
      setNotice(rentalErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(car: RentalCar) {
    setBusyId(car.id);
    setNotice(null);
    try {
      await updateRentalCar(car.id, { is_active: !car.is_active });
      setData(d => d && { ...d, cars: d.cars.map(c => c.id === car.id ? { ...c, is_active: !c.is_active } : c) });
    } catch (err) {
      const m = (err as { message?: string })?.message ?? '';
      const max = /MAX_CARS:(\d+)/.exec(m);
      setNotice(max ? `لا يمكن تفعيل السيارة: باقتك تسمح بـ ${max[1]} سيارات نشطة.` : 'تعذّر تغيير حالة السيارة.');
    } finally {
      setBusyId(null);
    }
  }

  async function buy(plan: Plan) {
    if (office.status !== 'approved') {
      alert('يمكنك الاشتراك بباقة بعد موافقة فريق كارنا على المكتب.');
      return;
    }
    // Price shown for confirmation only; the server charges the price stored in `plans`.
    if (!window.confirm(`هل أنت متأكد من خصم ${formatSyp(plan.price_syp)} من محفظتك للاشتراك بباقة ${plan.name_ar}؟`)) return;
    setBuying(true);
    try {
      await purchasePlan(plan.id, 'rental_office', office.id);
      await load();
      alert('تم الاشتراك بالباقة بنجاح!');
    } catch (err) {
      if (err instanceof InsufficientFundsError) {
        const missing = err.shortfall ? ` (ينقصك ${formatSyp(err.shortfall)})` : '';
        if (window.confirm(`رصيدك الحالي غير كافٍ${missing}. هل تريد الانتقال لصفحة المحفظة لشحن الرصيد؟`)) {
          navigate(err.shortfall ? `/wallet?amount=${Math.ceil(err.shortfall)}` : '/wallet');
        }
      } else if (String((err as { message?: string })?.message ?? '').includes('OFFICE_NOT_APPROVED')) {
        alert('يمكنك الاشتراك بباقة بعد موافقة فريق كارنا على المكتب.');
      } else {
        console.error(err);
        alert('حدث خطأ أثناء الشراء');
      }
    } finally {
      setBuying(false);
    }
  }

  const stat = (label: string, value: string, icon: string) => (
    <div className="bg-surface-white border border-border-light rounded-xl p-md">
      <Icon name={icon} className="text-primary" />
      <p className="font-headline-md text-headline-md mt-xs">{value}</p>
      <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{label}</p>
    </div>
  );

  return (
    <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-lg">
      <SEO title="لوحة مكتب التأجير - كارنا" description="إدارة سيارات مكتب التأجير وطلبات العملاء." url="/rent/dashboard" />

      <header className="flex flex-wrap items-center justify-between gap-sm mb-md">
        <div>
          <h1 className="font-headline-lg text-headline-lg flex items-center gap-xs flex-wrap">
            {office.name}
            {office.verified && <Icon name="verified" className="text-primary" label="مكتب موثّق" />}
          </h1>
          <span className={`inline-block mt-xs px-sm py-0.5 rounded-full font-body-sm text-body-sm font-bold ${STATUS_INFO[office.status].cls}`}>{STATUS_INFO[office.status].label}</span>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Link to="/rent/register" className="min-h-11 px-md inline-flex items-center gap-xs rounded-lg border border-border-light font-bold"><Icon name="edit" /> بيانات المكتب</Link>
          {office.status === 'approved' && <Link to={`/rent/office/${office.slug}`} className="min-h-11 px-md inline-flex items-center gap-xs rounded-lg border border-border-light font-bold"><Icon name="open_in_new" /> صفحة المكتب</Link>}
        </div>
      </header>

      {office.status !== 'approved' && (
        <p role="status" className="mb-md p-sm rounded-lg bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200 font-body-sm text-body-sm">
          {office.status === 'pending'
            ? (office.reject_reason ? `لم تتم الموافقة: ${office.reject_reason}` : 'المكتب قيد المراجعة. السيارات التي تضيفها ستظهر للزوار بعد الموافقة.')
            : 'المكتب موقوف ولا يظهر للزوار.'}
        </p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-sm mb-md">
        {stat('سيارات نشطة', maxCars === null ? formatNumber(activeCount) : `${formatNumber(activeCount)} / ${formatNumber(maxCars)}`, 'directions_car')}
        {stat('كل السيارات', formatNumber(cars.length), 'list_alt')}
        {stat('طلبات جديدة', formatNumber(newRequests), 'pending_actions')}
        {stat('الباقة', data.planName ?? 'مجانية', 'workspace_premium')}
      </div>

      <div ref={tabsRef} role="tablist" aria-label="أقسام اللوحة" className="flex gap-xs overflow-x-auto mb-md border-b border-border-light">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`min-h-11 px-md inline-flex items-center gap-xs whitespace-nowrap border-b-2 font-bold ${tab === t.id ? 'border-accent-yellow' : 'border-transparent text-text-muted dark:text-on-surface-variant'}`}>
            <Icon name={t.icon} className="text-[20px]" /> {t.label}
          </button>
        ))}
      </div>

      {notice && <p role="alert" className="mb-md p-sm rounded-lg bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200 font-body-sm text-body-sm">{notice}</p>}

      {tab === 'cars' && (
        <section className="space-y-md" aria-label="السيارات">
          {editing ? (
            <RentalCarForm
              key={editing === 'new' ? 'new' : editing.id}
              officeId={office.id}
              car={editing === 'new' ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={saved => {
                setData(d => d && { ...d, cars: d.cars.some(c => c.id === saved.id) ? d.cars.map(c => c.id === saved.id ? saved : c) : [saved, ...d.cars] });
                setEditing(null);
              }}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-sm">
                <button onClick={() => setEditing('new')} disabled={atLimit} className="min-h-11 px-lg inline-flex items-center gap-xs rounded-lg bg-accent-yellow text-black font-bold disabled:opacity-50">
                  <Icon name="add" /> إضافة سيارة
                </button>
                {atLimit && (
                  <p className="font-body-sm text-body-sm">
                    وصلت إلى حد باقتك ({formatNumber(maxCars ?? 0)} سيارات نشطة).{' '}
                    <button className="underline font-bold min-h-11" onClick={() => setTab('plan')}>رقِّ باقتك</button>
                  </p>
                )}
              </div>
              {cars.length === 0 ? (
                <p className="bg-surface-white border border-border-light rounded-xl p-lg text-center text-text-muted dark:text-on-surface-variant">لم تضف أي سيارة بعد.</p>
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-sm">
                  {cars.map(car => (
                    <li key={car.id} className={`bg-surface-white border border-border-light rounded-xl p-sm flex gap-sm ${car.is_active ? '' : 'opacity-70'}`}>
                      <div className="w-24 h-20 rounded-lg bg-surface-container overflow-hidden shrink-0 flex items-center justify-center">
                        {car.images[0] ? <img src={getOptimizedImageUrl(car.images[0].url, 300)} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Icon name="directions_car" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold truncate">{car.make} {car.model} {car.year ?? ''}</p>
                        <p className="font-body-sm text-body-sm">{formatSyp(car.price_day)} / يوم</p>
                        <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">{car.is_active ? 'معروضة' : 'متوقفة'} · {formatCount(car.images.length, COUNT.photo)}</p>
                        <div className="flex flex-wrap gap-xs mt-xs">
                          <button onClick={() => setEditing(car)} className="min-h-11 px-sm inline-flex items-center gap-0.5 rounded-lg border border-border-light font-body-sm text-body-sm font-bold"><Icon name="edit" className="text-[18px]" /> تعديل</button>
                          <button onClick={() => toggleActive(car)} disabled={busyId === car.id} aria-pressed={car.is_active}
                            className="min-h-11 px-sm inline-flex items-center gap-0.5 rounded-lg border border-border-light font-body-sm text-body-sm font-bold disabled:opacity-60">
                            <Icon name={car.is_active ? 'toggle_on' : 'toggle_off'} className="text-[18px]" /> {car.is_active ? 'إيقاف' : 'تفعيل'}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'requests' && (
        <section aria-label="الطلبات" className="space-y-sm">
          {requests.length === 0 ? (
            <p className="bg-surface-white border border-border-light rounded-xl p-lg text-center text-text-muted dark:text-on-surface-variant">لا توجد طلبات بعد.</p>
          ) : requests.map(r => (
            <article key={r.id} className="bg-surface-white border border-border-light rounded-xl p-md">
              <div className="flex flex-wrap justify-between gap-xs">
                <p className="font-bold">{carTitle(r.rental_car_id)}</p>
                <span className="px-sm rounded-full bg-surface-container font-body-sm text-body-sm">{REQUEST_STATUS[r.status]}</span>
              </div>
              <p className="font-body-sm text-body-sm">{r.customer_name} · <span dir="ltr">{toLocalPhone(r.customer_phone)}</span>{r.is_expat ? ' · مغترب' : ''}</p>
              <p className="font-body-sm text-body-sm">من {r.pickup_date} إلى {r.return_date} · {r.with_driver ? 'مع سائق' : 'بدون سائق'}</p>
              {r.estimated_total !== null && <p className="font-body-sm text-body-sm">التقدير: {formatSyp(r.estimated_total)}</p>}
              {r.pickup_location && <p className="font-body-sm text-body-sm">الاستلام: {r.pickup_location}</p>}
              {r.notes && <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant mt-xs">{r.notes}</p>}
              <div className="flex flex-wrap gap-xs mt-sm">
                {whatsappLink(r.customer_phone) && (
                  <a href={whatsappLink(r.customer_phone)!} target="_blank" rel="noopener noreferrer" className="min-h-11 px-sm inline-flex items-center gap-xs rounded-lg border border-border-light font-body-sm text-body-sm">
                    <Icon name="chat" /> واتساب
                  </a>
                )}
                {r.status === 'sent' && (
                  <button disabled={busyId === r.id} onClick={() => changeRequest(r, 'confirmed')} className="min-h-11 px-sm rounded-lg bg-accent-yellow text-black font-bold font-body-sm text-body-sm disabled:opacity-60">تأكيد</button>
                )}
                {r.status === 'confirmed' && (
                  <button disabled={busyId === r.id} onClick={() => changeRequest(r, 'completed')} className="min-h-11 px-sm rounded-lg bg-accent-yellow text-black font-bold font-body-sm text-body-sm disabled:opacity-60">تم التسليم والإرجاع</button>
                )}
                {(r.status === 'sent' || r.status === 'confirmed') && (
                  <button disabled={busyId === r.id} onClick={() => changeRequest(r, 'cancelled')} className="min-h-11 px-sm rounded-lg border border-border-light font-body-sm text-body-sm disabled:opacity-60">إلغاء</button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === 'services' && (
        <section aria-label="الخدمات" className="bg-surface-white border border-border-light rounded-xl p-lg">
          <OfficeServicesEditor officeId={office.id} initial={services} onSaved={rows => setData(d => d && { ...d, services: rows })} />
        </section>
      )}

      {tab === 'ads' && user && (
        <section aria-label="الإعلانات">
          <RentalAdsPanel userId={user.id} approved={office.status === 'approved'} cars={cars} />
        </section>
      )}

      {tab === 'plan' && (
        <section aria-label="الباقة">
          <p className="mb-md font-body-md text-body-md">
            باقتك الحالية: <strong>{data.planName ?? 'مجانية'}</strong>
            {data.planEnds && <> · تنتهي في {new Date(data.planEnds).toLocaleDateString('ar-SY-u-nu-latn')}</>}
          </p>
          {office.status !== 'approved' && <p className="mb-md font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant">الاشتراك متاح بعد موافقة فريق كارنا على المكتب.</p>}
          <PlansTable audience="rental_office" onSelect={buy} currentPlanId={data.planId} busy={buying} />
        </section>
      )}
    </div>
  );
}
