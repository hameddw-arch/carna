// يولّد sitemap.xml بعد البناء — يجلب الإعلانات والورشات النشطة من Supabase
// P1-12: المسارات هي مسارات الراوتر الفعلية. robots.txt يأتي من public/ ولا يُكتب هنا.
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = 'https://carna.online'
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://hofuxamyrdbtqzethagl.supabase.co'
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_7BI1G8jITg4SflzRVLzRqQ_fyKGQJ_J'

const STATIC = ['/', '/browse', '/workshops', '/rent', '/rent/expats', '/plans', '/about', '/contact', '/advertise', '/terms', '/privacy']

async function fetchRows(table, query) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    })
    if (!res.ok) return []
    return await res.json()
  } catch {
    return []
  }
}

function urlTag(loc, lastmod, priority) {
  return `  <url>\n    <loc>${BASE}${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod.split('T')[0]}</lastmod>` : ''}\n    <priority>${priority}</priority>\n  </url>`
}

async function main() {
  const [listings, services, offices, rentalCars] = await Promise.all([
    fetchRows('listings', 'select=id,created_at&status=eq.active&order=created_at.desc&limit=5000'),
    // services.status: pending | active | rejected — only approved workshops are public.
    fetchRows('services', 'select=id,created_at&status=eq.active&limit=2000'),
    // P3-04: approved rental offices and the active cars of approved offices (RLS agrees).
    fetchRows('rental_offices', 'select=slug,created_at&status=eq.approved&limit=2000'),
    fetchRows('rental_cars', 'select=id,created_at,office:rental_offices!inner(status)&is_active=eq.true&office.status=eq.approved&limit=5000'),
  ])

  const urls = [
    ...STATIC.map(p => urlTag(p, null, p === '/' ? '1.0' : (p === '/browse' || p === '/workshops' || p === '/rent') ? '0.9' : '0.5')),
    ...listings.map(l => urlTag(`/car/${l.id}`, l.created_at, '0.8')),
    ...services.map(s => urlTag(`/workshop/${s.id}`, s.created_at, '0.6')),
    ...offices.map(o => urlTag(`/rent/office/${o.slug}`, o.created_at, '0.6')),
    ...rentalCars.map(c => urlTag(`/rent/car/${c.id}`, c.created_at, '0.7')),
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`

  const dist = resolve(process.cwd(), 'dist')
  writeFileSync(resolve(dist, 'sitemap.xml'), xml)
  console.log(`✓ sitemap.xml — ${urls.length} urls (${listings.length} listings, ${services.length} services, ${offices.length} rental offices, ${rentalCars.length} rental cars)`)
}

main()
