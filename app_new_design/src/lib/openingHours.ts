// Opening-hours text format shared by the picker and the pages.

// Days in the order the week is read in Syria: Saturday first.
export const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
export const ALL_DAY = 'على مدار 24 ساعة';
export const EVERY_DAY = 'يومياً';
export const SEP = '، ';
export const DASH = ' – ';

// Half-hour steps, stored as minutes from midnight.
export const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);

export function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
}

export function parseTime(label: string): number | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2}) (ص|م)$/);
  if (!match) return null;
  const h12 = Number(match[1]);
  const m = Number(match[2]);
  if (h12 < 1 || h12 > 12 || (m !== 0 && m !== 30)) return null;
  return ((h12 % 12) + (match[3] === 'م' ? 12 : 0)) * 60 + m;
}

export interface Hours {
  days: boolean[];
  from: number;
  to: number;
  allDay: boolean;
}

export const DEFAULT_HOURS: Hours = {
  days: [true, true, true, true, true, true, false],
  from: 9 * 60,
  to: 18 * 60,
  allDay: false,
};

export function daysText(days: boolean[]): string {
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
