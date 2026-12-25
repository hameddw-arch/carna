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

const LINKS = [
  { to: '/browse', label: 'السيارات' },
  { to: '/workshops', label: 'الورشات' },
  { to: '/rent', label: 'تأجير السيارات' },
  { to: '/about', label: 'من نحن' },
  { to: '/contact', label: 'اتصل بنا' },
  { to: '/advertise', label: 'أعلن معنا' },
  { to: '/plans', label: 'باقات الورشات' },
  { to: '/terms', label: 'الشروط' },
  { to: '/privacy', label: 'الخصوصية' },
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
      <div className="flex flex-col items-center justify-center w-full pt-lg pb-24 md:py-xl px-margin-mobile md:px-margin-desktop text-center gap-sm">
        <img alt="CARNA" className="h-10 md:h-12" src={logoLight} />
        <nav aria-label="روابط الموقع" className="grid grid-cols-3 md:flex md:flex-wrap md:justify-center md:gap-x-lg">
          {LINKS.map(l => (
            <Link key={l.to} to={l.to} className="inline-flex items-center justify-center min-h-11 text-white/80 text-[14px] leading-5 md:text-label-lg hover:text-accent-yellow transition-colors">
              {l.label}
            </Link>
          ))}
        </nav>
        {social.length > 0 && (
          <nav aria-label="حسابات كارنا" className="flex gap-md flex-wrap justify-center">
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
        <p className="text-body-sm text-white/60">© {year} كارنا. جميع الحقوق محفوظة.</p>
      </div>
    </footer>
  );
}
