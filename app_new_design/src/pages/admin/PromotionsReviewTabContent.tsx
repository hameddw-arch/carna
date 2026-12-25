import { useCallback, useEffect, useState } from 'react';
import { adminSetCampaignStatus, fetchAdminCampaignTotals, fetchCampaignsForReview, reviewCampaign, type AdminCampaign } from '../../lib/queries/index';
import Icon from '../../components/Icon';
import { CampaignCreateForm } from './CampaignCreateForm';

const TYPE_LABELS: Record<string, string> = {
  home_banner: 'بانر الرئيسية',
  targeted_banner: 'بانر موجّه',
  native: 'بطاقة ممولة',
  seasonal_featured: 'مميز موسمي',
};

const STATUS_LABELS: Record<AdminCampaign['status'], { label: string; cls: string }> = {
  pending_review: { label: 'قيد المراجعة', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  active: { label: 'جارية', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  paused: { label: 'متوقفة', cls: 'bg-surface-container text-text-muted' },
  ended: { label: 'منتهية', cls: 'bg-surface-container text-text-muted' },
  rejected: { label: 'مرفوضة', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short' });
const fmtSyp = (n: number) => `${n.toLocaleString('en-US')} ل.س`;
const isHttps = (u: string | null): u is string => !!u && /^https:\/\//.test(u);

const TARGET_LABELS: Record<string, string> = { pages: 'الأماكن', governorates: 'المحافظات', makes: 'الماركات' };
const PAGE_LABELS: Record<string, string> = {
  home_banner: 'الرئيسية', rent_home_banner: 'الإيجار', car_detail_targeted: 'صفحة السيارة', workshops_top: 'دليل الورشات',
};

function targetingText(t: AdminCampaign['targeting']): string | null {
  if (!t || typeof t !== 'object') return null;
  const parts = Object.entries(t)
    .filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => {
      const vals = (Array.isArray(v) ? v : [v]).map(x => PAGE_LABELS[String(x)] ?? String(x));
      return `${TARGET_LABELS[k] ?? k}: ${vals.join('، ')}`;
    });
  return parts.length ? parts.join(' · ') : null;
}

/** P2-06: approve or reject campaigns that carry content. The decision, refund and notice happen in admin_review_promotion. */
export function PromotionsReviewTabContent({ onAddLog, onPendingCount }: {
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
  onPendingCount?: (n: number) => void;
}) {
  const [onlyPending, setOnlyPending] = useState(true);
  const [rows, setRows] = useState<AdminCampaign[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [creating, setCreating] = useState(false);
  const [stats, setStats] = useState<Record<string, { impressions: number; clicks: number }>>({});

  const load = useCallback(() => {
    setLoadError(false);
    fetchCampaignsForReview(onlyPending)
      .then(list => {
        setRows(list);
        if (onlyPending) onPendingCount?.(list.length);
        const live = list.filter(c => c.status !== 'pending_review' && c.status !== 'rejected').map(c => c.id);
        fetchAdminCampaignTotals(live).then(setStats).catch(() => setStats({}));
      })
      .catch(() => setLoadError(true));
  }, [onlyPending, onPendingCount]);

  useEffect(() => { load(); }, [load]);

  async function decide(c: AdminCampaign, approve: boolean) {
    const why = reason.trim();
    if (!approve && why.length < 3) { alert('اكتب سبب الرفض (3 أحرف على الأقل)'); return; }
    if (approve && !window.confirm('الموافقة على الحملة ونشرها الآن؟')) return;
    setBusyId(c.id);
    try {
      const res = await reviewCampaign(c.id, approve, approve ? undefined : why);
      onAddLog(
        approve ? `موافقة على حملة ${TYPE_LABELS[c.type] ?? c.type}`
                : `رفض حملة ${TYPE_LABELS[c.type] ?? c.type}${res.refunded_syp > 0 ? ` وإعادة ${fmtSyp(res.refunded_syp)}` : ''}`,
        approve ? 'add' : 'delete', approve ? 'green' : 'red', 'campaign');
      setRejectingId(null);
      setReason('');
      load();
    } catch (err) {
      console.error('admin_review_promotion failed:', err);
      alert((err as { message?: string })?.message === 'NOT_PENDING' ? 'راجع أحدٌ هذه الحملة قبلك' : 'تعذّر حفظ القرار');
      load();
    } finally {
      setBusyId(null);
    }
  }

  async function setStatus(c: AdminCampaign, status: 'active' | 'paused' | 'ended') {
    if (status === 'ended' && !window.confirm('إنهاء هذا الإعلان الآن؟ لا يمكن تشغيله بعد الإنهاء.')) return;
    setBusyId(c.id);
    try {
      await adminSetCampaignStatus(c.id, status);
      const label = c.advertiser_name || TYPE_LABELS[c.type] || c.type;
      onAddLog(
        status === 'paused' ? `إيقاف إعلان ${label}` : status === 'active' ? `استئناف إعلان ${label}` : `إنهاء إعلان ${label}`,
        status === 'active' ? 'add' : 'delete', status === 'active' ? 'green' : 'red', 'campaign');
      load();
    } catch (err) {
      console.error('admin_set_campaign_status failed:', err);
      alert((err as { message?: string })?.message === 'EXPIRED' ? 'انتهت مدة الإعلان، أنشئ إعلاناً جديداً' : 'تعذّر تغيير حالة الإعلان');
      load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-wrap items-end justify-between gap-sm">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">الإعلانات المدفوعة</h2>
          <p className="text-body-sm text-text-muted mt-xs">الحملات التي تحمل صورة أو نصاً تنتظر موافقتك قبل النشر. الرفض يعيد المبلغ المدفوع إلى محفظة المعلن.</p>
        </div>
        {!creating && (
          <button onClick={() => setCreating(true)} data-testid="campaign-create-open"
            className="flex items-center gap-xs bg-primary-container text-on-primary-container rounded-lg px-md min-h-[44px] font-bold text-body-sm">
            <Icon name="add" className="text-[18px]" /> إعلان خارجي جديد
          </button>
        )}
        <div role="tablist" aria-label="عرض الحملات" className="inline-flex rounded-lg border border-border-light overflow-hidden">
          {[{ v: true, l: 'قيد المراجعة' }, { v: false, l: 'كل الحملات' }].map(o => (
            <button key={o.l} role="tab" aria-selected={onlyPending === o.v} onClick={() => { setRows(null); setOnlyPending(o.v); }}
              className={`px-md py-2 text-body-sm min-h-[44px] ${onlyPending === o.v ? 'bg-primary-container text-on-primary-container font-bold' : 'bg-surface text-text-muted'}`}>
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {creating && (
        <CampaignCreateForm
          onCancel={() => setCreating(false)}
          onCreated={name => {
            onAddLog(`نشر إعلان خارجي: ${name}`, 'add', 'green', 'campaign');
            setCreating(false);
            setRows(null);
            if (onlyPending) setOnlyPending(false); else load();
          }} />
      )}

      {loadError ? <p className="text-error">تعذّر تحميل الحملات.</p>
        : !rows ? <p className="text-text-muted">جارٍ التحميل…</p>
        : rows.length === 0 ? (
          <p className="bg-surface-container-lowest border border-border-light rounded-xl p-lg text-center text-text-muted">
            {onlyPending ? 'لا توجد حملات بانتظار المراجعة.' : 'لا توجد حملات بعد.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {rows.map(c => {
              const st = STATUS_LABELS[c.status] ?? STATUS_LABELS.ended;
              const target = c.listing?.title || c.service?.name;
              const tg = targetingText(c.targeting);
              const st2 = stats[c.id];
              return (
                <li key={c.id} data-testid="admin-campaign" className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-sm min-w-0">
                  <div className="flex flex-wrap items-center gap-xs">
                    <span className="font-bold text-on-surface">{TYPE_LABELS[c.type] ?? c.type}</span>
                    <span className={`text-label-sm px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    {c.created_by_admin && <span className="text-label-sm px-2 py-0.5 rounded-full bg-surface-container text-on-surface">خارجي</span>}
                    <span className="text-body-sm text-text-muted ms-auto">{fmtSyp(c.price_syp)}</span>
                  </div>
                  {isHttps(c.creative_url) && (
                    <img src={c.creative_url} alt="صورة الحملة" loading="lazy" className="w-full max-h-48 object-contain rounded-lg bg-surface-container" />
                  )}
                  {c.headline_ar && <p className="text-body-md text-on-surface break-words">{c.headline_ar}</p>}
                  <dl className="grid grid-cols-[auto_1fr] gap-x-sm gap-y-1 text-body-sm">
                    <dt className="text-text-muted">المعلن</dt>
                    {c.created_by_admin
                      ? <dd className="text-on-surface min-w-0 break-words">{c.advertiser_name || '—'}{c.advertiser_phone && <span dir="ltr" className="text-text-muted"> · {c.advertiser_phone}</span>}</dd>
                      : <dd className="text-on-surface min-w-0 break-words">{c.owner?.name || '—'}{c.owner?.phone && <span dir="ltr" className="text-text-muted"> · {c.owner.phone}</span>}</dd>}
                    {target && <><dt className="text-text-muted">يقود إلى</dt><dd className="text-on-surface min-w-0 break-words">{target}</dd></>}
                    {isHttps(c.link_url) && <><dt className="text-text-muted">الرابط</dt><dd className="min-w-0"><a href={c.link_url} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="text-primary underline break-all">{c.link_url}</a></dd></>}
                    {tg && <><dt className="text-text-muted">الاستهداف</dt><dd className="text-on-surface min-w-0 break-words">{tg}</dd></>}
                    <dt className="text-text-muted">المدة</dt>
                    <dd className="text-on-surface">{fmtDate(c.starts_at)} ← {fmtDate(c.ends_at)}</dd>
                    {st2 && <><dt className="text-text-muted">الأداء</dt><dd className="text-on-surface" data-testid="campaign-stats">{st2.impressions.toLocaleString('en-US')} ظهور · {st2.clicks.toLocaleString('en-US')} نقرة</dd></>}
                    {c.reject_reason && <><dt className="text-text-muted">سبب الرفض</dt><dd className="text-on-surface min-w-0 break-words">{c.reject_reason}</dd></>}
                  </dl>

                  {c.created_by_admin && (c.status === 'active' || c.status === 'paused') && (
                    <div className="flex gap-xs">
                      {c.status === 'active'
                        ? <button onClick={() => setStatus(c, 'paused')} disabled={busyId === c.id}
                            className="flex-1 flex items-center justify-center gap-xs border border-border-light text-on-surface rounded px-md py-2 text-sm min-h-[44px] disabled:opacity-50">
                            <Icon name="pause" className="text-[18px]" /> إيقاف</button>
                        : <button onClick={() => setStatus(c, 'active')} disabled={busyId === c.id}
                            className="flex-1 flex items-center justify-center gap-xs bg-primary-container text-on-primary-container rounded px-md py-2 font-bold text-sm min-h-[44px] disabled:opacity-50">
                            <Icon name="play_arrow" className="text-[18px]" /> استئناف</button>}
                      <button onClick={() => setStatus(c, 'ended')} disabled={busyId === c.id}
                        className="flex-1 flex items-center justify-center gap-xs border border-error text-error rounded px-md py-2 text-sm min-h-[44px] disabled:opacity-50">
                        <Icon name="stop" className="text-[18px]" /> إنهاء</button>
                    </div>
                  )}

                  {c.status === 'pending_review' && (
                    rejectingId === c.id ? (
                      <div className="flex flex-col gap-xs">
                        <label className="text-body-sm text-text-muted" htmlFor={`reason-${c.id}`}>سبب الرفض (يصل إلى المعلن)</label>
                        <textarea id={`reason-${c.id}`} value={reason} maxLength={300} rows={2} onChange={e => setReason(e.target.value)}
                          className="w-full px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
                        <div className="flex gap-xs">
                          <button onClick={() => decide(c, false)} disabled={busyId === c.id}
                            className="flex-1 bg-error text-white rounded px-md py-2 font-bold text-sm min-h-[44px] disabled:opacity-50">تأكيد الرفض</button>
                          <button onClick={() => { setRejectingId(null); setReason(''); }}
                            className="flex-1 border border-border-light rounded px-md py-2 text-sm min-h-[44px] text-on-surface">إلغاء</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-xs">
                        <button onClick={() => decide(c, true)} disabled={busyId === c.id}
                          className="flex-1 flex items-center justify-center gap-xs bg-primary-container text-on-primary-container rounded px-md py-2 font-bold text-sm min-h-[44px] disabled:opacity-50">
                          <Icon name="check" className="text-[18px]" /> موافقة
                        </button>
                        <button onClick={() => { setRejectingId(c.id); setReason(''); }} disabled={busyId === c.id}
                          className="flex-1 flex items-center justify-center gap-xs border border-error text-error rounded px-md py-2 font-bold text-sm min-h-[44px] disabled:opacity-50">
                          <Icon name="block" className="text-[18px]" /> رفض
                        </button>
                      </div>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
