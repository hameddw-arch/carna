import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Public contact / payment settings from system_settings. Anything not set is
// null and the matching button or line is hidden: no placeholder numbers.
export interface PaymentMethod {
  id: string;
  name: string;
  icon?: string;
  number?: string;
  instructions: string;
}

export interface SiteSettings {
  admin_whatsapp: string | null;
  support_phone: string | null;
  payment_methods: PaymentMethod[];
  social_links: Record<string, string>;
}

const EMPTY: SiteSettings = { admin_whatsapp: null, support_phone: null, payment_methods: [], social_links: {} };
const KEYS = ['admin_whatsapp', 'support_phone', 'payment_methods', 'social_links'];

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

function parse(rows: { key: string; value: unknown }[]): SiteSettings {
  const m = new Map(rows.map(r => [r.key, r.value]));
  const methods = Array.isArray(m.get('payment_methods')) ? (m.get('payment_methods') as any[]) : [];
  const social = m.get('social_links');
  return {
    admin_whatsapp: text(m.get('admin_whatsapp')),
    support_phone: text(m.get('support_phone')),
    payment_methods: methods
      .filter(p => p && text(p.id) && text(p.name) && text(p.instructions))
      .map(p => ({ id: p.id, name: p.name, icon: text(p.icon) ?? undefined, number: text(p.number) ?? undefined, instructions: p.instructions })),
    social_links: social && typeof social === 'object' && !Array.isArray(social)
      ? Object.fromEntries(Object.entries(social as Record<string, unknown>).filter(([, v]) => text(v) && /^https:\/\//.test(String(v))) as [string, string][])
      : {},
  };
}

let cached: Promise<SiteSettings> | null = null;

export function loadSiteSettings(): Promise<SiteSettings> {
  if (!cached) {
    cached = Promise.resolve(supabase.from('system_settings').select('key, value').in('key', KEYS))
      .then(({ data }) => parse((data ?? []) as { key: string; value: unknown }[]))
      .catch(() => EMPTY);
  }
  return cached;
}

/** null while loading. */
export function useSiteSettings(): SiteSettings | null {
  const [s, setS] = useState<SiteSettings | null>(null);
  useEffect(() => {
    let alive = true;
    loadSiteSettings().then(v => { if (alive) setS(v); });
    return () => { alive = false; };
  }, []);
  return s;
}

/** wa.me link for a Syrian number written locally (09…) or internationally; null if empty. */
export function whatsappLink(raw: string | null | undefined): string | null {
  const d = (raw ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (d.length < 8) return null;
  const intl = d.startsWith('963') ? d : '963' + d.replace(/^0/, '');
  return `https://wa.me/${intl}`;
}
