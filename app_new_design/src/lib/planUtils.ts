import type { Plan, MySubscription } from './queries/index';
import { formatSyp } from './format';

export function formatPlanPrice(plan: Pick<Plan, 'price_syp'>) {
  return plan.price_syp === 0 ? 'مجاناً' : formatSyp(plan.price_syp);
}

/** Whole days until `endsAt` (never negative); null when there is no end date. */
export function daysUntil(endsAt: string | null) {
  return endsAt ? Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000)) : null;
}

export function isLiveSubscription(s: Pick<MySubscription, 'status' | 'ends_at'>) {
  return s.status === 'active' && (!s.ends_at || new Date(s.ends_at) > new Date());
}
