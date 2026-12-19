// Shared number / price / distance formatting. Western digits with thousands
// separators everywhere (en-US), Arabic unit labels.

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
  return `${formatNumber(amount)} ل.س`
}

/** «$6,800» or «680,000 ل.س». Returns «—» when the amount is missing. */
export function formatPrice(amount: number | null | undefined, currency: Currency | string | null | undefined): string {
  if (amount == null || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return '—'
  const cur: Currency = currency === 'USD' ? 'USD' : 'SYP'
  return cur === 'USD'
    ? `$${formatNumber(amount, 2)}`
    : `${formatNumber(amount)} ل.س`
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
  return `${formatNumber(km)} كم`
}
