import { useEffect, useState } from 'react';
import Icon from '../../components/Icon';
import { adminBroadcast, fetchBroadcasts, type BroadcastAudience, type BroadcastRow } from '../../lib/queries/adminTools';

const AUDIENCES: { v: BroadcastAudience; l: string; hint: string }[] = [
  { v: 'all', l: 'كل المستخدمين', hint: 'كل الحسابات غير المحظورة' },
  { v: 'sellers', l: 'البائعون', hint: 'من لديه إعلان معروض الآن' },
  { v: 'workshops', l: 'أصحاب الورشات', hint: 'من لديه ورشة مفعّلة' },
  { v: 'rental_offices', l: 'مكاتب التأجير', hint: 'المكاتب المعتمدة' },
];
const label = (a: BroadcastAudience) => AUDIENCES.find(x => x.v === a)?.l ?? a;

const ERRORS: Record<string, string> = {
  TOO_SOON: 'أُرسل إشعار عام قبل أقل من 5 دقائق. انتظر قليلاً ثم أعد المحاولة.',
  INVALID_TEXT: 'النص بين 5 و300 حرف.',
};

const fmt = (iso: string) => new Date(iso).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** One notification (bell + push for subscribers) to every user of an audience (migration 46). */
export function BroadcastTabContent({ onAddLog }: { onAddLog: (action: string, type: string, color: string, icon: string) => void }) {
  const [audience, setAudience] = useState<BroadcastAudience>('all');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [history, setHistory] = useState<BroadcastRow[] | null>(null);

  const loadHistory = () => fetchBroadcasts().then(setHistory).catch(() => setHistory([]));
  useEffect(() => { loadHistory(); }, []);

  const len = text.trim().length;

  async function send() {
    if (len < 5 || len > 300) return;
    if (!window.confirm(`إرسال هذا الإشعار إلى «${label(audience)}»؟ لا يمكن سحبه بعد الإرسال.`)) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await adminBroadcast(audience, text);
      setResult(r.recipients === 0 ? 'لا يوجد مستخدمون في هذه الفئة؛ لم يُرسل شيء.' : `أُرسل إلى ${r.recipients} مستخدم.`);
      onAddLog(`إشعار عام إلى «${label(audience)}» (${r.recipients})`, 'create', 'blue', 'campaign');
      setText('');
      loadHistory();
    } catch (err) {
      const msg = (err as { message?: string })?.message ?? '';
      setResult(ERRORS[msg] ?? 'تعذّر الإرسال.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-md">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">إشعار عام</h2>
        <p className="text-body-sm text-text-muted mt-xs">يظهر في جرس الإشعارات، ويصل كإشعار على الهاتف لمن فعّل الإشعارات. إشعار واحد كل 5 دقائق.</p>
      </div>

      <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
        <legend className="text-body-sm text-text-muted mb-xs">إلى من؟</legend>
        {AUDIENCES.map(a => (
          <label key={a.v} className={`flex items-start gap-sm p-sm rounded-xl border cursor-pointer min-h-[44px] ${audience === a.v ? 'border-primary bg-primary-container/20' : 'border-border-light'}`}>
            <input type="radio" name="audience" value={a.v} checked={audience === a.v} onChange={() => setAudience(a.v)} className="mt-1 accent-[#FFB800]" />
            <span>
              <span className="block font-bold text-on-surface text-body-md">{a.l}</span>
              <span className="block text-body-sm text-text-muted">{a.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-text-muted">نص الإشعار</span>
        <textarea rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} data-testid="broadcast-text"
          placeholder="مثال: صيانة مجدولة للموقع الليلة من الساعة 2 حتى 3 فجراً."
          className="w-full px-3 py-2 rounded-lg border border-border-light bg-surface text-body-md text-on-surface" />
        <span className={`text-label-sm self-end ${len > 300 ? 'text-error' : 'text-text-muted'}`}>{len}/300</span>
      </label>

      <button onClick={send} disabled={busy || len < 5 || len > 300} data-testid="broadcast-send"
        className="min-h-[48px] rounded-lg px-md font-bold bg-primary-container text-on-primary-container disabled:opacity-50 inline-flex items-center justify-center gap-xs">
        <Icon name="send" className="text-[18px]" /> {busy ? 'جارٍ الإرسال…' : 'إرسال'}
      </button>
      {result && <p role="status" data-testid="broadcast-result" className="text-body-md text-on-surface">{result}</p>}

      <section className="flex flex-col gap-sm mt-md">
        <h3 className="font-headline-sm text-headline-sm text-on-surface">آخر الإشعارات العامة</h3>
        {!history ? <p className="text-text-muted">جارٍ التحميل…</p>
          : history.length === 0 ? <p className="text-text-muted">لم يُرسل أي إشعار عام بعد.</p>
          : (
            <ul className="flex flex-col gap-xs">
              {history.map(h => (
                <li key={h.id} data-testid="broadcast-history-row" className="bg-surface-container-lowest border border-border-light rounded-xl p-sm flex flex-col gap-1">
                  <p className="text-body-md text-on-surface whitespace-pre-line break-words">{h.body}</p>
                  <p className="text-body-sm text-text-muted">{label(h.audience)} · {h.recipients} مستخدم · {fmt(h.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
