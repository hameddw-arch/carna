import { test, expect, contextFor } from './fixtures'

/**
 * P2-08 at 375px: the buyer saves a /browse search («أعلمني بالسيارات الجديدة»); when the
 * admin approves a matching listing of the seller, the database notifies the buyer.
 * The cap is 3 per Damascus day, so on a day with 3 alerts already sent the test checks
 * that no 4th arrives. Each run uses its own make so it only matches its own listing.
 * At the end the alert is paused from the favorites page and the listing is expired;
 * nothing is deleted.
 */
test('saved search: buyer is notified when a matching listing is approved', async ({ browser }) => {
  test.setTimeout(150_000)
  const theme = process.env.THEME ?? 'light'
  const shot = (p: import('@playwright/test').Page, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/p208-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()

  const buyer = await contextFor(browser, 'buyer')
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const make = `E2E-SS-${Date.now()}`
  let listingId: string | undefined

  try {
    const page = buyer.page
    await page.context().addInitScript(t => localStorage.setItem('theme', t), theme)
    await page.setViewportSize({ width: 375, height: 812 })

    // Without filters there is nothing to save.
    await page.goto('/browse')
    await expect(page.getByRole('heading', { level: 1, name: 'جميع السيارات المعروضة' })).toBeVisible()
    await expect(page.getByTestId('save-search')).toHaveCount(0)

    await page.goto(`/browse?make=${encodeURIComponent(make)}&priceTo=900000000`)
    await expect(page.getByTestId('save-search')).toBeEnabled()
    await page.getByTestId('save-search').click()
    await expect(page.getByTestId('save-search-done')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(page, 'browse')

    const { data: saved } = await buyer.client.from('saved_searches').select('id, filters, active')
      .eq('filters->>make', make)
    expect(saved).toHaveLength(1)
    expect(saved![0]).toMatchObject({ active: true, filters: { make, priceTo: 900000000 } })

    // Another user cannot read or pause it.
    const { data: foreign } = await seller.client.from('saved_searches').select('id').eq('id', saved![0].id)
    expect(foreign).toEqual([])
    const { error: foreignPause } = await seller.client.rpc('set_saved_search_active', { p_id: saved![0].id, p_active: false })
    expect(foreignPause).not.toBeNull()

    // How many alerts the buyer already had today (Damascus), to know if this one is under the cap.
    const dayStart = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Damascus' }))
    dayStart.setHours(0, 0, 0, 0)
    const offsetMs = new Date().getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Damascus' })).getTime()
    const since = new Date(dayStart.getTime() + offsetMs).toISOString()
    const { count: before } = await buyer.client.from('notifications').select('id', { count: 'exact', head: true })
      .eq('type', 'saved_search').gte('created_at', since)

    // The seller posts a matching listing (pending): no alert until it is approved.
    const { data: ad, error } = await seller.client.from('listings').insert({
      user_id: seller.user.id, title: `${make} اختبار تنبيه`, make, model: 'X', year: 2021, km: 1000,
      fuel: 'بنزين', transmission: 'أوتوماتيك', color: 'أبيض', city: 'دمشق',
      price: 150000000, price_currency: 'SYP', description: 'اختبار آلي على staging',
    }).select('id, status').single()
    expect(error).toBeNull()
    listingId = ad!.id
    const mine = () => buyer.client.from('notifications').select('id, payload')
      .eq('type', 'saved_search').eq('payload->>listingId', listingId!)
    if (ad!.status !== 'active') {
      expect((await mine()).data).toEqual([])
      const { error: approveErr } = await admin.client.from('listings').update({ status: 'active' }).eq('id', listingId)
      expect(approveErr).toBeNull()
    }

    if ((before ?? 0) < 3) {
      await expect.poll(async () => (await mine()).data?.length ?? 0, { timeout: 15_000 }).toBe(1)
      const { data: [n] } = await mine() as { data: { payload: { text: string } }[] }
      expect(n.payload.text).toContain(make)

      // It shows in the bell and links to the listing.
      await page.goto('/favorites')
      const bell = page.getByRole('button', { name: 'الإشعارات' })
      await expect(bell).toContainText(/[1-9]/) // the session is restored and the new alert is unread
      await bell.click()
      const item = page.getByText(n.payload.text)
      await expect(item).toBeVisible()
      await shot(page, 'bell')
      await item.click()
      await expect(page).toHaveURL(new RegExp(`/listing/${listingId}`))
    } else {
      // Cap reached today: the match is recorded but no 4th notification is created.
      await page.waitForTimeout(3000)
      expect((await mine()).data).toEqual([])
    }

    // Pause it from the favorites page (kept, not deleted).
    await page.goto('/favorites#saved-searches')
    const row = page.getByTestId('saved-search').filter({ hasText: make })
    await expect(row).toHaveAttribute('data-active', 'true')
    await shot(page, 'favorites')
    await row.getByTestId('saved-search-toggle').click()
    await expect(row).toHaveAttribute('data-active', 'false')
    const { data: after } = await buyer.client.from('saved_searches').select('active').eq('id', saved![0].id).single()
    expect(after!.active).toBe(false)
  } finally {
    // Pause (never delete) whatever this run saved, even if it failed half-way.
    const { data: left } = await buyer.client.from('saved_searches').select('id').eq('filters->>make', make).eq('active', true)
    for (const r of left ?? []) await buyer.client.rpc('set_saved_search_active', { p_id: r.id, p_active: false })
    if (listingId) await admin.client.from('listings').update({ status: 'expired' }).eq('id', listingId)
    await buyer.context.close(); await seller.context.close(); await admin.context.close()
  }
})
