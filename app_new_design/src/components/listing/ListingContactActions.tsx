import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import Icon from '../Icon';
import { toInternationalPhone } from '../../lib/phone';
import { logAdContact } from '../../lib/queries/promotions';

const SITE = 'https://carna.online';

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.659 1.432 5.631 1.433h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

interface Props {
  listingId: string;
  title: string;
  /** The viewer owns the listing: no messaging themself. */
  isOwner: boolean;
  isLoggedIn: boolean;
  chatLoading: boolean;
  onChat: () => void;
}

type ContactState = 'idle' | 'loading' | 'hidden' | 'error';

/**
 * P1-10: WhatsApp first, call second, then inspection and in-app chat.
 * The phone is never in the page: get_listing_contact returns it on click,
 * and null when the seller hid it (owner and admins always get it).
 */
export default function ListingContactActions({ listingId, title, isOwner, isLoggedIn, chatLoading, onChat }: Props) {
  const [phone, setPhone] = useState<string | null>(null);
  const [state, setState] = useState<ContactState>('idle');

  useEffect(() => {
    document.body.classList.add('has-mobile-contact-bar');
    return () => document.body.classList.remove('has-mobile-contact-bar');
  }, []);

  const loadPhone = async (): Promise<string | null> => {
    if (phone) return phone;
    setState('loading');
    const { data, error } = await supabase.rpc('get_listing_contact', { p_listing_id: listingId });
    if (error) {
      console.error('get_listing_contact failed:', error);
      setState('error');
      return null;
    }
    const intl = typeof data === 'string' ? toInternationalPhone(data) : null;
    if (!intl) {
      setState('hidden');
      return null;
    }
    setPhone(intl);
    setState('idle');
    return intl;
  };

  const openWhatsApp = async () => {
    // Opened before the request so the browser treats it as the click's own window, not a popup.
    const win = window.open('', '_blank');
    const num = await loadPhone();
    if (!num) { win?.close(); return; }
    logAdContact('listing', listingId, 'whatsapp');
    const text = `مرحباً، أنا مهتم بسيارتك (${title}) المعروضة على كارنا: ${SITE}/car/${listingId}`;
    const url = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
    if (win) { win.opener = null; win.location.href = url; } else window.location.href = url;
  };

  const call = async () => {
    const num = await loadPhone();
    if (!num) return;
    logAdContact('listing', listingId, 'call');
    window.location.href = `tel:+${num}`;
  };

  const busy = state === 'loading';
  const notice =
    state === 'hidden' ? 'أخفى البائع رقمه. يمكنك مراسلته عبر كارنا.'
    : state === 'error' ? 'تعذر جلب رقم البائع، حاول مرة أخرى.'
    : null;

  const whatsappBtn = (extra: string) => (
    <button
      type="button"
      onClick={openWhatsApp}
      disabled={busy}
      className={`bg-[#25D366] text-[#101010] rounded-lg font-bold flex justify-center items-center gap-xs hover:opacity-90 transition-opacity disabled:opacity-60 ${extra}`}
    >
      <WhatsAppIcon />
      تواصل عبر واتساب
    </button>
  );

  const callBtn = (extra: string) => (
    <button
      type="button"
      onClick={call}
      disabled={busy}
      className={`border-2 border-on-surface/20 text-on-surface rounded-lg font-bold flex justify-center items-center gap-xs hover:border-primary transition-colors disabled:opacity-60 ${extra}`}
    >
      <Icon name="call" className="text-[20px]" />
      {phone ? <span dir="ltr">+{phone}</span> : 'اتصال'}
    </button>
  );

  return (
    <>
      <div className="flex flex-col gap-sm">
        {/* Phones have the same two buttons in the fixed bar below. */}
        <div className="hidden md:grid grid-cols-1 gap-sm">
          {whatsappBtn('py-md text-headline-sm')}
          {callBtn('py-md text-body-md')}
        </div>
        {notice && <p role="status" className="hidden md:block text-body-sm text-text-muted">{notice}</p>}
        <div className="flex flex-wrap justify-center gap-x-lg gap-y-xs pt-xs">
          <Link to="/workshops" className="min-h-11 text-primary font-bold text-body-sm hover:underline flex items-center gap-1">
            <Icon name="car_repair" className="text-[18px]" />
            اطلب فحص السيارة في ورشة
          </Link>
          {!isOwner && (
            <button
              type="button"
              onClick={onChat}
              disabled={chatLoading}
              className="min-h-11 text-primary font-bold text-body-sm hover:underline flex items-center gap-1 disabled:opacity-60"
            >
              <Icon name={chatLoading ? 'progress_activity' : 'chat'} className={`text-[18px] ${chatLoading ? 'animate-spin' : ''}`} />
              {isLoggedIn ? 'مراسلة' : 'سجّل دخولك للمراسلة'}
            </button>
          )}
        </div>
      </div>

      {/* Mobile: the two main actions stay reachable while scrolling. */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-white/95 dark:bg-background/95 backdrop-blur border-t border-border-light p-sm pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-[2fr_1fr] gap-sm">
        {notice && <p role="status" className="col-span-2 text-center text-body-sm text-on-surface">{notice}</p>}
        {whatsappBtn('py-sm text-body-md')}
        {callBtn('py-sm text-body-sm')}
      </div>
    </>
  );
}
