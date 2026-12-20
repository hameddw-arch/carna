import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { useAuth } from '../contexts/AuthContext';
import { saveSearch, SavedSearchError, type ListingFilters } from '../lib/queries/index';
import { pushPermission, pushSupported, requestPushPermission } from '../lib/push';

type State = 'idle' | 'saving' | 'saved' | 'error';

/**
 * P2-08: «أعلمني بالسيارات الجديدة». Saves the current /browse filters; the database
 * notifies the user (max 3 a day) when a matching listing is published.
 */
export default function SaveSearchButton({ filters }: { filters: ListingFilters }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState<State>('idle');
  const [message, setMessage] = useState('');
  const [pushBlocked, setPushBlocked] = useState(false);

  // A different search is a new request: reset the confirmation.
  const key = location.search;
  useEffect(() => { setState('idle'); setMessage(''); }, [key]);

  const onClick = async () => {
    if (loading) return; // the session is still being restored: don't send a signed-in user to /login
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    setState('saving');
    try {
      await saveSearch(filters);
      setState('saved');
      // Ask for browser notifications from the click itself (browsers require a gesture).
      if (pushSupported() && pushPermission() === 'default') {
        const ok = await requestPushPermission();
        setPushBlocked(!ok);
      } else {
        setPushBlocked(pushSupported() && pushPermission() === 'denied');
      }
    } catch (e) {
      setState('error');
      setMessage(e instanceof SavedSearchError ? e.message : 'تعذّر حفظ البحث. حاول مرة أخرى.');
    }
  };

  if (state === 'saved') {
    return (
      <div role="status" data-testid="save-search-done" className="w-full md:w-auto md:max-w-md min-w-0 flex flex-col gap-1 rounded-lg border border-border-light bg-surface-container-lowest dark:bg-surface-container px-md py-sm">
        <p className="flex items-start gap-xs font-label-lg text-label-lg text-on-surface">
          <Icon name="check_circle" className="text-[20px] shrink-0 text-primary dark:text-yellow-400" />
          <span className="min-w-0">سنُعلمك عند نشر سيارة تطابق هذا البحث</span>
        </p>
        <p className="font-body-sm text-body-sm text-text-muted dark:text-on-surface-variant break-words">
          تصلك الإشعارات داخل كارنا، 3 كحد أقصى يومياً.
          {pushBlocked && ' إشعارات المتصفح مغلقة، يمكنك تفعيلها من إعدادات المتصفح.'}
        </p>
        <Link to="/favorites#saved-searches" className="self-start font-body-sm text-body-sm text-primary dark:text-yellow-400 font-bold hover:underline">
          إدارة تنبيهات البحث
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={state === 'saving' || loading}
        data-testid="save-search"
        className="inline-flex items-center justify-center gap-xs min-h-[44px] px-md rounded-lg border border-primary-container dark:border-yellow-500 bg-surface-container-lowest dark:bg-surface text-on-surface font-label-lg text-label-lg hover:bg-primary-container/20 transition-colors disabled:opacity-60"
      >
        <Icon name="notifications_active" className="text-[20px] text-primary dark:text-yellow-400" />
        {state === 'saving' ? 'جارٍ الحفظ…' : 'أعلمني بالسيارات الجديدة'}
      </button>
      {state === 'error' && (
        <p role="alert" className="font-body-sm text-body-sm text-error max-w-xs">{message}</p>
      )}
    </div>
  );
}
