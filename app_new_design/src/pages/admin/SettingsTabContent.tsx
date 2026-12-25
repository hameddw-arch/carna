import { useState } from 'react';
import Icon from '../../components/Icon';
import { PaymentMethodsEditor } from './PaymentMethodsEditor';

const inputClass = 'px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface w-full sm:w-56';

/** Commits on blur or Enter, never per keystroke. `parse` returns undefined to reject the text. */
function BlurInput<T>({ value, toText, parse, onSave, label, inputMode, placeholder, dir = 'ltr', invalidMessage }: {
  value: unknown;
  toText: (v: unknown) => string;
  parse: (text: string) => T | undefined;
  onSave: (v: T) => void;
  label: string;
  inputMode?: 'decimal' | 'numeric' | 'tel' | 'text';
  placeholder?: string;
  dir?: 'ltr' | 'rtl';
  invalidMessage: string;
}) {
  const initial = toText(value);
  const [text, setText] = useState(initial);
  const commit = () => {
    const trimmed = text.trim();
    if (trimmed === initial) return;
    const parsed = parse(trimmed);
    if (parsed === undefined) { alert(invalidMessage); setText(initial); return; }
    onSave(parsed);
  };
  return (
    <input
      type="text"
      inputMode={inputMode}
      dir={dir}
      placeholder={placeholder}
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      className={inputClass}
    />
  );
}

const numText = (v: unknown) => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '');
const strText = (v: unknown) => (typeof v === 'string' ? v : '');

