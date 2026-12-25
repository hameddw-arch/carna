import { anonClient, expect, guardContext, test } from './fixtures'

/** Redesign phase 3: the home page. Read-only; paid «مستعجل» cars are simulated in the browser. */
for (const width of [360, 1366]) {
  test(`home at ${width}px: photo, title, search and services`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 } })
    await guardContext(context)
    const page = await context.newPage()
    try {
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1, name: 'سيارات وورش في سوريا' })).toBeVisible()
      const photo = page.locator('img[src="/images/home-hero.jpg"]')
      await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
      const src = await photo.evaluate((i: HTMLImageElement) => i.currentSrc)
      expect(src).toMatch(width < 768 ? /home-hero-m-\d+\.webp$/ : /home-hero-\d+\.webp$/)
      // The search is on the first screen.
      const search = page.locator('form:has(#hero-make)').getByRole('button', { name: 'ابحث' })
      await expect(search).toBeInViewport({ ratio: 1 })
      for (const to of ['/rent', '/rent/expats', '/workshops', '/inspection', '/post-ad', '/workshop-registration', '/plans']) {
        await expect(page.locator(`main a[href="${to}"], section a[href="${to}"]`).first()).toBeAttached()
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    } finally {
      await context.close()
    }
  })
}

test('«على السريع» shows only paid cars', async ({ browser }) => {
  const { data } = await anonClient().from('listings').select('id').eq('status', 'active').limit(1)
  const id = data?.[0]?.id as string | undefined
  test.skip(!id, 'Needs an active listing.')
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await guardContext(context)
  let paid: string[] = []
  await context.route(url => url.pathname.endsWith('/rpc/live_promoted_listing_ids'), async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    const urgent = route.request().postDataJSON()?.p_type === 'urgent'
    await route.fulfill({ json: urgent ? paid : [], headers: { 'access-control-allow-origin': '*' } })
  })
  const page = await context.newPage()
  const heading = page.getByRole('heading', { name: 'سيارات... على السريع' })
  const latest = page.locator('section', { has: page.getByRole('heading', { name: 'أحدث السيارات المعروضة' }) })
  try {
    await page.goto('/')
    await expect(latest.locator('article').first()).toBeVisible()
    await expect(heading).toHaveCount(0)

    paid = [id!]
    await page.reload()
    await expect(heading).toBeVisible()
    await expect(page.locator('section', { has: heading }).locator('article')).toHaveCount(1)
  } finally {
    await context.close()
  }
})
