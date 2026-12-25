import { anonClient, expect, guardContext, test } from './fixtures'

/** Redesign phase 4: rental, workshops and plans pages. Read-only. */
for (const width of [360, 1366]) {
  test(`rental, workshops and plans at ${width}px`, async ({ browser }) => {
    const db = anonClient()
    const { data: workshops, error } = await db.from('services').select('id, name').eq('status', 'active').limit(1)
    expect(error).toBeNull()
    test.skip(!workshops?.length, 'no active workshop on staging')
    const workshop = workshops![0]

    const context = await browser.newContext({ viewport: { width, height: 800 } })
    await guardContext(context)
    const page = await context.newPage()
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    try {
      // The directory leads with workshops; the plans table lives on /plans only.
      await page.goto('/workshops')
      await expect(page.getByRole('heading', { level: 1, name: 'دليل الورشات والخدمات' })).toBeVisible()
      const results = page.getByRole('region', { name: 'الورشات', exact: true })
      await expect(results.locator('a[href^="/workshop/"]').first()).toBeVisible()
      await expect(page.getByRole('link', { name: 'اشترك الآن' })).toHaveCount(0)
      await noOverflow()

      // Filters narrow the list and can be cleared.
      const all = await results.locator('a[href^="/workshop/"]').count()
      await page.locator('fieldset input[type="checkbox"]').first().check()
      await page.getByRole('button', { name: 'مسح الفلاتر' }).click()
      await expect(results.locator('a[href^="/workshop/"]')).toHaveCount(all)

      await page.locator('div:not(footer *) > a[href="/plans"]:visible', { hasText: 'باقات الورشات' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'باقات الاشتراك' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'ابدأ مجاناً' }).or(page.getByRole('button', { name: 'اشترك الآن' })).first()).toBeVisible()
      await noOverflow()

      await page.goto(`/workshop/${workshop.id}`)
      await expect(page.getByRole('heading', { level: 1, name: workshop.name })).toBeVisible()
      await expect(page.getByRole('region', { name: 'صور الورشة' })).toBeVisible()
      // Visitors are asked to sign in before rating.
      await expect(page.getByText('لتقييم هذه الورشة')).toBeVisible()
      await expect(page.getByLabel('تجربتك مع الورشة')).toHaveCount(0)
      await noOverflow()

      for (const url of ['/rent', '/rent/expats', '/inspection']) {
        await page.goto(url)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await noOverflow()
      }
    } finally {
      await context.close()
    }
  })
}
