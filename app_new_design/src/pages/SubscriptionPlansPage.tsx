import { useCallback, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchUserService, fetchMySubscriptions, purchasePlan, InsufficientFundsError, type Plan, type MySubscription } from '../lib/queries/index';
import PlansTable from '../components/plans/PlansTable';
import { usePlans } from '../hooks/usePlans';
import { daysUntil, isLiveSubscription } from '../lib/planUtils';
import { supabase } from '../lib/supabase';
import SEO from '../components/SEO';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { BTN_OUTLINE, CARD, H1, H2, LEAD, PAGE, TEXT_LINK } from '../components/ui/styles';
import LoadError from '../components/ui/LoadError';
import { formatSyp, COUNT, formatCount } from '../lib/format';

export default function SubscriptionPlansPage() {
  const settings = useSiteSettings();
  const supportPhone = settings?.support_phone ?? null;
  const paymentMethods = settings?.payment_methods ?? [];
  const { user } = useAuth();
  const navigate = useNavigate();
  const { plans: loadedPlans } = usePlans('workshop');
  const plans = loadedPlans ?? [];
  const [balance, setBalance] = useState(0);
  const [service, setService] = useState<any>(null);
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<'loading' | 'ready' | 'error'>('loading');

  const loadAccount = useCallback(async (uid: string) => {
    const [balRes, servData, subs] = await Promise.all([
      supabase.from('users').select('wallet_balance').eq('id', uid).single(),
      fetchUserService(uid),
      fetchMySubscriptions(uid),
    ]);
    if (balRes.error) throw balRes.error;
    setBalance(Number(balRes.data?.wallet_balance) || 0);
    setService(servData);
    setSubscription(
      subs.find(s => isLiveSubscription(s) && s.target_type === 'workshop' && s.target_id === servData?.id) ?? null,
    );
  }, []);

  const reloadAccount = useCallback((uid: string) => {
    setAccount('loading');
    loadAccount(uid)
      .then(() => setAccount('ready'))
      .catch(err => { console.error(err); setAccount('error'); });
  }, [loadAccount]);

  useEffect(() => {
    if (user) reloadAccount(user.id);
  }, [user, reloadAccount]);

  const handlePurchase = async (plan: Plan) => {
    if (!user) {
      alert('الرجاء تسجيل الدخول أولاً');
      navigate('/login');
      return;
    }
    // Until the account is known, "no workshop" would be a guess.
    if (account !== 'ready') {
      alert(account === 'loading' ? 'لحظة، نحمّل بيانات ورشتك.' : 'تعذّر تحميل بيانات ورشتك. أعد المحاولة ثم اختر الباقة.');
      return;
    }
    if (!service) {
      alert('يجب عليك تسجيل ورشة أولاً للاشتراك في هذه الباقة');
      navigate('/workshop-registration');
      return;
    }
    if (service.status !== 'active') {
      alert('لا يمكن الاشتراك بباقة قبل موافقة فريق كارنا على ورشتك.');
      return;
    }

    // Price shown for confirmation only; the server charges the price stored in `plans`.
    if (!window.confirm(`هل أنت متأكد من خصم ${formatSyp(plan.price_syp)} من محفظتك للاشتراك بباقة ${plan.name_ar}؟`)) return;
    setBusy(true);
    try {
      const res = await purchasePlan(plan.id, 'workshop', service.id);
      setBalance(res.balance);
      await loadAccount(user.id).catch(() => undefined);
      alert('تم الاشتراك بالباقة بنجاح!');
    } catch (err) {
      if (err instanceof InsufficientFundsError) {
        const missing = err.shortfall ? ` (ينقصك ${formatSyp(err.shortfall)})` : '';
        if (window.confirm(`رصيدك الحالي غير كافٍ${missing}. هل تريد الانتقال لصفحة المحفظة لشحن الرصيد؟`)) {
          navigate(err.shortfall ? `/wallet?amount=${Math.ceil(err.shortfall)}` : '/wallet');
        }
      } else if (String((err as any)?.message || '').includes('WORKSHOP_NOT_ACTIVE')) {
        alert('لا يمكن الاشتراك بباقة قبل موافقة فريق كارنا على ورشتك.');
      } else {
        console.error(err);
        alert('حدث خطأ أثناء الشراء');
      }
    } finally {
      setBusy(false);
    }
  };

  const daysLeft = daysUntil(subscription?.ends_at ?? null);
  const currentPlanName = subscription?.plan?.name_ar ?? 'مجانية';

  const schemaData = {
    "@context": "https://schema.org/",
    "@type": "LocalBusiness",
    "name": "باقات اشتراك كارنا",
    "description": "باقات اشتراك مرنة للورشات والمعارض السورية",
    "url": "https://carna.online/plans",
    "offers": plans.filter(p => p.price_syp > 0).map(p => ({
      "@type": "Offer",
      "name": p.name_ar,
      "price": String(p.price_syp),
      "priceCurrency": "SYP"
    }))
  };

  return (
    <>
      <SEO
        title="باقات الاشتراك"
        description="اختر الباقة المناسبة لورشتك. السعر والميزات مبيّنة في كل باقة للورشات والمعارض على منصة كارنا"
        url="/plans"
        type="website"
        jsonLd={schemaData}
      />
      <div className={PAGE}>
        <h1 className={`${H1} mb-xs`}>باقات الاشتراك</h1>
        <p className={`${LEAD} mb-lg`}>اختر الباقة المناسبة لورشتك. السعر والميزات مبيّنة في كل باقة.</p>

        {/* Current plan: read from `subscriptions`, not assumed */}
        {user && account === 'error' && <LoadError onRetry={() => reloadAccount(user.id)} className="mb-lg" />}
        {user && account === 'loading' && (
          <div role="status" aria-label="جاري تحميل بيانات حسابك" className={`${CARD} p-md mb-lg animate-pulse motion-reduce:animate-none`}>
            <div className="h-6 w-48 max-w-full rounded bg-surface-container-high mb-sm" />
            <div className="h-4 w-36 max-w-full rounded bg-surface-container-high" />
          </div>
        )}
        {user && account === 'ready' && (
          <section className={`${CARD} p-md mb-lg flex flex-col md:flex-row md:items-center justify-between gap-sm md:gap-md`}>
            <div className="min-w-0">
              <h2 className="text-[20px] leading-8 font-bold text-text-primary">
                {service ? `باقة الورشة: ${currentPlanName}` : 'لا توجد ورشة مسجلة'}
              </h2>
              {subscription?.ends_at && daysLeft !== null && (
                <p className="text-body-sm text-on-surface-variant">
                  تنتهي في {new Date(subscription.ends_at).toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' })} (متبقٍ {formatCount(daysLeft, COUNT.day)})
                </p>
              )}
              <p className="text-body-sm text-on-surface-variant">الرصيد المتاح: <span className="text-text-primary font-bold">{formatSyp(balance)}</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
              <Link to="/wallet" className={BTN_OUTLINE}>شحن المحفظة</Link>
              <Link to="/subscription" className={TEXT_LINK}>سجل الاشتراكات</Link>
            </div>
          </section>
        )}

        <div className="mb-xl">
          <PlansTable
            audience="workshop"
            onSelect={handlePurchase}
            freeTo="/workshop-registration"
            currentPlanId={subscription?.plan?.id ?? null}
            busy={busy}
          />
        </div>

        <section className="border-t border-border-light pt-lg">
          <h2 className={`${H2} mb-xs`}>طرق شحن المحفظة</h2>
          <p className={`${LEAD} mb-sm`}>تدفع الباقة من رصيد محفظتك في كارنا. اشحن المحفظة أولاً بإحدى الطرق التالية.</p>
          {paymentMethods.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-lg">
              {paymentMethods.map(m => (
                <li key={m.id} className="py-sm border-b border-border-light text-body-md font-medium text-text-primary">
                  {m.icon && <span aria-hidden="true" className="me-xs">{m.icon}</span>}{m.name}
                </li>
              ))}
            </ul>
          ) : settings ? (
            <p className="text-body-md text-on-surface-variant">لا توجد طرق شحن متاحة حالياً. سيتم إضافتها قريباً.</p>
          ) : null}

          <div className="mt-md flex flex-wrap items-center gap-x-md">
            <p className="text-body-md text-on-surface-variant">تحتاج مساعدة في اختيار الباقة أو الدفع؟</p>
            <Link to="/contact" className={TEXT_LINK}>تواصل مع فريق كارنا</Link>
            {supportPhone && (
              <a className={TEXT_LINK} href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}>اتصل بنا: <span dir="ltr">{supportPhone}</span></a>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
