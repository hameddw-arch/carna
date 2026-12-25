import { COUNT, formatCount } from '../../lib/format';
import { useEffect, useState } from 'react';
import { adminCreateCampaign, fetchGovernorates, type NewAdminCampaign } from '../../lib/queries/index';
import { uploadImage, validateImage } from '../../lib/imageUpload';

const inputCls = 'w-full px-3 py-2 rounded-lg border border-border-light bg-surface text-body-md text-on-surface min-h-[44px]';
const labelCls = 'text-body-sm font-bold text-on-surface';

const PAGES: Record<NewAdminCampaign['type'], { v: string; l: string }[]> = {
  home_banner: [{ v: 'home_banner', l: 'الصفحة الرئيسية' }, { v: 'rent_home_banner', l: 'صفحة الإيجار' }],
  targeted_banner: [{ v: 'car_detail_targeted', l: 'صفحة السيارة' }, { v: 'workshops_top', l: 'دليل الورشات' }],
};

const ERRORS: Record<string, string> = {
  INVALID_CREATIVE: 'رابط الصورة غير صالح',
  EMPTY_CAMPAIGN: 'أضف صورة أو نصاً للإعلان',
  INVALID_LINK: 'الرابط يجب أن يبدأ بـ https:// أو / لصفحة داخل الموقع',
  INVALID_PAGES: 'اختر مكان الظهور',
  INVALID_START: 'تاريخ البدء يجب أن يكون خلال 90 يوماً من اليوم',
  INVALID_DAYS: 'المدة من 1 إلى 365 يوماً',
  INVALID_PRICE: 'المبلغ يجب أن يكون رقماً صحيحاً غير سالب',
  INVALID_ADVERTISER: 'اسم المعلن من 2 إلى 80 حرفاً',
  INVALID_PHONE: 'رقم الهاتف غير صالح',
  INVALID_MAKES: 'الماركات: 20 كحد أقصى',
};

const todayDamascus = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });

