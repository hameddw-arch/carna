import { Link, useLocation, useNavigate } from 'react-router-dom';
import CarSearchBox from './CarSearchBox';
import { useAuth } from '../contexts/AuthContext';
import { useState, useEffect } from 'react';
import logoDark from '../assets/carna-logo.svg';
import logoLight from '../assets/carna-logo-white.svg';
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
  const showSellFab = !['/post-ad', '/edit-ad', '/car/', '/login', '/register', '/forgot-password', '/reset-password']
    .some(p => path === p || path.startsWith(p.endsWith('/') ? p : `${p}/`));

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error(err);
    }
  };

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  const linkClass = (path: string) =>
    isActive(path)
      ? "text-primary dark:text-yellow-400 font-bold border-b-2 border-primary dark:border-yellow-400 pb-1 px-md font-label-lg text-label-lg transition-all whitespace-nowrap flex-shrink-0"
      : "text-on-surface-variant dark:text-on-surface-variant font-label-lg text-label-lg hover:text-primary dark:hover:text-yellow-400 transition-colors duration-200 pb-1 border-b-2 border-transparent whitespace-nowrap flex-shrink-0 px-md";


  return (
    <header className="bg-surface-white dark:bg-background border-b border-border-light dark:border-border-light sticky top-0 z-50">
      <div className="flex justify-between items-center w-full px-margin-mobile md:px-margin-desktop h-16">
        <div className="flex items-center gap-md">
          <button
            className="md:hidden flex items-center justify-center min-w-11 min-h-11 p-2 rounded-full hover:bg-surface-container dark:hover:bg-surface active:scale-95 dark:text-on-surface"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={isMobileMenuOpen}
          >
            <Icon name={isMobileMenuOpen ? 'close' : 'menu'} />
          </button>
          <Link to="/" className="flex items-center justify-center min-w-11 min-h-11">
            <img alt="CARNA" className="h-8" src={isDark ? logoLight : logoDark} />
          </Link>
        </div>
        <nav className="hidden md:flex items-center gap-xl flex-nowrap justify-center flex-1">
          <Link className={linkClass('/')} to="/">السيارات</Link>
          <Link className={linkClass('/workshops')} to="/workshops">الورشات</Link>
          <Link className={linkClass('/rent')} to="/rent">تأجير السيارات</Link>
          <Link className={linkClass('/about')} to="/about">حول كارنا</Link>
        </nav>
        <CarSearchBox className="hidden lg:block w-64 xl:w-80" />
        <div className="flex items-center gap-sm ml-auto">
          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className="text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors flex items-center justify-center min-w-11 min-h-11 p-2 rounded-full hover:bg-surface-container dark:hover:bg-surface active:scale-95"
            title={isDark ? "الوضع الفاتح" : "الوضع الليلي"}
            aria-label={isDark ? "تبديل إلى الوضع الفاتح" : "تبديل إلى الوضع الليلي"}
          >
            <Icon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[24px]" />
          </button>

          <Link to={sellTo} state={sellState} className="hidden md:inline-flex items-center bg-primary-container dark:bg-yellow-500 text-on-primary-container dark:text-black px-sm py-xs rounded-lg font-label-lg text-label-lg hover:bg-inverse-primary dark:hover:bg-yellow-400 transition-all active:scale-95">
            + بيع سيارتك
          </Link>
          {user ? (
            <>
              {/* Messages icon */}
              <Link
                to="/messages"
                className="text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors flex items-center justify-center p-2 rounded-full hover:bg-surface-container dark:hover:bg-surface active:scale-95"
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
              <Link to="/dashboard" className="text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors flex items-center justify-center p-2 rounded-full hover:bg-surface-container dark:hover:bg-surface active:scale-95" title="لوحة التحكم">
                <Icon name="account_circle" className="text-[28px]" />
              </Link>
            </>
          ) : (
            <Link to="/login" className="text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-yellow-400 transition-colors flex items-center justify-center p-2 rounded-full hover:bg-surface-container dark:hover:bg-surface active:scale-95" title="تسجيل الدخول / حساب جديد">
              <Icon name="account_circle" className="text-[28px]" />
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="md:hidden absolute top-16 left-0 right-0 bg-surface-white dark:bg-background border-b border-border-light dark:border-border-light shadow-lg">
          <nav className="flex flex-col p-md gap-4">
            <CarSearchBox onSearch={() => setIsMobileMenuOpen(false)} />
            <Link onClick={() => setIsMobileMenuOpen(false)} className={linkClass('/')} to="/">السيارات</Link>
            <Link onClick={() => setIsMobileMenuOpen(false)} className={linkClass('/workshops')} to="/workshops">الورشات</Link>
            <Link onClick={() => setIsMobileMenuOpen(false)} className={linkClass('/rent')} to="/rent">تأجير السيارات</Link>
            <Link onClick={() => setIsMobileMenuOpen(false)} className={linkClass('/about')} to="/about">حول كارنا</Link>
            <Link onClick={() => setIsMobileMenuOpen(false)} to={sellTo} state={sellState} className="text-center bg-primary-container dark:bg-yellow-500 text-on-primary-container dark:text-black px-sm py-xs rounded-lg font-label-lg hover:bg-inverse-primary dark:hover:bg-yellow-400 transition-all">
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
          className="sell-fab md:hidden fixed end-4 z-40 w-14 h-14 rounded-full bg-[#FDB700] text-black shadow-lg flex items-center justify-center active:scale-95 transition-transform"
        >
          <Icon name="add" className="text-[32px]" />
        </Link>
      )}
    </header>
  );
}
