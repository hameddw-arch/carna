import { useEffect, useState } from 'react';
import Icon from './Icon';
import { fetchReceiptUrl } from '../lib/imageUpload';

// P2-05: a top-up receipt lives in the Worker's private bucket. The image is
// fetched with the viewer's session (owner or admin) and shown in a modal; the
// object URL is revoked when it closes.
export default function ReceiptButton({ receiptKey, className = '', label = 'عرض الإيصال', title = 'إيصال التحويل', errorLabel = 'تعذّر فتح الإيصال، أعد المحاولة' }: {
  receiptKey: string;
  className?: string;
  /** P3-02: the same viewer opens an office licence. */
  label?: string;
  title?: string;
  errorLabel?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setUrl(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [url]);

  async function open() {
    setState('loading');
    try {
      setUrl(await fetchReceiptUrl(receiptKey));
      setState('idle');
    } catch (err) {
      console.error('loading receipt failed:', err);
      setState('error');
    }
  }

  return (
    <>
      <button type="button" onClick={open} disabled={state === 'loading'}
        className={`inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-60 ${className}`}>
        <Icon name={state === 'loading' ? 'progress_activity' : 'receipt_long'} className={`text-[16px] ${state === 'loading' ? 'animate-spin' : ''}`} />
        {state === 'error' ? errorLabel : label}
      </button>
      {url && (
        <div role="dialog" aria-modal="true" aria-label={title} onClick={() => setUrl(null)}
          className="fixed inset-0 z-[100] bg-black/70 flex items-center justify-center p-md">
          <div className="relative max-w-full max-h-full" onClick={e => e.stopPropagation()}>
            <button type="button" onClick={() => setUrl(null)} aria-label="إغلاق"
              className="absolute -top-3 -start-3 w-9 h-9 rounded-full bg-surface-white text-on-surface shadow flex items-center justify-center">
              <Icon name="close" className="text-[20px]" />
            </button>
            <img src={url} alt={title} className="max-w-[90vw] max-h-[85vh] rounded-lg bg-white object-contain" />
          </div>
        </div>
      )}
    </>
  );
}
