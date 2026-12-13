import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from './Icon';

interface CarSearchBoxProps {
  className?: string;
  /** Called after navigating (e.g. to close the mobile menu). */
  onSearch?: () => void;
}

/**
 * Free-text car search (make, model, city or title). On /browse it keeps the other filters
 * and only replaces the text; anywhere else it opens /browse?q=….
 */
export default function CarSearchBox({ className = '', onSearch }: CarSearchBoxProps) {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onBrowse = pathname === '/browse';
  const urlQ = onBrowse ? searchParams.get('q') ?? '' : '';
  const [q, setQ] = useState(urlQ);

  useEffect(() => { setQ(urlQ); }, [urlQ]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(onBrowse ? searchParams : undefined);
    const text = q.trim();
    if (text) next.set('q', text); else next.delete('q');
    next.delete('page');
    const qs = next.toString();
    navigate(qs ? `/browse?${qs}` : '/browse');
    onSearch?.();
  };

  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <input
        type="search"
        value={q}
        onChange={e => setQ(e.target.value)}
        maxLength={60}
        aria-label="بحث عن سيارة"
        placeholder="ابحث عن ماركة، موديل أو مدينة…"
        className="w-full bg-surface-container-low dark:bg-surface border border-border-light min-h-11 rounded-lg py-xs ps-sm pe-11 font-body-md text-body-md text-text-primary dark:text-on-surface focus:ring-accent-yellow focus:border-accent-yellow"
      />
      <button
        type="submit"
        aria-label="بحث"
        className="absolute inset-y-0 end-0 w-11 flex items-center justify-center text-text-muted dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400"
      >
        <Icon name="search" className="text-[20px]" />
      </button>
    </form>
  );
}
