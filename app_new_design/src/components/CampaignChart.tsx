import { useState } from 'react';

export interface ChartDay { day: string; value: number }

const W = 300, H = 72, BAR = 8, STEP = W / 30;

function dayLabel(day: string) {
  return new Date(`${day}T12:00:00`).toLocaleDateString('ar-SY-u-nu-latn', { day: 'numeric', month: 'short' });
}

/**
 * One measure over the last 30 days, oldest on the left. Bar colours come from
 * the dataviz validator (#A87700 light / #C98F00 dark pass lightness + 3:1 contrast).
 * Hover, focus or tap a day to read its value; the table under the chart has every day.
 */
export default function CampaignChart({ days, label }: { days: ChartDay[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map(d => d.value));
  const total = days.reduce((a, d) => a + d.value, 0);
  const shown = hover != null ? days[hover] : null;

  return (
    <figure className="m-0">
      <figcaption className="flex justify-between items-baseline text-label-sm text-on-surface-variant mb-1 min-h-5">
        <span>{label} يومياً، آخر 30 يوماً</span>
        <span className="font-bold text-on-surface" aria-live="polite">
          {shown ? `${dayLabel(shown.day)}: ${shown.value.toLocaleString('ar-SY-u-nu-latn')}` : `المجموع ${total.toLocaleString('ar-SY-u-nu-latn')}`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-20 block" role="img"
        aria-label={`${label}: المجموع ${total} خلال 30 يوماً`} onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="stroke-border-light dark:stroke-gray-700" strokeWidth="1" />
        {days.map((d, i) => {
          const h = d.value ? Math.max(2, (d.value / max) * (H - 4)) : 0;
          const x = i * STEP + (STEP - BAR) / 2, y = H - 1 - h, r = Math.min(2, h / 2);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={i * STEP} y="0" width={STEP} height={H} fill="transparent" />
              {h > 0 && (
                <path d={`M${x},${H - 1} V${y + r} Q${x},${y} ${x + r},${y} H${x + BAR - r} Q${x + BAR},${y} ${x + BAR},${y + r} V${H - 1} Z`}
                  className={`fill-[#A87700] dark:fill-[#C98F00] ${hover === i ? 'opacity-100' : hover != null ? 'opacity-60' : ''}`} />
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-label-sm text-on-surface-variant mt-1" style={{ direction: 'ltr' }}>
        <span>{dayLabel(days[0].day)}</span><span>{dayLabel(days[days.length - 1].day)}</span>
      </div>
      <details className="mt-2 text-label-sm">
        <summary className="cursor-pointer text-on-surface-variant">عرض الأرقام كجدول</summary>
        <table className="w-full mt-2 text-start">
          <thead><tr className="text-on-surface-variant"><th className="text-start font-normal py-1">اليوم</th><th className="text-start font-normal py-1">{label}</th></tr></thead>
          <tbody>
            {days.filter(d => d.value > 0).reverse().map(d => (
              <tr key={d.day} className="border-t border-border-light"><td className="py-1">{dayLabel(d.day)}</td><td className="py-1">{d.value.toLocaleString('ar-SY-u-nu-latn')}</td></tr>
            ))}
            {total === 0 && <tr><td colSpan={2} className="py-1 text-on-surface-variant">لا شيء مسجّل بعد.</td></tr>}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
