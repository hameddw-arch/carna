import { useEffect, useState } from 'react';
import { fetchPlans, type Plan } from '../lib/queries/index';

// Plans change rarely: one request per audience per page load (same pattern as useSiteSettings).
const cache = new Map<Plan['audience'], Promise<Plan[]>>();
function loadPlans(audience: Plan['audience']) {
  let p = cache.get(audience);
  if (!p) {
    p = fetchPlans(audience);
    cache.set(audience, p);
    p.catch(() => cache.delete(audience));
  }
  return p;
}

export function usePlans(audience: Plan['audience']) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(false);
    loadPlans(audience)
      .then(p => { if (alive) setPlans(p); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [audience, attempt]);
  return { plans, error, retry: () => setAttempt(a => a + 1) };
}
