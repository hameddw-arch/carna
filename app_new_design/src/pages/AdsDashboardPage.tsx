import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import CampaignChart from '../components/CampaignChart';
import Icon from '../components/Icon';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { formatSyp } from '../lib/format';
import { arDate, promotionErrorText } from '../lib/promotionErrors';
import {
  fetchActivePromotionPrices,
  fetchCampaignStats,
  fetchMyCampaigns,
  renewPromotion,
  type CampaignDay,
  type MyCampaign,
  type PromotionPrice,
} from '../lib/queries/promotions';

const TYPE_INFO: Record<string, { label: string; icon: string }> = {
  urgent: { label: 'شارة «مستعجل»', icon: 'bolt' },
  pinned: { label: 'إعلان مميز', icon: 'star' },
  home_banner: { label: 'بانر الصفحة الرئيسية', icon: 'campaign' },
  targeted_banner: { label: 'بانر موجّه', icon: 'campaign' },
  native: { label: 'إعلان ضمن النتائج', icon: 'campaign' },
  inspection_priority: { label: 'أولوية في الفحص', icon: 'build' },
  seasonal_featured: { label: 'ظهور موسمي', icon: 'campaign' },
};

/** Badge-only types: they show on the listing itself, so no separate impressions or clicks are logged. */
const BADGE_TYPES = new Set(['urgent', 'pinned']);

type Metric = 'impressions' | 'clicks' | 'contacts';
const METRIC_LABEL: Record<Metric, string> = { impressions: 'الظهور', clicks: 'النقرات', contacts: 'الاتصال وواتساب' };

