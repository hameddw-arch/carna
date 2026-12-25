import type { BrowserContext } from '@playwright/test'
import { anonClient, expect, guardContext, test } from './fixtures'

/**
 * What the workshop plans promise (migration 47). Read-only: the workshops and
 * their live plans are answered here, the pages and the plan texts are real.
 */
const workshop = (n: number, name: string, extra = {}) => ({
  id: `5e000000-0000-4000-8000-0000000000${n}`, name, city: 'دمشق', status: 'active', verified: false,
  rating: 0, reviews_count: 0, subscription_tier: 'free', service_categories: { name: 'ميكانيك' }, service_images: [], ...extra,
})
const FREE = workshop(11, 'ورشة مجانية')
// Paid once, ended since: the old column still says premium.
const ENDED = workshop(12, 'ورشة انتهت باقتها', { subscription_tier: 'premium' })
const FEATURED = workshop(13, 'ورشة باقة مميزة')
const GOLD = workshop(14, 'ورشة باقة ذهبية')
const ALL = [FREE, ENDED, FEATURED, GOLD]

async function mockWorkshops(context: BrowserContext) {
  await context.route(/\/rest\/v1\/services\?/, r => {
    const id = new URL(r.request().url()).searchParams.get('id')?.replace('eq.', '')
    return r.fulfill({ json: id ? ALL.find(w => w.id === id) : ALL })
  })
  await context.route(/\/rpc\/workshop_paid_tiers/, r => r.fulfill({
    json: [{ service_id: FEATURED.id, tier: 'featured' }, { service_id: GOLD.id, tier: 'gold' }],
  }))
  await context.route(/\/rpc\/pick_promotion/, r => r.fulfill({ json: [] }))
  await context.route(/\/rpc\/pick_gold_inspection_workshop/, r => r.fulfill({
    json: [{ service_id: GOLD.id, service_name: GOLD.name, service_city: 'دمشق', service_logo: null }],
  }))
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`paid workshops get what their plan says (360px, ${colorScheme})`, async ({ browser }, info) => {
    const { data: car } = await anonClient().from('listings').select('id').eq('status', 'active').not('city', 'is', null).limit(1).maybeSingle()
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, colorScheme })
    await guardContext(context)
    await mockWorkshops(context)
    await context.addInitScript(t => localStorage.setItem('theme', t), colorScheme)
    const page = await context.newPage()
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    try {
      // Directory: gold, featured, then the rest; the badge only on live plans.
      await page.goto('/workshops')
      const results = page.getByRole('region', { name: 'الورشات', exact: true })
      const cards = results.locator('a[href^="/workshop/"]')
      await expect(cards.first()).toBeVisible()
      const order = await cards.evaluateAll(els => [...new Set(els.map(e => e.getAttribute('href')))])
      expect(order).toEqual([GOLD, FEATURED, FREE, ENDED].map(w => `/workshop/${w.id}`))
      await expect(results.getByText('مميزة', { exact: true })).toHaveCount(2)
      await expect(results.getByText(/مشتركة في باقة مدفوعة/)).toBeVisible()
      await noOverflow()
      await results.scrollIntoViewIfNeeded()
      await page.screenshot({ path: info.outputPath('directory.png'), fullPage: true })

      // Workshop page: the badge while the plan is live, none after it ended.
      const main = page.locator('main')
      await page.goto(`/workshop/${FEATURED.id}`)
      await expect(page.getByRole('heading', { level: 1, name: FEATURED.name })).toBeVisible()
      await expect(main.getByText('مميزة', { exact: true }).first()).toBeVisible()
      await noOverflow()
      await page.screenshot({ path: info.outputPath('details.png') })
      await page.goto(`/workshop/${ENDED.id}`)
      await expect(page.getByRole('heading', { level: 1, name: ENDED.name })).toBeVisible()
      await expect(main.getByText('مميزة', { exact: true })).toHaveCount(0)

      // Home: the gold workshop comes first.
      await page.goto('/')
      const home = page.locator('section', { has: page.getByRole('heading', { name: 'أبرز ورشات الصيانة' }) })
      await home.scrollIntoViewIfNeeded()
      await expect(home.locator('a[href^="/workshop/"]').first()).toHaveAttribute('href', `/workshop/${GOLD.id}`)

      // Car page: with no campaign, the gold workshop is suggested, marked «ممول».
      if (car) {
        await page.goto(`/car/${car.id}`)
        const inspection = page.getByRole('link', { name: /افحص السيارة في دمشق/ })
        await expect(inspection).toHaveAttribute('href', `/workshop/${GOLD.id}`)
        await expect(inspection.getByText('ممول')).toBeVisible()
      }

      // Plans: the texts name the place each benefit applies to.
      await page.goto('/plans')
      await expect(page.getByText('ظهور أعلى في دليل الورشات').first()).toBeVisible()
      await expect(page.getByText('أولوية في البحث')).toHaveCount(0)
      await noOverflow()
      await page.screenshot({ path: info.outputPath('plans.png'), fullPage: true })
    } finally {
      await context.close()
    }
  })
}
