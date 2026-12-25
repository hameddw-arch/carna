import { Link } from 'react-router-dom'
import Icon from './Icon';

interface BreadcrumbItem {
  label: string
  href?: string
}

interface BreadcrumbProps {
  items: BreadcrumbItem[]
  className?: string
}

export default function Breadcrumb({ items, className = 'mb-lg' }: BreadcrumbProps) {
  const schemaItems = items.map((item, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    name: item.label,
    ...(item.href && { item: `https://carna.online${item.href}` })
  }))

  return (
    <>
      <script type="application/ld+json">
        {JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: schemaItems
        })}
      </script>

      <nav aria-label="breadcrumb" className={`flex items-center gap-xs min-w-0 text-text-muted font-body-sm text-body-sm ${className}`}>
        {items.map((item, idx) => (
          <div key={idx} className={`flex items-center gap-xs ${idx === items.length - 1 ? 'min-w-0' : 'shrink-0'}`}>
            {item.href ? (
              <Link to={item.href} className="inline-flex items-center min-h-11 hover:text-primary transition-colors">
                {item.label}
              </Link>
            ) : (
              <span className="text-text-primary truncate" aria-current="page">{item.label}</span>
            )}
            {idx < items.length - 1 && (
              <Icon name="chevron_left" className="text-[16px]" />
            )}
          </div>
        ))}
      </nav>
    </>
  )
}
