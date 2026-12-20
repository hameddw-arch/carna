// Cloudflare Pages Function — P3-04: meta tags + JSON-LD (AutoRental) for rental office pages.
// Same pattern as functions/workshop/[id].ts (helpers are duplicated on purpose: each Function is bundled alone).

interface Env {
  ASSETS: { fetch: (req: Request | string) => Promise<Response> }
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
}

// Fallbacks: public (publishable) values; set SUPABASE_URL / SUPABASE_ANON_KEY in Cloudflare Pages.
const DEFAULT_SUPABASE_URL = 'https://hofuxamyrdbtqzethagl.supabase.co'
const DEFAULT_SUPABASE_KEY = 'sb_publishable_7BI1G8jITg4SflzRVLzRqQ_fyKGQJ_J'
// Same rule as the rental_offices.slug check (migration 37).
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const BASE = 'https://carna.online'
const SITE = 'كارنا — CARNA'

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function notFound(shell: Response): Response {
  return new Response(shell.body, { status: 404, headers: shell.headers })
}

export const onRequest = async (context: { params: { slug: string }; env: Env; request: Request }) => {
  const { params, env, request } = context
  const slug = String(params.slug || '')
  const SUPABASE_URL = env.SUPABASE_URL || DEFAULT_SUPABASE_URL
  const SUPABASE_KEY = env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }

  const shell = await env.ASSETS.fetch(new URL('/index.html', request.url).toString())
  if (!SLUG_RE.test(slug) || slug.length < 3 || slug.length > 60) return notFound(shell)

  let office: any = null
  let fetched = false
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/rental_offices?slug=eq.${slug}&status=eq.approved&select=id,name,governorate,address,lat,lng,phone,logo_url,description`,
      { headers }
    )
    const rows = await r.json()
    if (r.ok && Array.isArray(rows)) { fetched = true; office = rows[0] ?? null }
  } catch { /* ignore — fall back to SPA shell */ }

  if (!office) return fetched ? notFound(shell) : shell

  // Ratings from real reviews only; a failed read just leaves the rating out.
  let ratings: number[] = []
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rental_reviews?office_id=eq.${office.id}&select=rating&limit=1000`, { headers })
    const rows = await r.json()
    if (r.ok && Array.isArray(rows)) ratings = rows.map((x: any) => Number(x.rating)).filter(n => n >= 1 && n <= 5)
  } catch { /* no rating block */ }

  const title = `${office.name} — تأجير سيارات في ${office.governorate} | ${SITE}`
  const desc = [`مكتب تأجير سيارات في ${office.governorate}`, (office.description || '').slice(0, 140)].filter(Boolean).join(' — ')
  const img = office.logo_url || `${BASE}/og-default.jpg`
  const url = `${BASE}/rent/office/${slug}`

  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'AutoRental',
    name: office.name,
    url,
    image: img,
    description: office.description || undefined,
    telephone: office.phone || undefined,
    priceRange: 'SYP',
    address: { '@type': 'PostalAddress', streetAddress: office.address || undefined, addressLocality: office.governorate, addressCountry: 'SY' },
  }
  const lat = Number(office.lat), lng = Number(office.lng)
  if (office.lat != null && office.lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    ld.geo = { '@type': 'GeoCoordinates', latitude: lat, longitude: lng }
  }
  if (ratings.length > 0) {
    const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
    ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: avg, reviewCount: ratings.length, bestRating: 5, worstRating: 1 }
  }
  const jsonLd = JSON.stringify(ld).replace(/</g, '\\u003c')

  const head = `
    <meta property="og:type" content="business.business">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:image" content="${esc(img)}">
    <meta property="og:url" content="${esc(url)}">
    <meta property="og:site_name" content="${esc(SITE)}">
    <meta property="og:locale" content="ar_SY">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(desc)}">
    <meta name="twitter:image" content="${esc(img)}">
    <link rel="canonical" href="${esc(url)}">
    <script type="application/ld+json">${jsonLd}</script>
  `

  // @ts-expect-error — HTMLRewriter is available in the Cloudflare Workers runtime
  return new HTMLRewriter()
    .on('title', { element(el: any) { el.setInnerContent(title) } })
    .on('meta[name="description"]', { element(el: any) { el.setAttribute('content', desc) } })
    .on('head', { element(el: any) { el.append(head, { html: true }) } })
    .transform(shell)
}
