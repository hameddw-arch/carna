// Cloudflare Pages Function — P1-12: meta tags + JSON-LD (AutoRepair) لصفحات الورشات
// يراها الزواحف ومعاينات الروابط بدون تشغيل JS، والمستخدم يحصل على الـ SPA كاملاً.
// نفس نمط functions/car/[id].ts (الدوال مكررة عمداً: كل Function تُحزم وحدها).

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

function notFound(shell: Response): Response {
  return new Response(shell.body, { status: 404, headers: shell.headers })
}

export const onRequest = async (context: { params: { id: string }; env: Env; request: Request }) => {
  const { params, env, request } = context
  const id = params.id
  const SUPABASE_URL = env.SUPABASE_URL || DEFAULT_SUPABASE_URL
  const SUPABASE_KEY = env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY

  const shell = await env.ASSETS.fetch(new URL('/index.html', request.url).toString())
  if (!UUID_RE.test(id)) return notFound(shell)

  let ws: any = null
  let fetched = false
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/services?id=eq.${id}&status=eq.active&select=name,city,address,phone,description,logo_url,images,maps_url,rating,reviews_count,service_types,service_categories(name),service_images(url,order)`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    )
    const rows = await r.json()
    if (r.ok && Array.isArray(rows)) { fetched = true; ws = rows[0] ?? null }
  } catch { /* ignore — fall back to SPA shell */ }

  if (!ws) return fetched ? notFound(shell) : shell

  const category = ws.service_categories?.name || 'ورشة صيانة سيارات'
  const title = `${ws.name} | ${SITE}`
  const desc  = [category, ws.city, (ws.description || '').slice(0, 140)].filter(Boolean).join(' — ')
  const gallery = [...(ws.service_images ?? [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)).map((i: any) => i.url)
  const img   = ws.logo_url || gallery[0] || ws.images?.[0] || `${BASE}/og-default.jpg`
  const url   = `${BASE}/workshop/${id}`

  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'AutoRepair',
    name: ws.name,
    url,
    image: img,
    description: ws.description || undefined,
    telephone: ws.phone || undefined,
    address: { '@type': 'PostalAddress', streetAddress: ws.address || undefined, addressLocality: ws.city || undefined, addressCountry: 'SY' },
    hasMap: ws.maps_url || undefined,
  }
  // Only real reviews: no rating block until someone has rated the workshop.
  const count = Number(ws.reviews_count) || 0
  const rating = Number(ws.rating) || 0
  if (count > 0 && rating > 0) {
    ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: rating, reviewCount: count, bestRating: 5, worstRating: 1 }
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

  // @ts-expect-error — HTMLRewriter متاح في بيئة Cloudflare Workers
  return new HTMLRewriter()
    .on('title', { element(el: any) { el.setInnerContent(title) } })
    // Fill the existing default description instead of adding a second one.
    .on('meta[name="description"]', { element(el: any) { el.setAttribute('content', desc) } })
    .on('head', { element(el: any) { el.append(head, { html: true }) } })
    .transform(shell)
}
