import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { fetchUserService, fetchMySubscriptions, purchasePlan, InsufficientFundsError, type Plan, type MySubscription } from '../lib/queries/index';
import PlansTable from '../components/plans/PlansTable';
import { usePlans } from '../hooks/usePlans';
import { daysUntil, isLiveSubscription } from '../lib/planUtils';
import { supabase } from '../lib/supabase';
import SEO from '../components/SEO';
import { useSiteSettings } from '../hooks/useSiteSettings';
import Icon from '../components/Icon';
import { formatSyp } from '../lib/format';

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

  const loadAccount = async (uid: string) => {
    const [balRes, servData, subs] = await Promise.all([
      supabase.from('users').select('wallet_balance').eq('id', uid).single(),
      fetchUserService(uid),
      fetchMySubscriptions(uid).catch(() => [] as MySubscription[]),
    ]);
    setBalance(Number(balRes.data?.wallet_balance) || 0);
    setService(servData);
    setSubscription(
      subs.find(s => isLiveSubscription(s) && s.target_type === 'workshop' && s.target_id === servData?.id) ?? null,
    );
  };

  useEffect(() => {
    if (user) loadAccount(user.id).catch(err => console.error(err));
  }, [user]);

  const handlePurchase = async (plan: Plan) => {
    if (!user) {
      alert('الرجاء تسجيل الدخول أولاً');
      navigate('/login');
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
    "description": "باقات اشتراك مرنة للورشات والمعارض السوري",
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
        description="اختر الباقة المناسبة لورشتك. باقات مرنة وأسعار منافسة للورشات والمعارض على منصة كارنا"
        url="/plans"
        type="website"
        jsonLd={schemaData}
      />
      <div className="bg-background text-on-surface min-h-screen flex flex-col relative overflow-x-hidden">
      
      {/* Visual Background Element */}
      <div className="fixed top-0 left-0 w-full h-full pointer-events-none opacity-[0.03] z-0">
        <img className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDYMByKYWVuJ7QJluAXE4vqECBHl84k0rpG2xqp2O-JOhqMqS3JKlO8XN-meEh4U-CWjvq5oHlRltamW7z7IQOCKt2PUrx3gTN8MXQJOlqG6DhQGMfg5iVW-Qem7KLyfmSO-F9IiR-GElRswpjg0DUxpMsS3JUPgVQMZLpVIvAruC4_HMufI1mWlCsUr8DFwKr-2-Xtpriwcscy3G6a_Zvo-3BKPIrm68cX8Rs0k4rs2N4jSW-yF5DUzk3FgRt6g2fEGiw4nOeWlzOo" alt="Background" />
      </div>



      <div className="flex min-h-screen rtl w-full flex-grow z-10">

        {/* Main Content */}
        <main className="flex-1 p-margin-mobile md:p-margin-desktop overflow-x-hidden">
          <div className="max-w-5xl mx-auto">
            {/* Page Title */}
            <div className="mb-lg">
              <h1 className="font-headline-lg text-headline-lg text-text-primary mb-xs">باقات الاشتراك</h1>
              <p className="font-body-md text-body-md text-text-muted">اختر الباقة المناسبة لاحتياجاتك في سوق السيارات السوري</p>
            </div>

            {/* Current plan: read from `subscriptions`, not assumed */}
            {user && (
              <section className="bg-surface-white border border-border-light rounded-xl p-md mb-xl relative overflow-hidden">
                <div className="absolute top-0 start-0 w-2 h-full bg-accent-yellow"></div>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
                  <div className="flex items-center gap-md">
                    <div className="w-16 h-16 bg-surface-container flex items-center justify-center rounded-full shrink-0">
                      <Icon name="workspace_premium" className="text-4xl text-primary" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-xs">
                        <h2 className="font-headline-sm text-headline-sm text-text-primary">
                          {service ? `باقة الورشة: ${currentPlanName}` : 'لا توجد ورشة مسجلة'}
                        </h2>
                        {subscription && (
                          <span className="bg-verification-blue/10 text-verification-blue px-xs py-base rounded-full text-[10px] font-bold">نشطة</span>
                        )}
                      </div>
                      {subscription?.ends_at && daysLeft !== null && (
                        <p className="font-body-sm text-body-sm text-text-muted">
                          تنتهي في {new Date(subscription.ends_at).toLocaleDateString('ar-SY', { year: 'numeric', month: 'long', day: 'numeric' })} (متبقٍ {daysLeft} يوماً)
                        </p>
                      )}
                      <p className="font-body-sm text-body-sm text-text-muted">الرصيد المتاح: <span className="text-text-primary font-bold" dir="ltr">{formatSyp(balance)}</span></p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-sm">
                    <Link to="/wallet" className="px-md py-sm rounded-lg border border-border-light font-label-lg text-label-lg hover:bg-surface-container transition-all">شحن المحفظة</Link>
                    <Link to="/subscription" className="px-md py-sm rounded-lg bg-primary-container text-on-primary-container font-label-lg text-label-lg hover:brightness-110 transition-all">سجل الاشتراكات</Link>
                  </div>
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

            {/* Payment Methods Section */}
            <section className="bg-surface-container/50 border border-border-light rounded-xl p-lg z-10 relative">
              <h2 className="font-headline-sm text-headline-sm text-text-primary mb-md">طرق شحن المحفظة</h2>
              <p className="font-body-sm text-body-sm text-text-muted mb-md">تدفع الباقة من رصيد محفظتك في كارنا. اشحن المحفظة أولاً بإحدى الطرق التالية.</p>
              {paymentMethods.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-sm">
                  {paymentMethods.map(m => (
                    <div key={m.id} className="bg-surface-white p-sm rounded-lg border border-border-light flex items-center gap-sm">
                      <div className="w-10 h-10 bg-surface-container flex items-center justify-center rounded shrink-0">
                        {m.icon ? <span className="text-[20px]">{m.icon}</span> : <Icon name="payments" className="text-primary" />}
                      </div>
                      <p className="font-label-lg text-label-lg font-bold">{m.name}</p>
                    </div>
                  ))}
                </div>
              ) : settings ? (
                <p className="font-body-sm text-body-sm text-text-muted">لا توجد طرق شحن متاحة حالياً. سيتم إضافتها قريباً.</p>
              ) : null}

              <div className="mt-lg flex flex-col md:flex-row md:items-center justify-between gap-sm p-sm bg-primary-container/20 rounded-lg">
                <div className="flex items-center gap-sm">
                  <Icon name="info" className="text-primary" />
                  <p className="font-body-sm text-body-sm text-on-surface">للمزيد من الاستفسارات حول طرق الدفع في المحافظات (حلب، حمص، اللاذقية)، يرجى التواصل مع الدعم الفني.</p>
                </div>
                {supportPhone && (
                  <a className="font-label-lg text-label-lg text-primary dark:text-accent-yellow font-bold hover:underline" href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}>اتصل بنا: <span dir="ltr">{supportPhone}</span></a>
                )}
              </div>
            </section>

            {/* FAQ or Help Section */}
            <div className="mt-xl text-center mb-xl z-10 relative">
              <p className="font-body-md text-body-md text-text-muted mb-sm">تحتاج مساعدة في اختيار الباقة؟</p>
              <div className="flex justify-center gap-md">
                <Link to="/contact" className="flex items-center gap-xs text-primary font-bold hover:gap-sm transition-all active:scale-95 group">
                  <span className="font-label-lg text-label-lg">تواصل مع فريق كارنا</span>
                  <Icon name="arrow_back" className="rotate-180 group-hover:-translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>


      </div>
    </>
  );
}