/** Migration 45: the admin publishes a banner for an outside advertiser (car wash, parts shop…) who paid offline. */
export function CampaignCreateForm({ onCreated, onCancel }: { onCreated: (name: string) => void; onCancel: () => void }) {
  const [type, setType] = useState<NewAdminCampaign['type']>('home_banner');
  const [pages, setPages] = useState<string[]>(['home_banner']);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [headline, setHeadline] = useState('');
  const [link, setLink] = useState('');
  const [creative, setCreative] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [govOptions, setGovOptions] = useState<string[]>([]);
  const [govs, setGovs] = useState<string[]>([]);
  const [makes, setMakes] = useState('');
  const [start, setStart] = useState(todayDamascus());
  const [days, setDays] = useState('30');
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchGovernorates(true).then(list => setGovOptions(list.map((g: { name: string }) => g.name))).catch(() => setGovOptions([]));
  }, []);

  function pickType(t: NewAdminCampaign['type']) {
    setType(t);
    setPages([PAGES[t][0].v]);
  }

  function toggle(list: string[], v: string, set: (x: string[]) => void) {
    set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!validateImage(file).valid) { setError('الصورة يجب أن تكون JPEG أو PNG أو WebP وأقل من 10MB'); return; }
    setError(null);
    setUploading(true);
    const res = await uploadImage(file);
    setUploading(false);
    if (!res?.url || !/^https:\/\//.test(res.url)) { setError('تعذّر رفع الصورة'); return; }
    setCreative(res.url);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pages.length === 0) { setError(ERRORS.INVALID_PAGES); return; }
    if (!creative && !headline.trim()) { setError(ERRORS.EMPTY_CAMPAIGN); return; }
    const d = Number(days);
    const p = Number(price);
    if (!Number.isInteger(d) || d < 1 || d > 365) { setError(ERRORS.INVALID_DAYS); return; }
    if (price.trim() === '' || !Number.isInteger(p) || p < 0) { setError(ERRORS.INVALID_PRICE); return; }
    const targeted = type === 'targeted_banner';
    const makeList = targeted ? makes.split(/[,،]/).map(m => m.trim()).filter(Boolean) : [];
    if (!window.confirm(`نشر إعلان «${name.trim()}» لمدة ${formatCount(d, COUNT.day, true)} الآن؟`)) return;
    setSaving(true);
    try {
      // Start of the chosen day in Damascus (UTC+3); today means "now".
      const startsAt = start === todayDamascus() ? null : new Date(`${start}T00:00:00+03:00`).toISOString();
      await adminCreateCampaign({
        type, pages,
        creativeUrl: creative, headline: headline.trim() || null, linkUrl: link.trim() || null,
        governorates: targeted ? govs : [], makes: makeList,
        startsAt, days: d, priceSyp: p,
        advertiserName: name.trim(), advertiserPhone: phone.trim() || null,
      });
      onCreated(name.trim());
    } catch (err) {
      console.error('admin_create_campaign failed:', err);
      setError(ERRORS[(err as { message?: string })?.message ?? ''] ?? 'تعذّر نشر الإعلان');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setError(null)} data-testid="campaign-create-form"
      className="bg-surface-container-lowest border border-border-light rounded-xl p-md flex flex-col gap-md">
      <div>
        <h3 className="font-bold text-on-surface text-body-lg">إعلان خارجي جديد</h3>
        <p className="text-body-sm text-text-muted mt-xs">لمعلن من خارج الموقع (مغسلة، قطع غيار…) اتفقت معه ودفع خارج المنصة. لا يُخصم شيء من أي محفظة، والإعلان يُنشر فوراً.</p>
      </div>

      <div className="grid gap-md sm:grid-cols-2">
        <label className="flex flex-col gap-xs">
          <span className={labelCls}>اسم المعلن *</span>
          <input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={80} className={inputCls} />
        </label>
        <label className="flex flex-col gap-xs">
          <span className={labelCls}>هاتف المعلن (للإدارة فقط)</span>
          <input value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" dir="ltr" maxLength={20} className={inputCls} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-xs">
        <legend className={labelCls}>نوع الإعلان</legend>
        <div className="grid grid-cols-2 gap-xs mt-xs">
          {([['home_banner', 'بانر عام'], ['targeted_banner', 'بانر موجّه']] as const).map(([v, l]) => (
            <label key={v} className={`flex items-center justify-center gap-xs rounded-lg border px-sm min-h-[44px] cursor-pointer text-body-sm ${type === v ? 'border-primary bg-primary-container text-on-primary-container font-bold' : 'border-border-light text-on-surface'}`}>
              <input type="radio" name="campaign-type" value={v} checked={type === v} onChange={() => pickType(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-xs">
        <legend className={labelCls}>مكان الظهور</legend>
        <div className="flex flex-wrap gap-xs mt-xs">
          {PAGES[type].map(o => (
            <label key={o.v} className="flex items-center gap-xs rounded-lg border border-border-light px-sm min-h-[44px] text-body-sm text-on-surface cursor-pointer">
              <input type="checkbox" checked={pages.includes(o.v)} onChange={() => toggle(pages, o.v, setPages)} className="accent-[#FFB800] w-4 h-4" />
              {o.l}
            </label>
          ))}
        </div>
      </fieldset>

      {type === 'targeted_banner' && (
        <>
          <fieldset className="flex flex-col gap-xs">
            <legend className={labelCls}>المحافظات (بلا اختيار = كل المحافظات)</legend>
            <div className="flex flex-wrap gap-xs mt-xs">
              {govOptions.map(g => (
                <button type="button" key={g} aria-pressed={govs.includes(g)} onClick={() => toggle(govs, g, setGovs)}
                  className={`rounded-full border px-md min-h-[40px] text-body-sm ${govs.includes(g) ? 'border-primary bg-primary-container text-on-primary-container font-bold' : 'border-border-light text-on-surface'}`}>
                  {g}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-xs">
            <span className={labelCls}>الماركات (اختياري، افصل بفاصلة)</span>
            <input value={makes} onChange={e => setMakes(e.target.value)} placeholder="مثال: تويوتا، كيا" maxLength={400} className={inputCls} />
            <span className="text-label-sm text-text-muted">يظهر الإعلان إذا طابقت المحافظة أو الماركة.</span>
          </label>
        </>
      )}

      <div className="flex flex-col gap-xs">
        <span className={labelCls}>صورة الإعلان (يُفضّل عرضها 3 أضعاف ارتفاعها)</span>
        {creative && <img src={creative} alt="معاينة الإعلان" className="w-full aspect-[3/1] object-cover rounded-lg bg-surface-container" />}
        <div className="flex gap-xs">
          <label className={`flex-1 flex items-center justify-center rounded-lg border border-dashed border-border-light min-h-[44px] text-body-sm text-on-surface cursor-pointer ${uploading ? 'opacity-50 pointer-events-none' : ''}`}>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="sr-only" data-testid="campaign-image" />
            {uploading ? 'جارٍ الرفع…' : creative ? 'تغيير الصورة' : 'اختر صورة'}
          </label>
          {creative && (
            <button type="button" onClick={() => setCreative(null)} className="rounded-lg border border-border-light px-md min-h-[44px] text-body-sm text-on-surface">إزالة</button>
          )}
        </div>
      </div>

      <label className="flex flex-col gap-xs">
        <span className={labelCls}>نص الإعلان {creative ? '(اختياري)' : '*'}</span>
        <input value={headline} onChange={e => setHeadline(e.target.value)} maxLength={120} placeholder="مثال: غسيل شامل بنصف السعر هذا الأسبوع" className={inputCls} />
      </label>

      <label className="flex flex-col gap-xs">
        <span className={labelCls}>الرابط عند الضغط (اختياري)</span>
        <input value={link} onChange={e => setLink(e.target.value)} dir="ltr" maxLength={500} placeholder="https://…" className={inputCls} />
      </label>

      <div className="grid grid-cols-3 gap-sm">
        <label className="flex flex-col gap-xs col-span-3 sm:col-span-1">
          <span className={labelCls}>يبدأ في</span>
          <input type="date" value={start} min={todayDamascus()} onChange={e => setStart(e.target.value)} required className={inputCls} />
        </label>
        <label className="flex flex-col gap-xs">
          <span className={labelCls}>المدة (يوم)</span>
          <input type="number" value={days} onChange={e => setDays(e.target.value)} min={1} max={365} required className={inputCls} />
        </label>
        <label className="flex flex-col gap-xs col-span-2 sm:col-span-1">
          <span className={labelCls}>المبلغ المتفق عليه (ل.س)</span>
          <input type="number" value={price} onChange={e => setPrice(e.target.value)} min={0} step={1} required className={inputCls} />
        </label>
      </div>

      {error && <p role="alert" className="text-error text-body-sm">{error}</p>}

      <div className="flex gap-xs">
        <button type="submit" disabled={saving || uploading}
          className="flex-1 bg-primary-container text-on-primary-container rounded-lg px-md py-2 font-bold min-h-[44px] disabled:opacity-50">
          {saving ? 'جارٍ النشر…' : 'نشر الإعلان'}
        </button>
        <button type="button" onClick={onCancel} className="flex-1 border border-border-light rounded-lg px-md py-2 min-h-[44px] text-on-surface">إلغاء</button>
      </div>
    </form>
  );
}