function last30Days(): string[] {
  const out: string[] = [];
  for (let i = 29; i >= 0; i--) out.push(new Date(Date.now() - i * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' }));
  return out;
}

type Effective = 'active' | 'paused' | 'ended' | 'rejected' | 'pending_review' | 'scheduled';
function effectiveStatus(c: MyCampaign, now: number): Effective {
  if (c.status === 'active' || c.status === 'paused') {
    if (new Date(c.ends_at).getTime() <= now) return 'ended';
    if (c.status === 'active' && new Date(c.starts_at).getTime() > now) return 'scheduled';
  }
  return c.status;
}

const STATUS_UI: Record<Effective, { label: string; icon: string; cls: string }> = {
  active: { label: 'نشطة', icon: 'check_circle', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  scheduled: { label: 'مجدولة', icon: 'schedule', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
  paused: { label: 'موقوفة مؤقتاً', icon: 'pending', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  pending_review: { label: 'قيد المراجعة', icon: 'hourglass_empty', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  rejected: { label: 'مرفوضة', icon: 'cancel', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  ended: { label: 'منتهية', icon: 'done', cls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
};

function timeLeft(endsAt: string, now: number) {
  const ms = new Date(endsAt).getTime() - now;
  const days = Math.floor(ms / 86400000);
  if (days >= 1) return `متبقٍ ${days.toLocaleString('ar-EG')} ${days === 1 ? 'يوم' : days === 2 ? 'يومان' : days <= 10 ? 'أيام' : 'يوماً'}`;
  const hours = Math.max(1, Math.floor(ms / 3600000));
  return `متبقٍ ${hours.toLocaleString('ar-EG')} ساعة`;
}

function Stat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="bg-surface-container-low dark:bg-gray-800/60 rounded-lg p-sm">
      <div className="flex items-center gap-1 text-label-sm text-on-surface-variant"><Icon name={icon} className="text-base" />{label}</div>
      <div className="font-bold text-on-surface text-body-lg mt-0.5">{value}</div>
    </div>
  );
}

function CampaignCard({ c, stats, price, now, onRenewed }: {
  c: MyCampaign; stats: CampaignDay[]; price?: PromotionPrice; now: number;
  onRenewed: (balance: number, endsAt: string) => void;
}) {
  const [metric, setMetric] = useState<Metric>('impressions');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; toWallet?: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const status = effectiveStatus(c, now);
  const ui = STATUS_UI[status];
  const info = c.rental_car_id ? { label: 'سيارة ممولة في التأجير', icon: 'directions_car' }
    : c.type === 'seasonal_featured' && c.rental_office_id ? { label: 'مكتب مميز في التأجير', icon: 'add_business' }
    : TYPE_INFO[c.type] ?? { label: c.type, icon: 'campaign' };
  const badge = BADGE_TYPES.has(c.type);
  const rentalCar = c.rental_car ? `${c.rental_car.make} ${c.rental_car.model}` : null;
  const target = c.listing?.title || c.service?.name || rentalCar || c.rental_office?.name || c.headline_ar || '—';
  const targetHref = c.listing_id ? `/car/${c.listing_id}` : c.service_id ? `/workshop/${c.service_id}`
    : c.rental_car_id ? `/rent/car/${c.rental_car_id}` : c.rental_office ? `/rent/office/${c.rental_office.slug}` : null;

  const totals = stats.reduce((a, d) => ({
    impressions: a.impressions + d.impressions, clicks: a.clicks + d.clicks, calls: a.calls + d.calls, whatsapp: a.whatsapp + d.whatsapp,
  }), { impressions: 0, clicks: 0, calls: 0, whatsapp: 0 });
  const ctr = totals.impressions ? `${((totals.clicks / totals.impressions) * 100).toLocaleString('ar-EG', { maximumFractionDigits: 1 })}٪` : '—';
  const days = useMemo(() => {
    const byDay = new Map(stats.map(d => [d.day, d]));
    return last30Days().map(day => {
      const d = byDay.get(day);
      const value = !d ? 0 : metric === 'impressions' ? d.impressions : metric === 'clicks' ? d.clicks : d.calls + d.whatsapp;
      return { day, value };
    });
  }, [stats, metric]);

  const blocked = c.status === 'rejected' || c.status === 'pending_review';
  const canRenew = !blocked && !!price;
  const extends_ = status === 'active' || status === 'paused' || status === 'scheduled';

  const renew = async () => {
    setBusy(true); setError(null);
    try {
      const res = await renewPromotion(c.id);
      setDone(`تم التجديد حتى ${arDate(res.ends_at)}. الرصيد الآن ${formatSyp(res.balance)}.`);
      setConfirming(false);
      onRenewed(res.balance, res.ends_at);
    } catch (err) {
      setError(promotionErrorText(err));
    } finally { setBusy(false); }
  };

  const n = (v: number) => v.toLocaleString('ar-EG');

  return (
    <article className="min-w-0 bg-surface-white dark:bg-gray-900 border border-border-light dark:border-gray-700 rounded-xl p-md" data-testid="campaign-card">
      <header className="flex items-start justify-between gap-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-1 font-bold text-on-surface"><Icon name={info.icon} className="text-primary" />{info.label}</div>
          {targetHref
            ? <Link to={targetHref} className="block text-body-md text-on-surface-variant truncate hover:underline">{target}</Link>
            : <p className="text-body-md text-on-surface-variant truncate">{target}</p>}
        </div>
        <span className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-label-sm font-bold ${ui.cls}`} data-testid="campaign-status">
          <Icon name={ui.icon} className="text-sm" />{ui.label}
        </span>
      </header>

      <p className="text-label-md text-on-surface-variant mt-2" data-testid="campaign-period">
        {status === 'active' || status === 'paused' ? `${timeLeft(c.ends_at, now)} · حتى ${arDate(c.ends_at)}`
          : status === 'scheduled' ? `تبدأ ${arDate(c.starts_at)} · حتى ${arDate(c.ends_at)}`
          : status === 'ended' ? `انتهت في ${arDate(c.ends_at)}`
          : status === 'pending_review' ? 'سيراجعها فريق كرنا قبل النشر.'
          : `سبب الرفض: ${c.reject_reason || 'لم يُذكر'}`}
        {' · '}المدفوع {formatSyp(c.price_syp)}
      </p>

      {badge ? (
        <div className="mt-sm rounded-lg bg-surface-container-low dark:bg-gray-800/60 p-sm text-body-sm text-on-surface-variant">
          <p>تظهر الشارة على إعلانك نفسه في نتائج البحث، لذا لا نسجّل لها مرات ظهور أو نقرات منفصلة.</p>
          {c.listing?.views != null && (
            <p className="mt-1">مشاهدات صفحة الإعلان منذ نشره: <span className="font-bold text-on-surface">{n(c.listing.views)}</span></p>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-xs mt-sm" data-testid="campaign-stats">
            <Stat icon="visibility" label="الظهور" value={n(totals.impressions)} />
            <Stat icon="open_in_new" label="النقرات" value={n(totals.clicks)} />
            <Stat icon="call" label="الاتصال" value={n(totals.calls)} />
            <Stat icon="chat" label="واتساب" value={n(totals.whatsapp)} />
            <div className="col-span-2 sm:col-span-1"><Stat icon="trending_up" label="نسبة النقر" value={ctr} /></div>
          </div>
          <p className="text-label-sm text-on-surface-variant mt-1">أرقام آخر 30 يوماً. الاتصال وواتساب يُحسبان لمن وصل عبر هذا الإعلان.</p>
          <div className="mt-sm">
            <div className="flex gap-1 mb-xs" role="tablist" aria-label="المقياس">
              {(Object.keys(METRIC_LABEL) as Metric[]).map(m => (
                <button key={m} type="button" role="tab" aria-selected={metric === m} onClick={() => setMetric(m)}
                  className={`px-2 py-1 rounded-full text-label-sm font-bold border ${metric === m
                    ? 'bg-primary-container text-on-primary-container border-transparent'
                    : 'border-border-light dark:border-gray-700 text-on-surface-variant'}`}>
                  {METRIC_LABEL[m]}
                </button>
              ))}
            </div>
            <CampaignChart days={days} label={METRIC_LABEL[metric]} />
          </div>
        </>
      )}

      <footer className="mt-md">
        {done && <p className="mb-xs text-body-sm text-green-700 dark:text-green-400" role="status">{done}</p>}
        {error && (
          <p className="mb-xs text-body-sm text-red-700 dark:text-red-400" role="alert">
            {error.text}{error.toWallet && <> <Link to="/wallet" className="font-bold underline">اشحن المحفظة</Link></>}
          </p>
        )}
        {!canRenew ? (
          <p className="text-label-sm text-on-surface-variant">
            {blocked ? 'لا يمكن تجديد حملة مرفوضة أو قيد المراجعة.' : 'التجديد غير متاح لهذا النوع الآن.'}
          </p>
        ) : confirming ? (
          <div className="flex flex-wrap items-center gap-xs">
            <span className="text-body-sm text-on-surface">
              سيُخصم {formatSyp(price.price_syp)} من محفظتك {extends_ ? `وتُمدّد الحملة ${n(price.duration_days)} يوماً` : `لحملة جديدة مدتها ${n(price.duration_days)} يوماً`}.
            </span>
            <button type="button" onClick={renew} disabled={busy}
              className="bg-primary-container text-on-primary-container px-md py-xs rounded-lg font-bold disabled:opacity-60">
              {busy ? 'جارٍ التجديد…' : 'تأكيد الخصم'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="px-md py-xs rounded-lg text-on-surface-variant">إلغاء</button>
          </div>
        ) : (
          <button type="button" onClick={() => { setConfirming(true); setDone(null); setError(null); }}
            className="inline-flex items-center gap-1 bg-primary-container text-on-primary-container px-md py-xs rounded-lg font-bold">
            <Icon name="autorenew" />تجديد · {formatSyp(price.price_syp)} / {n(price.duration_days)} يوماً
          </button>
        )}
      </footer>
    </article>
  );
}

export default function AdsDashboardPage() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<MyCampaign[]>([]);
  const [stats, setStats] = useState<CampaignDay[]>([]);
  const [prices, setPrices] = useState<PromotionPrice[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!user) return;
    setFailed(false);
    try {
      const [list, pr, bal] = await Promise.all([
        fetchMyCampaigns(user.id),
        fetchActivePromotionPrices(),
        supabase.from('users').select('wallet_balance').eq('id', user.id).single(),
      ]);
      setCampaigns(list);
      setPrices(pr);
      setBalance(Number(bal.data?.wallet_balance ?? 0));
      setStats(await fetchCampaignStats(list.filter(c => !BADGE_TYPES.has(c.type)).map(c => c.id)));
      setNow(Date.now());
    } catch {
      setFailed(true);
    } finally { setLoading(false); }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const priceOf = useMemo(() => new Map(prices.map(p => [p.type, p])), [prices]);
  const statsOf = useMemo(() => {
    const m = new Map<string, CampaignDay[]>();
    for (const s of stats) m.set(s.promotion_id, [...(m.get(s.promotion_id) ?? []), s]);
    return m;
  }, [stats]);

  const live = campaigns.filter(c => ['active', 'paused', 'scheduled', 'pending_review'].includes(effectiveStatus(c, now)));
  const past = campaigns.filter(c => !live.includes(c));

  return (
    <DashboardLayout>
      <main className="py-4 md:py-lg px-4 md:px-md lg:px-xl w-full">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-sm mb-lg">
          <div>
            <h1 className="font-headline-lg text-headline-lg font-black text-on-surface">حملاتي الإعلانية</h1>
            <p className="text-tertiary font-body-md">أداء ترويج إعلاناتك وبانراتك، وتجديدها من رصيد المحفظة</p>
          </div>
          {balance != null && (
            <Link to="/wallet" className="flex items-center gap-xs border border-border-light dark:border-gray-700 rounded-lg px-md py-xs text-on-surface">
              <Icon name="account_balance_wallet" className="text-primary" />
              <span className="text-label-md text-on-surface-variant">الرصيد</span>
              <span className="font-bold" data-testid="ads-balance">{formatSyp(balance)}</span>
            </Link>
          )}
        </div>

        {loading ? (
          <div className="space-y-md" aria-busy="true">
            {[0, 1].map(i => <div key={i} className="h-56 rounded-xl bg-surface-container-low dark:bg-gray-800 animate-pulse" />)}
          </div>
        ) : failed ? (
          <div className="text-center py-xl">
            <p className="text-on-surface-variant mb-sm">تعذّر تحميل الحملات.</p>
            <button type="button" onClick={() => { setLoading(true); load(); }} className="font-bold text-primary underline">حاول مرة أخرى</button>
          </div>
        ) : campaigns.length === 0 ? (
          <div className="text-center py-xl border border-dashed border-border-light dark:border-gray-700 rounded-xl px-md">
            <Icon name="campaign" className="text-4xl text-primary" />
            <p className="font-bold text-on-surface mt-sm">لا حملات بعد</p>
            <p className="text-on-surface-variant text-body-md mt-1">روّج أحد إعلاناتك من لوحة التحكم بزر «ترويج»، أو تواصل معنا لحجز بانر.</p>
            <div className="flex flex-wrap justify-center gap-sm mt-md">
              <Link to="/dashboard" className="bg-primary-container text-on-primary-container px-md py-xs rounded-lg font-bold">إعلاناتي</Link>
              <Link to="/advertise" className="border border-border-light dark:border-gray-700 px-md py-xs rounded-lg font-bold text-on-surface">أعلن معنا</Link>
            </div>
          </div>
        ) : (
          <>
            {live.length > 0 && (
              <section className="mb-xl">
                <h2 className="font-bold text-on-surface text-title-md mb-sm">الجارية ({live.length.toLocaleString('ar-EG')})</h2>
                <div className="grid grid-cols-1 gap-md lg:grid-cols-2">
                  {live.map(c => <CampaignCard key={c.id} c={c} stats={statsOf.get(c.id) ?? []} price={priceOf.get(c.type)} now={now}
                    onRenewed={b => { setBalance(b); load(); }} />)}
                </div>
              </section>
            )}
            {past.length > 0 && (
              <section>
                <h2 className="font-bold text-on-surface text-title-md mb-sm">السابقة ({past.length.toLocaleString('ar-EG')})</h2>
                <div className="grid grid-cols-1 gap-md lg:grid-cols-2">
                  {past.map(c => <CampaignCard key={c.id} c={c} stats={statsOf.get(c.id) ?? []} price={priceOf.get(c.type)} now={now}
                    onRenewed={b => { setBalance(b); load(); }} />)}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </DashboardLayout>
  );
}
