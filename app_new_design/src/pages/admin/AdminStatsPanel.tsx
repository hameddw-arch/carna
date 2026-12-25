import { COUNT, formatCount } from '../../lib/format';
import { useEffect, useState } from 'react';
import { fetchDailyListings, fetchRevenueMonthly } from '../../lib/queries/index';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });

interface Point { key: string; label: string; value: number; tip: string }

/** One-series bar chart: thin bars, rounded data ends, 2px gaps, a tooltip per bar and a table view. */
function Bars({ title, points, unit, testId }: { title: string; points: Point[]; unit: string; testId: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map(p => p.value));
  const total = points.reduce((a, p) => a + p.value, 0);
  const shown = hover !== null ? points[hover] : null;
  return (
    <section data-testid={testId} aria-label={title} className="bg-surface-container-lowest border border-border-light rounded-xl p-md min-w-0">
      <div className="flex flex-col gap-1 mb-sm">
        <h3 className="font-label-lg text-label-lg font-bold text-on-surface">{title}</h3>
        <p className="text-body-sm text-text-muted min-h-[1.25rem]" aria-live="polite">
          {shown ? shown.tip : `المجموع: ${fmt(total)} ${unit}`}
        </p>
      </div>
      <div className="relative h-32 flex items-end gap-[2px] border-b border-border-light" dir="ltr" role="img"
        aria-label={`${title}: المجموع ${fmt(total)} ${unit}`}>
        {/* Recessive gridline at the maximum */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border-light" aria-hidden="true" />
        {points.map((p, i) => (
          <button
            key={p.key}
            type="button"
            aria-label={p.tip}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="flex-1 h-full flex items-end min-w-0 focus:outline-none group"
          >
            <span
              className={`w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-on-surface' : 'bg-primary-container'} group-focus-visible:ring-2 group-focus-visible:ring-primary`}
              style={{ height: p.value > 0 ? `${Math.max(3, (p.value / max) * 100)}%` : '0' }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-label-sm text-text-muted mt-1" dir="ltr">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
      <details className="mt-sm text-body-sm">
        <summary className="cursor-pointer text-text-muted">عرض كجدول</summary>
        <table className="w-full mt-xs text-start">
          <tbody>
            {points.map(p => (
              <tr key={p.key} className="border-t border-border-light">
                <td className="py-1 text-text-muted">{p.label}</td>
                <td className="py-1 text-on-surface text-end" dir="ltr">{fmt(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/**
 * P2-06 stats. Revenue is what wallets actually paid (debits minus promotion refunds), in SYP.
 * The ≈ USD figure uses the admin's display rate (new_syp_per_usd) and is shown only when that is set.
 */
export function AdminStatsPanel({ sypPerUsd }: { sypPerUsd: number | null }) {
  const [daily, setDaily] = useState<{ day: string; listings: number }[] | null>(null);
  const [monthly, setMonthly] = useState<{ month: string; revenue_syp: number }[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    Promise.all([fetchDailyListings(30), fetchRevenueMonthly(12)])
      .then(([d, m]) => { setDaily(d); setMonthly(m); })
      .catch(() => setError(true));
  }, []);

  if (error) return <p className="text-error text-body-sm">تعذّر تحميل الإحصاءات.</p>;
  if (!daily || !monthly) return <p className="text-text-muted text-body-sm">جارٍ تحميل الإحصاءات…</p>;

  const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ar-SY-u-nu-latn', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const monthLabel = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const usd = (syp: number) => (sypPerUsd && sypPerUsd > 0 ? ` ≈ $${Math.round(syp / sypPerUsd).toLocaleString('en-US')}` : '');

  const thisMonth = monthly[monthly.length - 1]?.revenue_syp ?? 0;

  return (
    <div className="flex flex-col gap-md mb-lg">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-md">
        <Bars
          testId="stats-daily-listings"
          title="الإعلانات الجديدة يومياً — آخر 30 يوماً"
          unit="إعلان"
          points={daily.map(d => ({ key: d.day, label: dayLabel(d.day), value: d.listings, tip: `${dayLabel(d.day)}: ${formatCount(d.listings, COUNT.listing)}` }))}
        />
        <Bars
          testId="stats-monthly-revenue"
          title="الإيراد المؤكد شهرياً — آخر 12 شهراً"
          unit="ل.س"
          points={monthly.map(m => ({
            key: m.month, label: monthLabel(m.month), value: m.revenue_syp,
            tip: `${monthLabel(m.month)}: ${fmt(m.revenue_syp)} ل.س${usd(m.revenue_syp)}`,
          }))}
        />
      </div>
      <p className="text-body-sm text-text-muted">
        إيراد هذا الشهر: <span className="font-bold text-on-surface">{fmt(thisMonth)} ل.س</span>
        {usd(thisMonth) && <span dir="ltr">{usd(thisMonth)}</span>}
        {' '}— ما دفعته المحافظ فعلاً (الشراء والتجديد والاشتراكات) بعد خصم المبالغ المُعادة.
        {!usd(thisMonth) && ' حدّد سعر الدولار في الإعدادات لعرض ما يعادله بالدولار.'}
      </p>
    </div>
  );
}
