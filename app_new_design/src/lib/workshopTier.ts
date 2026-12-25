import { workshopRating } from './workshopRating'

/** The paid plan a workshop has right now; null when it has none or it ended. */
export type PaidTier = 'featured' | 'gold' | null

interface Rankable { paid_tier?: PaidTier; verified?: boolean | null; rating?: number | string | null; reviews_count?: number | null }

const RANK = { gold: 2, featured: 1 } as const
const rank = (w: Rankable) => (w.paid_tier ? RANK[w.paid_tier] : 0)

/** Directory order: gold, then featured, then the rest. Each group keeps its order (rating). */
export function paidFirst<T extends Rankable>(list: T[]): T[] {
  return [...list].sort((a, b) => rank(b) - rank(a))
}

/**
 * Workshops on the home page: gold ones first (their plan promises it), then
 * verified, then those with a shown rating. When there are more gold workshops
 * than places they are shuffled, so each gets its turn.
 */
export function homeWorkshops<T extends Rankable>(list: T[], size = 6, random: () => number = Math.random): T[] {
  const gold = list.filter(w => w.paid_tier === 'gold')
  if (gold.length > size) {
    for (let i = gold.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [gold[i], gold[j]] = [gold[j], gold[i]]
    }
  }
  const score = (w: Rankable) => (w.verified ? 2 : 0) + (workshopRating(w) ? 1 : 0)
  const rest = list.filter(w => w.paid_tier !== 'gold').sort((a, b) => score(b) - score(a))
  return [...gold, ...rest].slice(0, size)
}
