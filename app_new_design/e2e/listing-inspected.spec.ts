import { test, expect, contextFor } from './fixtures'

// Follow-up: the admin marks a listing as inspected from the dashboard table, the car
// page shows «مفحوصة», and the admin clears it again. Owners cannot set it themselves.
test('admin toggles the inspected badge at 375px', async ({ browser }) => {
  test.setTimeout(120_000)
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const theme = process.env.THEME ?? 'light'
  await admin.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  const page = admin.page
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/inspected-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  let LISTING_ID = ''
  try {
    // A fresh active listing, so it is first in the admin table.
    const name = `E2E فحص ${Date.now()}`
    const { data: ad, error } = await seller.client.from('listings').insert({
      user_id: seller.user.id, title: name, make: 'E2E', model: 'E2E-INSPECT', year: 2020, km: 1000,
      fuel: 'بنزين', transmission: 'أوتوماتيك', color: 'أبيض', city: 'دمشق',
      price: 1000000, price_currency: 'SYP', description: 'اختبار آلي على staging',
    }).select('id').single()
    expect(error).toBeNull()
    LISTING_ID = ad!.id
    expect((await admin.client.from('listings').update({ status: 'active' }).eq('id', LISTING_ID)).error).toBeNull()

    // The owner's write is ignored by listings_guard.
    await seller.client.from('listings').update({ inspected_at: new Date().toISOString() }).eq('id', LISTING_ID)
    const { data: after } = await admin.client.from('listings').select('inspected_at').eq('id', LISTING_ID).single()
    expect(after?.inspected_at).toBeNull()

    await page.goto('/admin')
    const row = page.locator('tr').filter({ has: page.getByTestId('toggle-inspected') }).filter({ hasText: name }).first()
    const toggle = row.getByTestId('toggle-inspected')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await toggle.scrollIntoViewIfNeeded()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(toggle).toContainText('مفحوصة')
    await shot('admin')

    const { data: on } = await admin.client.from('listings').select('inspected_at').eq('id', LISTING_ID).single()
    expect(on?.inspected_at).not.toBeNull()

    await page.goto(`/car/${LISTING_ID}`)
    await expect(page.getByText('مفحوصة', { exact: true })).toBeVisible()
    await shot('car')

    await page.goto('/admin')
    await row.getByTestId('toggle-inspected').click()
    await expect(row.getByTestId('toggle-inspected')).toHaveAttribute('aria-pressed', 'false')
    const { data: off } = await admin.client.from('listings').select('inspected_at').eq('id', LISTING_ID).single()
    expect(off?.inspected_at).toBeNull()
  } finally {
    // Taken off the site, not deleted.
    if (LISTING_ID) await admin.client.from('listings').update({ inspected_at: null, status: 'expired' }).eq('id', LISTING_ID)
    await seller.context.close()
    await admin.context.close()
  }
})
