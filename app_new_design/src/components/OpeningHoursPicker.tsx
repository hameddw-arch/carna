import { useState } from 'react';
import { DAYS, TIMES, timeLabel, DEFAULT_HOURS, formatHours, parseHours, type Hours } from '../lib/openingHours';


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
            className={`px-sm min-h-11 rounded-lg border text-sm font-bold transition-colors ${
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
            className={`min-h-11 ${selectClassName} disabled:opacity-50`}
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
            className={`min-h-11 ${selectClassName} disabled:opacity-50`}
          >
            {TIMES.map(t => <option key={t} value={t}>{timeLabel(t)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-xs min-h-11 text-sm cursor-pointer">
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
