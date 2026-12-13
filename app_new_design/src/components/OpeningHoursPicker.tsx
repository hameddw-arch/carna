import { useState } from 'react';

// Days in the order the week is read in Syria: Saturday first.
const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const ALL_DAY = 'على مدار 24 ساعة';
const EVERY_DAY = 'يومياً';
const SEP = '، ';
const DASH = ' – ';

// Half-hour steps, stored as minutes from midnight.
const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);

function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
}

function parseTime(label: string): number | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2}) (ص|م)$/);
  if (!match) return null;
  const h12 = Number(match[1]);
  const m = Number(match[2]);
  if (h12 < 1 || h12 > 12 || (m !== 0 && m !== 30)) return null;
  return ((h12 % 12) + (match[3] === 'م' ? 12 : 0)) * 60 + m;
}

interface Hours {
  days: boolean[];
  from: number;
  to: number;
  allDay: boolean;
}

const DEFAULT_HOURS: Hours = {
  days: [true, true, true, true, true, true, false],
  from: 9 * 60,
  to: 18 * 60,
  allDay: false,
};

function daysText(days: boolean[]): string {
  const picked = days.map((on, i) => (on ? i : -1)).filter(i => i >= 0);
  if (picked.length === 7) return EVERY_DAY;
  const contiguous = picked.length >= 3 && picked[picked.length - 1] - picked[0] === picked.length - 1;
  if (contiguous) return DAYS[picked[0]] + DASH + DAYS[picked[picked.length - 1]];
  return picked.map(i => DAYS[i]).join(SEP);
}

export function formatHours(h: Hours): string {
  if (!h.days.some(Boolean)) return '';
  const hours = h.allDay ? ALL_DAY : timeLabel(h.from) + DASH + timeLabel(h.to);
  return daysText(h.days) + SEP + hours;
}

// Reads back text this picker wrote. Anything else (older free text) gives null.
export function parseHours(text: string): Hours | null {
  const parts = text.split(SEP);
  if (parts.length < 2) return null;
  const hoursPart = parts.pop()!;
  const days = Array(7).fill(false) as boolean[];

  if (parts.length === 1 && parts[0] === EVERY_DAY) {
    days.fill(true);
  } else if (parts.length === 1 && parts[0].includes(DASH)) {
    const [a, b] = parts[0].split(DASH).map(d => DAYS.indexOf(d));
    if (a < 0 || b < a) return null;
    for (let i = a; i <= b; i++) days[i] = true;
  } else {
    for (const d of parts) {
      const i = DAYS.indexOf(d);
      if (i < 0) return null;
      days[i] = true;
    }
  }

  if (hoursPart === ALL_DAY) return { days, from: DEFAULT_HOURS.from, to: DEFAULT_HOURS.to, allDay: true };
  const [fromLabel, toLabel] = hoursPart.split(DASH);
  const from = parseTime(fromLabel ?? '');
  const to = parseTime(toLabel ?? '');
  if (from === null || to === null) return null;
  return { days, from, to, allDay: false };
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  selectClassName?: string;
}

/** Working days and hours as buttons and lists; writes one consistent text. */
export default function OpeningHoursPicker({ value, onChange, selectClassName = '' }: Props) {
  const parsed = value ? parseHours(value) : null;
  // Free text saved before this picker existed stays until the owner changes something.
  const [legacy] = useState(value && !parsed ? value : null);
  const [hours, setHours] = useState<Hours>(parsed ?? DEFAULT_HOURS);

  const update = (next: Hours) => {
    setHours(next);
    onChange(formatHours(next));
  };

  const toggleDay = (i: number) => {
    const days = [...hours.days];
    days[i] = !days[i];
    update({ ...hours, days });
  };

  const preview = formatHours(hours);
  const showingLegacy = legacy !== null && value === legacy;

  return (
    <div className="flex flex-col gap-sm">
      <div className="flex flex-wrap gap-xs">
        {DAYS.map((day, i) => (
          <button
            key={day}
            type="button"
            onClick={() => toggleDay(i)}
            aria-pressed={hours.days[i]}
            className={`px-sm py-1 rounded-full border text-sm font-bold transition-colors ${
              hours.days[i]
                ? 'bg-accent-yellow border-accent-yellow text-black'
                : 'bg-transparent border-border-light text-on-surface-variant hover:border-accent-yellow'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-sm">
        <label className="flex items-center gap-xs text-sm">
          <span className="text-on-surface-variant">من</span>
          <select
            value={hours.from}
            disabled={hours.allDay}
            onChange={e => update({ ...hours, from: Number(e.target.value) })}
            className={`${selectClassName} disabled:opacity-50`}
          >
            {TIMES.map(t => <option key={t} value={t}>{timeLabel(t)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-xs text-sm">
          <span className="text-on-surface-variant">إلى</span>
          <select
            value={hours.to}
            disabled={hours.allDay}
            onChange={e => update({ ...hours, to: Number(e.target.value) })}
            className={`${selectClassName} disabled:opacity-50`}
          >
            {TIMES.map(t => <option key={t} value={t}>{timeLabel(t)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-xs text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={hours.allDay}
            onChange={e => update({ ...hours, allDay: e.target.checked })}
            className="accent-accent-yellow"
          />
          <span>مفتوح 24 ساعة</span>
        </label>
      </div>

      <p className="text-sm text-on-surface-variant">
        {!value && preview
          ? <span>لم تُحدَّد أوقات العمل بعد. اختر الأيام والساعات لحفظها.</span>
          : showingLegacy
          ? <>الدوام المحفوظ: <span className="font-bold text-on-surface">{legacy}</span> — غيّر الأيام أو الساعات لاستبداله.</>
          : preview
            ? <>سيظهر للعملاء: <span className="font-bold text-on-surface">{preview}</span></>
            : <span className="text-error">اختر يوم عمل واحداً على الأقل.</span>}
      </p>
    </div>
  );
}
