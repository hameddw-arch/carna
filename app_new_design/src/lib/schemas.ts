import type { SiteSettings } from '../hooks/useSiteSettings'

// P1-06: only facts we hold. Phone and social links come from system_settings
// and are left out while empty; no invented rating, price range or founding date.
function intlPhone(raw: string | null | undefined): string | undefined {
  const d = (raw ?? '').replace(/\D/g, '').replace(/^00/, '')
  if (d.length < 8) return undefined
  return '+' + (d.startsWith('963') ? d : '963' + d.replace(/^0/, ''))
}

export function organizationSchema(settings?: SiteSettings | null) {
  const telephone = intlPhone(settings?.support_phone)
  const sameAs = Object.values(settings?.social_links ?? {})
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'كارنا — CARNA',
    alternateName: 'CARNA',
    url: 'https://carna.online',
    logo: 'https://carna.online/carna-logo.svg',
    description: 'سيارتك الجاية — هون. إعلانات سيارات من كل سوريا. ابحث، قارن، وتواصل مع البائع مباشرة.',
    ...(sameAs.length > 0 && { sameAs }),
    ...(telephone && {
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer service',
        telephone,
        areaServed: 'SY',
        availableLanguage: 'ar'
      }
    }),
    areaServed: {
      '@type': 'Country',
      name: 'Syria'
    }
  }
}

export function localBusinessSchema(city?: string, settings?: SiteSettings | null) {
  const telephone = intlPhone(settings?.support_phone)
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'كارنا — CARNA',
    description: 'منصة شراء وبيع السيارات عبر الإنترنت في سوريا',
    url: 'https://carna.online',
    image: 'https://carna.online/carna-logo.svg',
    ...(telephone && { telephone }),
    ...(city && {
      areaServed: {
        '@type': 'City',
        name: city
      }
    })
  }
}

export function productSchema(car: any) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${car.make} ${car.model} ${car.year}`,
    description: car.description,
    image: car.image,
    brand: {
      '@type': 'Brand',
      name: car.make
    },
    offers: {
      '@type': 'Offer',
      price: car.price,
      priceCurrency: car.price_currency === 'SYP' ? 'SYP' : 'USD',
      availability: 'https://schema.org/InStock',
      seller: {
        '@type': 'Person',
        name: car.users?.name || 'بائع'
      }
    },
    ...(car.users?.rating && (car.users.rating_count ?? 0) >= 3 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: car.users.rating,
        reviewCount: car.users.rating_count || 0
      }
    })
  }
}

/**
 * WebSite entity. No SearchAction: /browse has no free-text query parameter,
 * so advertising `?q=` to search engines would point at a search that ignores it.
 */
export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'كارنا — CARNA',
    url: 'https://carna.online'
  }
}
