import { Link, useLocation, useNavigate } from 'react-router-dom';
import CarSearchBox from './CarSearchBox';
import { useAuth } from '../contexts/AuthContext';
import { useState, useEffect } from 'react';
import logoDark from '../assets/carna-logo-horizontal.svg';
import logoLight from '../assets/carna-logo-horizontal-reversed.svg';
import NotificationBell from './NotificationBell';
import Icon from './Icon';

export default function Header() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // Read the theme on the first render so only the right logo is requested.
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const isDarkMode = document.documentElement.classList.contains('dark');
    setIsDark(isDarkMode);

    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const toggleDarkMode = () => {
    const html = document.documentElement;
    html.classList.toggle('dark');
    setIsDark(!isDark);
    localStorage.setItem('theme', !isDark ? 'dark' : 'light');
  };

  // P1-08: «بيع سيارتك» for everyone; guests sign in first and come back to /post-ad.
  const sellTo = user ? '/post-ad' : '/login';
  const sellState = user ? undefined : { from: '/post-ad' };
  const path = location.pathname;
  // Only where people look at cars: elsewhere the button covered text and other buttons.
  const showSellFab = path === '/' || path === '/browse';
  // The first screen of the home page has its own sell button, so there the floating one waits until
  // the visitor is past the search and scrolling back up. /browse keeps it beside the filter button.
  const [fabAway, setFabAway] = useState(true);

  useEffect(() => {
    setFabAway(true);
    if (path !== '/') return;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setFabAway(y > last || y < window.innerHeight);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [path]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error(err);
    }
  };

  // «السيارات» also covers a single car and the comparison page.
  const isActive = (to: string) => {
    const sections = to === '/browse' ? ['/browse', '/car', '/compare'] : [to];
    return sections.some(p => path === p || path.startsWith(`${p}/`));
  };

  const linkProps = (to: string) => ({
    to,
    'aria-current': isActive(to) ? ('page' as const) : undefined,
    className: `inline-flex items-center h-16 border-b-[3px] border-t-[3px] border-t-transparent px-1 text-[15px] whitespace-nowrap transition-colors ${
      isActive(to)
        ? 'border-b-accent-yellow text-text-primary font-bold'
        : 'border-b-transparent text-on-surface-variant font-medium hover:text-text-primary'
    }`,
  });

  const mobileLinkProps = (to: string) => ({
    to,
    onClick: () => setIsMobileMenuOpen(false),
    'aria-current': isActive(to) ? ('page' as const) : undefined,
    className: `flex items-center min-h-12 border-s-[3px] ps-sm text-body-md ${
      isActive(to) ? 'border-accent-yellow text-text-primary font-bold' : 'border-transparent text-on-surface-variant font-medium'
    }`,
  });

  const iconBtn = 'relative flex items-center justify-center min-w-11 min-h-11 rounded-lg text-on-surface-variant hover:text-text-primary hover:bg-surface-container transition-colors';

  return (
    <header className="bg-surface-white dark:bg-background border-b border-border-light sticky top-0 z-50 px-xs md:px-margin-desktop">
      <div className="flex items-center gap-xs md:gap-md w-full max-w-container-max mx-auto h-16">
        <div className="flex items-center shrink-0">
          <button
            className={`lg:hidden ${iconBtn}`}
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={isMobileMenuOpen}
          >
            <Icon name={isMobileMenuOpen ? 'close' : 'menu'} />
          </button>
          <Link to="/" aria-label="كارنا، الصفحة الرئيسية" className="flex items-center min-h-11 shrink-0">
            {/* Brand guide: the horizontal lockup is never narrower than 112px. */}
            <img alt="CARNA" width={120} height={50} className="w-[120px] h-auto" src={isDark ? logoLight : logoDark} />
          </Link>
        </div>
        <nav aria-label="القائمة الرئيسية" className="hidden lg:flex items-center gap-md xl:gap-lg">
          <Link {...linkProps('/browse')}>السيارات</Link>
          <Link {...linkProps('/workshops')}>الورشات</Link>
          <Link {...linkProps('/rent')}>تأجير السيارات</Link>
          <Link {...linkProps('/about')}>حول كارنا</Link>
        </nav>
        <CarSearchBox className="hidden xl:block flex-1 min-w-0 max-w-xs ms-auto" />
        <div className="flex items-center sm:gap-1 ms-auto shrink-0 xl:ms-0">
          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className={iconBtn}
            title={isDark ? "الوضع الفاتح" : "الوضع الليلي"}
            aria-label={isDark ? "تبديل إلى الوضع الفاتح" : "تبديل إلى الوضع الليلي"}
          >
            <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[24px]" />
          </button>

          <Link to={sellTo} state={sellState} className="hidden md:inline-flex items-center min-h-11 mx-1 px-sm rounded-xl bg-primary-container text-on-primary-container text-[15px] font-bold whitespace-nowrap hover:brightness-95 transition">
            + بيع سيارتك
          </Link>
          {user ? (
            <>
              {/* Messages icon */}
              <Link
                to="/messages"
                className={iconBtn}
                title="الرسائل"
              >
                <Icon name="chat" className="text-[24px]" />
              </Link>
              {/* Notification Bell */}
              <NotificationBell />
              {/* On phones logout is in the menu: seven icons do not fit in 375px. */}
              <button
                onClick={handleLogout}
                className="hidden md:flex items-center gap-1 text-error dark:text-red-400 hover:bg-error-container/30 dark:hover:bg-red-900/30 px-2 md:px-3 py-1.5 rounded-lg transition-colors font-bold text-xs md:text-label-md"
                title="تسجيل الخروج"
                aria-label="تسجيل الخروج"
              >
                <Icon name="logout" className="text-[18px]" />
                <span className="hidden md:inline">خروج</span>
              </button>
              <Link to="/dashboard" className={iconBtn} title="لوحة التحكم">
                <Icon name="account_circle" className="text-[28px]" />
              </Link>
            </>
          ) : (
            <Link to="/login" className={iconBtn} title="تسجيل الدخول / حساب جديد">
              <Icon name="account_circle" className="text-[28px]" />
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="lg:hidden absolute top-16 left-0 right-0 bg-surface-white dark:bg-surface border-b border-border-light shadow-lg">
          <nav aria-label="القائمة الرئيسية" className="flex flex-col p-sm gap-1">
            <CarSearchBox className="mb-xs" onSearch={() => setIsMobileMenuOpen(false)} />
            <Link {...mobileLinkProps('/browse')}>السيارات</Link>
            <Link {...mobileLinkProps('/workshops')}>الورشات</Link>
            <Link {...mobileLinkProps('/rent')}>تأجير السيارات</Link>
            <Link {...mobileLinkProps('/about')}>حول كارنا</Link>
            <Link onClick={() => setIsMobileMenuOpen(false)} to={sellTo} state={sellState} className="flex items-center justify-center min-h-12 mt-xs rounded-xl bg-primary-container text-on-primary-container font-bold hover:brightness-95 transition">
              + بيع سيارتك
            </Link>
            {user && (
              <>
                <Link onClick={() => setIsMobileMenuOpen(false)} to="/messages" className="text-center bg-surface-container-low dark:bg-surface text-on-surface dark:text-on-surface px-sm py-xs rounded-lg font-label-lg hover:bg-surface-container dark:hover:bg-surface transition-all flex items-center justify-center gap-2">
                  <Icon name="chat" className="text-[18px]" />
                  الرسائل
                </Link>
                <button
                  onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                  className="flex items-center justify-center gap-2 bg-error-container/20 dark:bg-red-900/30 text-error dark:text-red-400 px-sm py-xs rounded-lg font-label-lg hover:bg-error-container/40 dark:hover:bg-red-900/50 transition-all mt-2"
                >
                  <Icon name="logout" />
                  تسجيل الخروج
                </button>
              </>
            )}
          </nav>
        </div>
      )}

      {/* P1-08: floating sell button on mobile (position in index.css, clear of InstallPrompt). */}
      {showSellFab && !isMobileMenuOpen && (
        <Link
          to={sellTo}
          state={sellState}
          aria-label="بيع سيارتك"
          title="بيع سيارتك"
          className={`sell-fab ${path === '/' && fabAway ? 'sell-fab-away' : ''} md:hidden fixed end-4 z-40 w-14 h-14 rounded-full bg-primary-container text-on-primary-container shadow-lg flex items-center justify-center`}
        >
          <Icon name="add" className="text-[32px]" />
        </Link>
      )}
    </header>
  );
}
