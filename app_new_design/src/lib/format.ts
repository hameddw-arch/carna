// Shared number / price / distance formatting. Western digits with thousands
// separators everywhere (en-US), Arabic unit labels.

/** Keeps a number and its unit on one line. */
const NBSP = '\u00a0'

export type Currency = 'USD' | 'SYP'

export const CURRENCY_LABELS: Record<Currency, string> = {
  USD: 'دولار',
  SYP: 'ليرة سورية جديدة',
}

export function isCurrency(v: unknown): v is Currency {
  return v === 'USD' || v === 'SYP'
}

export function formatNumber(n: number | null | undefined, maxFractionDigits = 0): string {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: maxFractionDigits })
}

/** Wallet / plan amounts: «25,000 ل.س» (0 allowed). All money is in new SYP since 2026-12-19. */
export function formatSyp(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(Number(amount))) return '—'
  return `${formatNumber(amount)}${NBSP}ل.س`
}

/** «+25,000 ل.س» / «−25,000 ل.س». The left-to-right mark keeps the sign in front of the digits in Arabic text. */
export function formatSignedSyp(amount: number, sign: '+' | '−' | ''): string {
  return sign ? `\u200e${sign}${formatSyp(amount)}` : formatSyp(amount)
}

/** «$6,800» or «680,000 ل.س». Returns «—» when the amount is missing. */
export function formatPrice(amount: number | null | undefined, currency: Currency | string | null | undefined): string {
  if (amount == null || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return '—'
  const cur: Currency = currency === 'USD' ? 'USD' : 'SYP'
  return cur === 'USD'
    ? `$${formatNumber(amount, 2)}`
    : `${formatNumber(amount)}${NBSP}ل.س`
}

/**
 * The same amount in the other currency, using new_syp_per_usd from
 * system_settings. Returns null when the rate is not set (nothing is shown).
 */
export function formatPriceAlt(
  amount: number | null | undefined,
  currency: Currency | string | null | undefined,
  sypPerUsd: number | null | undefined,
): string | null {
  if (!sypPerUsd || sypPerUsd <= 0 || amount == null || Number(amount) <= 0) return null
  if (currency === 'USD') return `≈ ${formatPrice(Math.round(Number(amount) * sypPerUsd), 'SYP')}`
  return `≈ ${formatPrice(Math.round(Number(amount) / sypPerUsd), 'USD')}`
}

/** «85,000 كم», or «—» when unknown. */
export function formatKm(km: number | null | undefined): string {
  if (km == null || !Number.isFinite(Number(km))) return '—'
  return `${formatNumber(km)}${NBSP}كم`
}

/** Arabic forms of a counted noun. `one` stands after 100, 200…; `two` is [subject, after a preposition]. */
export interface CountForms { one: string; single: string; two: [string, string]; few: string; many: string }

export const COUNT = {
  day: { one: 'يوم', single: 'يوم واحد', two: ['يومان', 'يومين'], few: 'أيام', many: 'يوماً' },
  week: { one: 'أسبوع', single: 'أسبوع واحد', two: ['أسبوعان', 'أسبوعين'], few: 'أسابيع', many: 'أسبوعاً' },
  month: { one: 'شهر', single: 'شهر واحد', two: ['شهران', 'شهرين'], few: 'أشهر', many: 'شهراً' },
  hour: { one: 'ساعة', single: 'ساعة واحدة', two: ['ساعتان', 'ساعتين'], few: 'ساعات', many: 'ساعة' },
  car: { one: 'سيارة', single: 'سيارة واحدة', two: ['سيارتان', 'سيارتين'], few: 'سيارات', many: 'سيارة' },
  workshop: { one: 'ورشة', single: 'ورشة واحدة', two: ['ورشتان', 'ورشتين'], few: 'ورش', many: 'ورشة' },
  review: { one: 'تقييم', single: 'تقييم واحد', two: ['تقييمان', 'تقييمين'], few: 'تقييمات', many: 'تقييماً' },
  view: { one: 'مشاهدة', single: 'مشاهدة واحدة', two: ['مشاهدتان', 'مشاهدتين'], few: 'مشاهدات', many: 'مشاهدة' },
  photo: { one: 'صورة', single: 'صورة واحدة', two: ['صورتان', 'صورتين'], few: 'صور', many: 'صورة' },
  listing: { one: 'إعلان', single: 'إعلان واحد', two: ['إعلانان', 'إعلانين'], few: 'إعلانات', many: 'إعلاناً' },
} satisfies Record<string, CountForms>

/** «يوم واحد», «يومان», «5 أيام», «30 يوماً», «100 يوم». afterPrep: «لمدة يومين». */
export function formatCount(n: number, forms: CountForms, afterPrep = false): string {
  if (n === 1) return forms.single
  if (n === 2) return forms.two[afterPrep ? 1 : 0]
  const rest = Math.abs(n) % 100
  const word = rest >= 3 && rest <= 10 ? forms.few : rest >= 11 ? forms.many : forms.one
  return `${formatNumber(n)}${NBSP}${word}`
}
