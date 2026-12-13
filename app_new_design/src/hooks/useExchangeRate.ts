import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// new_syp_per_usd from system_settings (null = not set). Fetched once per page load.
let cached: Promise<number | null> | null = null;

export function loadExchangeRate(): Promise<number | null> {
  if (!cached) {
    cached = Promise.resolve(
      supabase.from('system_settings').select('value').eq('key', 'new_syp_per_usd').maybeSingle()
    )
      .then(({ data }) => {
        const n = Number(data?.value);
        return data?.value != null && Number.isFinite(n) && n > 0 ? n : null;
      })
      .catch(() => null);
  }
  return cached;
}

export function useExchangeRate(): number | null {
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    loadExchangeRate().then(r => { if (alive) setRate(r); });
    return () => { alive = false; };
  }, []);
  return rate;
}