/** P1-02: new Syrian pounds per US dollar. Empty means «no rate» (no converted price is shown). */
const parseRate = (t: string): number | null | undefined => {
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const parseWholeNumber = (t: string): number | undefined => {
  const n = Number(t);
  return t !== '' && Number.isInteger(n) && n >= 0 ? n : undefined;
};
/** Syrian or international phone number: digits with an optional leading +. Empty clears it. */
const parsePhone = (t: string): string | null | undefined => {
  if (t === '') return null;
  const compact = t.replace(/[\s-]/g, '');
  return /^\+?[0-9]{7,15}$/.test(compact) ? compact : undefined;
};

const LABELS: Record<string, string> = {
  new_syp_per_usd: 'سعر الدولار بالليرة الجديدة (للعرض فقط)',
  admin_whatsapp: 'واتساب الإدارة (لطلبات الشحن والاستفسارات)',
  support_phone: 'هاتف الدعم',
  free_ads_limit: 'عدد الإعلانات المجانية لكل مستخدم',
  premium_ad_price: 'سعر الإعلان المميز (ل.س)',
  wallet_min_topup_syp: 'أقل مبلغ شحن للمحفظة (ل.س)',
  wallet_max_topup_syp: 'أعلى مبلغ شحن للمحفظة (ل.س)',
  allow_registrations: 'السماح بالتسجيل',
  site_maintenance: 'وضع الصيانة',
};

const SOCIAL: { key: string; label: string; icon: string }[] = [
  { key: 'facebook', label: 'فيسبوك', icon: 'share' },
  { key: 'instagram', label: 'إنستغرام', icon: 'photo_camera' },
  { key: 'telegram', label: 'تيليغرام', icon: 'send' },
  { key: 'youtube', label: 'يوتيوب', icon: 'share' },
  { key: 'tiktok', label: 'تيك توك', icon: 'share' },
  { key: 'x', label: 'إكس', icon: 'share' },
];

/** social_links: only https addresses are saved (useSiteSettings ignores anything else too). */
function SocialLinksEditor({ value, onSave }: { value: unknown; onSave: (v: Record<string, string>) => void }) {
  const current = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const [draft, setDraft] = useState<Record<string, string>>(
    Object.fromEntries(SOCIAL.map(s => [s.key, typeof current[s.key] === 'string' ? (current[s.key] as string) : ''])));
  const save = () => {
    const next: Record<string, string> = {};
    for (const s of SOCIAL) {
      const v = (draft[s.key] ?? '').trim();
      if (!v) continue;
      try {
        const u = new URL(v);
        if (u.protocol !== 'https:') throw new Error('not https');
        next[s.key] = u.toString();
      } catch {
        alert(`رابط ${s.label} يجب أن يبدأ بـ https://`);
        return;
      }
    }
    onSave(next);
  };
  return (
    <div className="flex flex-col gap-sm">
      {SOCIAL.map(s => (
        <label key={s.key} className="flex flex-col sm:flex-row sm:items-center gap-xs text-body-sm text-on-surface">
          <span className="flex items-center gap-xs sm:w-28"><Icon name={s.icon} className="text-[18px] text-text-muted" />{s.label}</span>
          <input type="url" dir="ltr" placeholder="https://" value={draft[s.key]}
            onChange={e => setDraft(prev => ({ ...prev, [s.key]: e.target.value }))}
            className="flex-1 min-w-0 px-3 py-2 rounded border border-border-light bg-surface text-body-sm text-on-surface" />
        </label>
      ))}
      <button onClick={save} className="self-start flex items-center gap-xs bg-primary-container text-on-primary-container px-md py-2 rounded font-bold text-sm min-h-[44px]">
        <Icon name="save" className="text-[18px]" /> حفظ الروابط
      </button>
    </div>
  );
}

interface SettingsTabContentProps {
  systemSettings: any[];
  governorates: any[];
  newGovName: string;
  onNewGovNameChange: (name: string) => void;
  onAddGovernorate: () => void;
  onToggleGovStatus: (id: string, currentState: boolean, name: string) => void;
  onDeleteGov: (id: string, name: string) => void;
  onUpdateSetting: (key: string, value: any, desc: string) => void;
  onAddLog: (action: string, type: string, color: string, icon: string) => void;
}

const ORDER = ['admin_whatsapp', 'support_phone', 'new_syp_per_usd', 'wallet_min_topup_syp', 'wallet_max_topup_syp',
  'free_ads_limit', 'premium_ad_price', 'allow_registrations', 'site_maintenance'];

export function SettingsTabContent({
  systemSettings,
  governorates,
  newGovName,
  onNewGovNameChange,
  onAddGovernorate,
  onToggleGovStatus,
  onDeleteGov,
  onUpdateSetting,
  onAddLog
}: SettingsTabContentProps) {
  const byKey = new Map<string, any>(systemSettings.map(s => [s.key, s]));
  const label = (s: any) => LABELS[s.key] ?? s.description ?? s.key;
  // payment_methods and social_links have their own editors; the rest are scalars.
  const scalars = systemSettings
    .filter(s => s.key !== 'payment_methods' && s.key !== 'social_links' && (s.value === null || typeof s.value !== 'object'))
    .sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99));
  const social = byKey.get('social_links');

  const field = (s: any) => {
    const save = (v: unknown) => onUpdateSetting(s.key, v, label(s));
    if (typeof s.value === 'boolean' || s.value === 'true' || s.value === 'false') {
      const on = s.value === true || s.value === 'true';
      return <input type="checkbox" aria-label={label(s)} checked={on} onChange={(e) => save(e.target.checked)} className="w-5 h-5 rounded cursor-pointer" />;
    }
    if (s.key === 'new_syp_per_usd') {
      return <BlurInput value={s.value} toText={numText} parse={parseRate} onSave={save} label={label(s)} inputMode="decimal"
        placeholder="غير محدد" invalidMessage="أدخل رقماً أكبر من صفر أو اتركه فارغاً" />;
    }
    if (s.key === 'admin_whatsapp' || s.key === 'support_phone') {
      return <BlurInput value={s.value} toText={strText} parse={parsePhone} onSave={save} label={label(s)} inputMode="tel"
        placeholder="+9639…" invalidMessage="أدخل رقماً صحيحاً (أرقام فقط مع + اختيارية) أو اتركه فارغاً" />;
    }
    if (typeof s.value === 'number' || s.value === null) {
      return <BlurInput value={s.value} toText={numText} parse={parseWholeNumber} onSave={save} label={label(s)} inputMode="numeric"
        invalidMessage="أدخل عدداً صحيحاً موجباً" />;
    }
    return <BlurInput value={s.value} toText={strText} parse={(t) => t} onSave={save} label={label(s)} dir="rtl" invalidMessage="" />;
  };

  return (
    <div className="space-y-lg">
      {/* Platform Settings */}
      <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
        <div className="p-md border-b border-border-light">
          <h2 className="font-headline-sm text-headline-sm">إعدادات المنصة</h2>
          <p className="text-body-sm text-text-muted mt-xs">تُحفظ القيمة عند مغادرة الحقل.</p>
        </div>
        <div className="p-md space-y-sm">
          {scalars.map(setting => (
            <div key={setting.id ?? setting.key} data-testid={`setting-${setting.key}`} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-xs p-sm bg-surface-container-low rounded-lg">
              <span className="font-label-lg font-bold text-on-surface">{label(setting)}</span>
              {field(setting)}
            </div>
          ))}
        </div>
      </div>

      {social && (
        <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
          <div className="p-md border-b border-border-light">
            <h2 className="font-headline-sm text-headline-sm">روابط التواصل الاجتماعي</h2>
            <p className="text-body-sm text-text-muted mt-xs">تظهر في تذييل الموقع. اترك الحقل فارغاً لإخفاء المنصة.</p>
          </div>
          <div className="p-md">
            <SocialLinksEditor value={social.value} onSave={(v) => onUpdateSetting('social_links', v, 'روابط التواصل الاجتماعي')} />
          </div>
        </div>
      )}

      <PaymentMethodsEditor onAddLog={onAddLog} />

      {/* Governorates Management */}
      <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden shadow-sm">
        <div className="p-md border-b border-border-light">
          <h2 className="font-headline-sm text-headline-sm">إدارة المحافظات</h2>
        </div>
        <div className="p-md space-y-md">
          <div className="flex gap-md">
            <input
              type="text"
              placeholder="أضف محافظة جديدة"
              value={newGovName}
              onChange={(e) => onNewGovNameChange(e.target.value)}
              className="flex-grow px-md py-sm rounded border border-border-light text-body-sm"
            />
            <button
              onClick={onAddGovernorate}
              className="bg-primary-container text-on-primary-container px-md py-sm rounded hover:bg-primary/90 transition-colors font-bold text-sm"
            >
              إضافة
            </button>
          </div>

          <div className="space-y-2">
            {governorates.map(gov => (
              <div key={gov.id} className="flex justify-between items-center p-sm bg-surface-container-low rounded-lg">
                <span className="font-label-lg">{gov.name}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => onToggleGovStatus(gov.id, gov.is_active, gov.name)}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-tertiary hover:text-primary transition-colors"
                    title={gov.is_active ? 'تعطيل' : 'تفعيل'}
                    aria-label={gov.is_active ? 'تعطيل' : 'تفعيل'}
                  >
                    <Icon name={gov.is_active ? 'check_circle' : 'block'} className="text-[20px]" />
                  </button>
                  <button
                    onClick={() => onDeleteGov(gov.id, gov.name)}
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-tertiary hover:text-error transition-colors"
                    title="حذف"
                    aria-label="حذف"
                  >
                    <Icon name="delete" className="text-[20px]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
