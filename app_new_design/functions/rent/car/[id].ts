// Cloudflare Pages Function — P3-04: meta tags + JSON-LD (AutoRental) for rental car pages.
// Crawlers and link previews see them without running JS; people still get the full SPA.
// Same pattern as functions/car/[id].ts (helpers are duplicated on purpose: each Function is bundled alone).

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

const fmt = (n: number) => `${Math.round(n).toLocaleString('en-US')} ل.س`

export const onRequest = async (context: { params: { id: string }; env: Env; request: Request }) => {
  const { params, env, request } = context
  const id = params.id
  const SUPABASE_URL = env.SUPABASE_URL || DEFAULT_SUPABASE_URL
  const SUPABASE_KEY = env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY

  const shell = await env.ASSETS.fetch(new URL('/index.html', request.url).toString())
  if (!UUID_RE.test(id)) return notFound(shell)

  // RLS returns only active cars of approved offices to the anon key.
  let car: any = null
  let fetched = false
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/rental_cars?id=eq.${id}&is_active=eq.true&select=make,model,year,body_type,transmission,fuel,seats,color,price_day,price_week,price_month,with_driver_available,without_driver_available,rental_car_images(url,order),office:rental_offices!inner(name,slug,governorate,address,phone,logo_url,status)&office.status=eq.approved`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
    )
    const rows = await r.json()
    if (r.ok && Array.isArray(rows)) { fetched = true; car = rows[0] ?? null }
  } catch { /* ignore — fall back to SPA shell */ }

  if (!car || !car.office) return fetched ? notFound(shell) : shell

  const office = car.office
  const name = [car.make, car.model, car.year].filter(Boolean).join(' ')
  const priceDay = Number(car.price_day) || 0
  const title = `استئجار ${name} في ${office.governorate} | ${SITE}`
  const driver = [car.with_driver_available && 'مع سائق', car.without_driver_available && 'بدون سائق'].filter(Boolean).join(' أو ')
  const desc = [`${name} للإيجار من ${office.name}`, priceDay ? `${fmt(priceDay)} يومياً` : '', driver, car.seats ? `${car.seats} مقاعد` : '']
    .filter(Boolean).join(' — ')
  const gallery = [...(car.rental_car_images ?? [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)).map((i: any) => i.url)
  const img = gallery[0] || office.logo_url || `${BASE}/og-default.jpg`
  const url = `${BASE}/rent/car/${id}`

  // Real SYP prices only; no price block for a period the office did not price.
  const unit = (price: unknown, unitCode: string) => {
    const p = Number(price)
    return p > 0 ? { '@type': 'UnitPriceSpecification', price: p, priceCurrency: 'SYP', unitCode, referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode } } : null
  }
  const prices = [unit(car.price_day, 'DAY'), unit(car.price_week, 'WEE'), unit(car.price_month, 'MON')].filter(Boolean)

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'AutoRental',
    name: office.name,
    url: `${BASE}/rent/office/${office.slug}`,
    image: office.logo_url || img,
    telephone: office.phone || undefined,
    address: { '@type': 'PostalAddress', streetAddress: office.address || undefined, addressLocality: office.governorate, addressCountry: 'SY' },
    makesOffer: {
      '@type': 'Offer',
      url,
      priceCurrency: 'SYP',
      price: priceDay || undefined,
      priceSpecification: prices.length ? prices : undefined,
      businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut',
      itemOffered: {
        '@type': 'Car',
        name,
        image: gallery.length ? gallery.slice(0, 5) : undefined,
        brand: { '@type': 'Brand', name: car.make },
        model: car.model,
        vehicleModelDate: car.year ? String(car.year) : undefined,
        bodyType: car.body_type || undefined,
        vehicleTransmission: car.transmission || undefined,
        fuelType: car.fuel || undefined,
        color: car.color || undefined,
        seatingCapacity: car.seats || undefined,
      },
    },
  }
  const jsonLd = JSON.stringify(ld).replace(/</g, '\\u003c')

  const head = `
    <meta property="og:type" content="product">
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
    // Fill the existing default description instead of adding a second one.
    .on('meta[name="description"]', { element(el: any) { el.setAttribute('content', desc) } })
    .on('head', { element(el: any) { el.append(head, { html: true }) } })
    .transform(shell)
}
