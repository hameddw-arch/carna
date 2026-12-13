// A workshop rating is shown only after enough real reviews (P1-06).
export const MIN_REVIEWS_FOR_RATING = 3;

export function workshopRating(s: { rating?: number | string | null; reviews_count?: number | null }): { value: string; count: number } | null {
  const count = Number(s.reviews_count ?? 0);
  const value = Number(s.rating);
  if (count < MIN_REVIEWS_FOR_RATING || !Number.isFinite(value) || value <= 0) return null;
  return { value: value.toFixed(1), count };
}

export const NEW_WORKSHOP_LABEL = 'جديدة على كارنا';
