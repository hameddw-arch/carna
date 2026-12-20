import { useEffect, useRef } from 'react';
import { logAdEvent } from './queries/promotions';

/**
 * One `impression` when half of the ad is on screen, once per mount (= per page view).
 * P2-02: IntersectionObserver at 50%.
 */
export function useImpression(promotionId: string | null | undefined, page: string, governorate?: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !promotionId) return;
    let sent = false;
    const io = new IntersectionObserver(entries => {
      if (!sent && entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.5)) {
        sent = true;
        logAdEvent(promotionId, 'impression', page, governorate);
        io.disconnect();
      }
    }, { threshold: [0.5] });
    io.observe(el);
    return () => io.disconnect();
  }, [promotionId, page, governorate]);
  return ref;
}
