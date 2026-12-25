import { Link } from 'react-router-dom';
import logoLight from '../assets/carna-logo-white.svg';
import { useSiteSettings, whatsappLink } from '../hooks/useSiteSettings';

// Social links come from system_settings.social_links (https only); WhatsApp
// falls back to admin_whatsapp. A link with no value is not shown.
const SOCIAL: { key: string; label: string }[] = [
  { key: 'facebook', label: 'فيسبوك' },
  { key: 'telegram', label: 'تلغرام' },
  { key: 'whatsapp', label: 'واتساب' },
];

export default function Footer() {
  const settings = useSiteSettings();
  const year = new Date().getFullYear();
  const social = SOCIAL
    .map(s => ({
      ...s,
      href: settings?.social_links[s.key] ?? (s.key === 'whatsapp' ? whatsappLink(settings?.admin_whatsapp) : null),
    }))
    .filter((s): s is { key: string; label: string; href: string } => !!s.href);

  return (
    <footer className="bg-on-background dark:bg-on-tertiary-fixed">
      <div className="flex flex-col items-center justify-center w-full pt-xl pb-24 md:pb-xl px-margin-mobile md:px-margin-desktop text-center space-y-md">
        <img alt="CARNA" className="h-12 mb-sm" src={logoLight} />
        <nav className="flex gap-x-lg gap-y-xs flex-wrap justify-center mb-md">
          <Link className="inline-flex items-center min-h-11 text-white opacity-80 font-label-lg text-label-lg hover:text-accent-yellow transition-colors duration-200" to="/terms">شروط الاستخدام</Link>
          <Link className="inline-flex items-center min-h-11 text-white opacity-80 font-label-lg text-label-lg hover:text-accent-yellow transition-colors duration-200" to="/contact">اتصل بنا</Link>
          <Link className="inline-flex items-center min-h-11 text-white opacity-80 font-label-lg text-label-lg hover:text-accent-yellow transition-colors duration-200" to="/advertise">أعلن معنا</Link>
          <Link className="inline-flex items-center min-h-11 text-white opacity-80 font-label-lg text-label-lg hover:text-accent-yellow transition-colors duration-200" to="/privacy">سياسة الخصوصية</Link>
          <Link className="inline-flex items-center min-h-11 text-white opacity-80 font-label-lg text-label-lg hover:text-accent-yellow transition-colors duration-200" to="/plans">باقات الورشات</Link>
        </nav>
        {social.length > 0 && (
          <nav aria-label="حسابات كارنا" className="flex gap-md flex-wrap justify-center mb-md">
            {social.map(s => (
              <a
                key={s.key}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-11 text-white/60 font-label-md text-label-md hover:text-accent-yellow transition-colors"
              >
                {s.label}
              </a>
            ))}
          </nav>
        )}
        <p className="font-body-md text-body-md text-white/60">© {year} كارنا. جميع الحقوق محفوظة.</p>
      </div>
    </footer>
  );
}
