import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchMySubscriptions, fetchMyWalletDebits, type MySubscription } from '../lib/queries/index';
import { usePlans } from '../hooks/usePlans';
import { daysUntil, isLiveSubscription } from '../lib/planUtils';
import SEO from '../components/SEO';
import { formatSyp, formatSignedSyp, COUNT, formatCount } from '../lib/format';

// P1-05: real subscriptions (`subscriptions`) and the debit history (`wallet_transactions`),
// both limited to the signed-in user by RLS.

const AUDIENCE_LABEL: Record<MySubscription['target_type'], string> = {
  workshop: 'ورشة',
  dealer: 'معرض',
  rental_office: 'مكتب تأجير',
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

type Debit = Awaited<ReturnType<typeof fetchMyWalletDebits>>[number];

export default function SubscriptionManagementPage() {
  const { user } = useAuth();
  const { plans: workshopPlans } = usePlans('workshop');
  const [subs, setSubs] = useState<MySubscription[] | null>(null);
  const [debits, setDebits] = useState<Debit[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setError(false);
    try {
      const [s, d, b] = await Promise.all([
        fetchMySubscriptions(user.id),
        fetchMyWalletDebits(user.id),
        supabase.from('users').select('wallet_balance').eq('id', user.id).single(),
      ]);
      setSubs(s);
      setDebits(d);
      setBalance(Number(b.data?.wallet_balance) || 0);
    } catch {
      setError(true);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const planNames = new Map<string, string>();
  (workshopPlans ?? []).forEach(p => planNames.set(p.code, p.name_ar));
  (subs ?? []).forEach(s => s.plan && planNames.set(s.plan.code, s.plan.name_ar));
  const debitLabel = (ref: string | null) => {
    if (ref?.startsWith('plan:')) {
      const code = ref.slice(5);
      return `اشتراك باقة ${planNames.get(code) ?? code}`;
    }
    return 'خصم من المحفظة';
  };

  const live = (subs ?? []).filter(isLiveSubscription);
  const past = (subs ?? []).filter(s => !isLiveSubscription(s));

  return (
    <div className="bg-surface-container-low dark:bg-background min-h-screen py-lg">
      <SEO title="إدارة الاشتراك" description="اشتراكاتك في كارنا وسجل الخصم من المحفظة" url="/subscription" />
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop space-y-md">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <h1 className="font-headline-lg text-headline-lg text-text-primary dark:text-on-surface">إدارة الاشتراك</h1>
          <Link to="/plans" className="min-h-11 inline-flex items-center text-primary underline underline-offset-4 font-label-lg">عرض الباقات</Link>
        </div>

        {error ? (
          <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-lg text-center">
            <p className="text-text-muted dark:text-on-surface-variant mb-sm">تعذّر التحميل، تحقق من اتصالك</p>
            <button onClick={load} className="px-md py-xs border border-border-light rounded-lg font-label-lg dark:text-on-surface">إعادة المحاولة</button>
          </div>
        ) : subs === null ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-md" aria-busy="true">
            <div className="lg:col-span-2 h-56 rounded-xl bg-surface-container dark:bg-surface animate-pulse" />
            <div className="h-40 rounded-xl bg-surface-container dark:bg-surface animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
            <div className="lg:col-span-2 space-y-md">
              {/* Active subscriptions */}
              {live.length === 0 ? (
                <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
                  <h2 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-xs">لا يوجد اشتراك مدفوع حالياً</h2>
                  <p className="font-body-sm text-text-muted dark:text-on-surface-variant mb-md">أنت على الباقة المجانية. يمكنك الترقية في أي وقت من صفحة الباقات، ويُخصم السعر من رصيد محفظتك.</p>
                  <Link to="/plans" className="inline-block bg-primary-container text-on-primary-container px-lg py-sm rounded-lg font-label-lg hover:brightness-110">عرض الباقات</Link>
                </div>
              ) : live.map(s => {
                const left = daysUntil(s.ends_at);
                return (
                  <div key={s.id} className="bg-surface-white dark:bg-surface border-2 border-accent-yellow rounded-xl p-md">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm mb-md">
                      <div>
                        <p className="font-label-sm text-text-muted dark:text-on-surface-variant mb-xs">{AUDIENCE_LABEL[s.target_type]}</p>
                        <h2 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface">الباقة الحالية: {s.plan?.name_ar ?? '—'}</h2>
                      </div>
                      {s.plan && (
                        <div className="sm:text-end">
                          <p className="font-headline-md text-text-primary dark:text-on-surface">{formatSyp(s.plan.price_syp)}</p>
                          <p className="font-body-sm text-text-muted dark:text-on-surface-variant">لكل {formatCount(s.plan.duration_days, COUNT.day, true)}</p>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm border-t border-b border-border-light py-md mb-md text-center">
                      <div>
                        <p className="font-label-sm text-text-muted dark:text-on-surface-variant mb-xs">بدأت في</p>
                        <p className="font-label-lg text-text-primary dark:text-on-surface">{fmtDate(s.starts_at)}</p>
                      </div>
                      <div>
                        <p className="font-label-sm text-text-muted dark:text-on-surface-variant mb-xs">تنتهي في</p>
                        <p className="font-label-lg text-text-primary dark:text-on-surface">{s.ends_at ? fmtDate(s.ends_at) : 'بدون تاريخ انتهاء'}</p>
                      </div>
                      <div>
                        <p className="font-label-sm text-text-muted dark:text-on-surface-variant mb-xs">المدة المتبقية</p>
                        <p className="font-label-lg text-primary">{left === null ? '—' : formatCount(left, COUNT.day)}</p>
                      </div>
                    </div>
                    {s.target_type === 'workshop' && (
                      <Link to="/plans" className="block text-center bg-primary-container text-on-primary-container py-sm rounded-lg font-label-lg hover:brightness-110">تجديد أو تغيير الباقة</Link>
                    )}
                  </div>
                );
              })}

              {/* Debit history */}
              <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
                <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-md">سجل الخصم من المحفظة</h3>
                {debits.length === 0 ? (
                  <p className="font-body-sm text-text-muted dark:text-on-surface-variant">لا توجد عمليات خصم بعد.</p>
                ) : (
                  <ul className="divide-y divide-border-light">
                    {debits.map(d => (
                      <li key={d.id} className="flex items-center justify-between gap-sm py-sm">
                        <div className="min-w-0">
                          <p className="font-label-lg text-text-primary dark:text-on-surface truncate">{debitLabel(d.ref)}</p>
                          <p className="font-body-sm text-text-muted dark:text-on-surface-variant">{fmtDate(d.created_at)}</p>
                        </div>
                        <span className="font-bold text-red-600 dark:text-red-400 shrink-0">{formatSignedSyp(d.amount, '−')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {past.length > 0 && (
                <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
                  <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-md">اشتراكات سابقة</h3>
                  <ul className="divide-y divide-border-light">
                    {past.map(s => (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-sm py-sm">
                        <span className="font-label-lg text-text-primary dark:text-on-surface">{s.plan?.name_ar ?? '—'} · {AUDIENCE_LABEL[s.target_type]}</span>
                        <span className="font-body-sm text-text-muted dark:text-on-surface-variant">
                          {fmtDate(s.starts_at)}{s.ends_at ? ` ← ${fmtDate(s.ends_at)}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Wallet */}
            <div className="space-y-md">
              <div className="bg-surface-white dark:bg-surface border border-border-light rounded-xl p-md">
                <h3 className="font-headline-sm text-headline-sm text-text-primary dark:text-on-surface mb-xs">رصيد المحفظة</h3>
                <p className="font-headline-lg text-text-primary dark:text-on-surface mb-md">{formatSyp(balance ?? 0)}</p>
                <Link to="/wallet" className="block text-center border border-border-light dark:text-on-surface py-sm rounded-lg font-label-lg hover:bg-surface-container">شحن المحفظة</Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
