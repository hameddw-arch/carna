import type { Plan, MySubscription } from './queries/index';

export function formatPlanPrice(plan: Pick<Plan, 'price_usd'>) {
  return plan.price_usd === 0 ? 'مجاناً' : `${plan.price_usd.toLocaleString('en-US')}$`;
}

/** Whole days until `endsAt` (never negative); null when there is no end date. */
export function daysUntil(endsAt: string | null) {
  return endsAt ? Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000)) : null;
}

export function isLiveSubscription(s: Pick<MySubscription, 'status' | 'ends_at'>) {
  return s.status === 'active' && (!s.ends_at || new Date(s.ends_at) > new Date());
}
