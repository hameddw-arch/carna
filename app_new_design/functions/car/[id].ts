// Cloudflare Pages Function — حقن meta tags + JSON-LD من الخادم لصفحات الإعلانات
// يراها الزواحف (Google, WhatsApp, Facebook) بدون تشغيل JS، والمستخدم يحصل على الـ SPA كاملاً

interface Env {
  ASSETS: { fetch: (req: Request | string) => Promise<Response> }
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
}

// Fallbacks: public (publishable) values; set SUPABASE_URL / SUPABASE_ANON_KEY in Cloudflare Pages.
const DEFAULT_SUPABASE_URL = 'https://hofuxamyrdbtqzethagl.supabase.co'
const DEFAULT_SUPABASE_KEY = 'sb_publishable_7BI1G8jITg4SflzRVLzRqQ_fyKGQJ_J'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BASE = 'https://carna.online'
const SITE = 'كارنا — CARNA'

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export const onRequest = async (context: { params: { id: string }; env: Env; request: Request }) => {
  const { params, env, request } = context
  const id = params.id
  const SUPABASE_URL = env.SUPABASE_URL || DEFAULT_SUPABASE_URL
  const SUPABASE_KEY = env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY

  // الـ SPA shell
  const shell = await env.ASSETS.fetch(new URL('/index.html', request.url).toString())

  // بيانات الإعلان
  // P1-12: no such listing → same SPA shell (it renders NotFound) with HTTP 404.
  if (!UUID_RE.test(id)) return notFound(shell)
  let listing: any = null
  let fetched = false
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/listings?id=eq.${id}&status=eq.active&select=title,make,model,year,city,price,price_currency,km,fuel,color,description,listing_images(url)`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    )
    const rows = await r.json()
    if (r.ok && Array.isArray(rows)) { fetched = true; listing = rows[0] ?? null }
  } catch { /* ignore — fall back to SPA shell */ }

  // A failed lookup is not proof the listing is gone: keep 200 then.
  if (!listing) return fetched ? notFound(shell) : shell

  const title = `${listing.title} | ${SITE}`
  const desc  = `${listing.make} ${listing.model} ${listing.year} — ${listing.city} — ${formatListingPrice(listing.price, listing.price_currency)}`
  const img   = listing.listing_images?.[0]?.url ?? `${BASE}/og-default.jpg`
  const url   = `${BASE}/car/${id}`

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: listing.title,
    brand: { '@type': 'Brand', name: listing.make },
    model: listing.model,
    vehicleModelDate: String(listing.year),
    mileageFromOdometer: { '@type': 'QuantitativeValue', value: listing.km, unitCode: 'KMT' },
    fuelType: listing.fuel,
    color: listing.color,
    image: img,
    description: listing.description,
    offers: { '@type': 'Offer', price: listing.price, priceCurrency: listing.price_currency === 'USD' ? 'USD' : 'SYP', availability: 'https://schema.org/InStock', areaServed: listing.city },
  }).replace(/</g, '\\u003c')

  const head = `
    <meta property="og:type" content="article">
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

  // @ts-expect-error — HTMLRewriter متاح في بيئة Cloudflare Workers
  return new HTMLRewriter()
    .on('title', { element(el: any) { el.setInnerContent(title) } })
    // Fill the existing default description instead of adding a second one.
    .on('meta[name="description"]', { element(el: any) { el.setAttribute('content', desc) } })
    .on('head', { element(el: any) { el.append(head, { html: true }) } })
    .transform(shell)
}

function notFound(shell: Response): Response {
  return new Response(shell.body, { status: 404, headers: shell.headers })
}

// P1-02: same rule as src/lib/format.ts formatPrice (kept local: functions are bundled separately).
function formatListingPrice(price: unknown, currency: unknown): string {
  const n = Number(price)
  if (!Number.isFinite(n) || n <= 0) return ''
  const digits = n.toLocaleString('en-US')
  return currency === 'USD' ? '$' + digits : digits + ' ل.س'
}
