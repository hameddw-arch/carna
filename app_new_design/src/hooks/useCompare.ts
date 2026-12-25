import { useMemo, useSyncExternalStore } from 'react';
import { getCompare } from '../lib/compare';

const subscribe = (onChange: () => void) => {
  window.addEventListener('compare-change', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener('compare-change', onChange);
    window.removeEventListener('storage', onChange);
  };
};
// A string, so an unchanged list keeps the same snapshot.
const snapshot = () => getCompare().join(',');

/** Ids of the cars picked for comparison, kept up to date in every component. */
export function useCompare(): string[] {
  const joined = useSyncExternalStore(subscribe, snapshot, () => '');
  return useMemo(() => (joined ? joined.split(',') : []), [joined]);
}
