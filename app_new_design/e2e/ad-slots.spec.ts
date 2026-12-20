import { test, expect, contextFor, guardContext, anonClient } from './fixtures'

// P2-02: ad slots as a visitor sees them, at 375px. Campaigns cannot be made
// from a client (promotions are server-only), so this needs live E2E-AD
// campaigns seeded on staging (home_banner, targeted_banner for دمشق, native,
// inspection_priority for the دمشق workshop). Without them it is skipped.
test('visitor sees labelled paid slots; impressions and clicks are logged', async ({ browser }) => {
  const admin = await contextFor(browser, 'admin')
  const { data: seeded } = await admin.client.from('promotions')
    .select('id, type').like('headline_ar', 'E2E-AD%').eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
  const byType = new Map((seeded ?? []).map(p => [p.type as string, p.id as string]))
  test.skip(byType.size < 4, 'no seeded E2E-AD campaigns on staging')

  const events = async (id: string, event: string) => {
    const { count } = await admin.client.from('ad_events').select('id', { count: 'exact', head: true })
      .eq('promotion_id', id).eq('event', event)
    return count ?? 0
  }

  const context = await browser.newContext({ viewport: { width: 375, height: 812 } })
  await guardContext(context)
  const page = await context.newPage()
  try {
    // Home: the paid banner, labelled «ممول»; one impression once it is half on screen.
    const homeId = byType.get('home_banner')!
    const homeImpr = await events(homeId, 'impression')
    await page.goto('/')
    const banner = page.getByRole('link', { name: /E2E-AD بانر الرئيسية/ })
    await banner.scrollIntoViewIfNeeded()
    await expect(banner).toBeVisible()
    await expect(banner.getByText('ممول')).toBeVisible()
    await expect.poll(() => events(homeId, 'impression')).toBe(homeImpr + 1)
    await page.screenshot({ path: 'test-results/ad-home-375.png' })
    const homeClicks = await events(homeId, 'click')
    await banner.click()
    await expect(page).toHaveURL(/\/workshops$/)
    await expect.poll(() => events(homeId, 'click')).toBe(homeClicks + 1)

    // Workshops with no city chosen: the only targeted banner is limited to دمشق, so the
    // internal «أعلن هنا» shows (never labelled «ممول»).
    await expect(page.getByRole('link', { name: /أعلن هنا لمن يبحث/ })).toBeVisible()

    // Car page in دمشق: the targeted banner (external link, sponsored) and the inspection workshop.
    const { data: car } = await anonClient().from('listings').select('id').eq('status', 'active').eq('city', 'دمشق').limit(1).single()
    await page.goto(`/car/${car!.id}`)
    const targeted = page.getByRole('link', { name: /E2E-AD إعلان موجّه لدمشق/ })
    await expect(targeted).toBeVisible()
    await expect(targeted).toHaveAttribute('rel', /sponsored/)
    await expect(targeted).toHaveAttribute('target', '_blank')
    const inspection = page.getByRole('link', { name: /افحص السيارة في دمشق/ })
    await expect(inspection).toBeVisible()
    await expect(inspection.getByText('ممول')).toBeVisible()
    await inspection.scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'test-results/ad-car-375.png' })

    // Browse: the sponsored listing is the third card, labelled «ممول».
    await page.goto('/browse')
    const third = page.locator('h2:has-text("قائمة السيارات") + div > div').nth(2)
    await expect(third.getByText('ممول')).toBeVisible()
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await third.scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'test-results/ad-browse-375-dark.png' })
  } finally {
    await context.close()
    await admin.context.close()
  }
})
