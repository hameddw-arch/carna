import { test, expect, contextFor } from './fixtures'

/**
 * «تبليغ عن الإعلان» (migration 44) at 375px.
 * The buyer reports the seller's active listing from /car/:id; the seller sees no
 * report button on their own listing; the admin finds it in «البلاغات» and closes it
 * as «رفض البلاغ». Nothing is deleted: the test report stays as dismissed.
 */
const LISTING_ID = '1a000000-0000-4000-8000-000000000001' // seller@carna.test, active, staging seed

test('listing reports: buyer reports, admin dismisses', async ({ browser }) => {
  test.setTimeout(90_000)
  const theme = process.env.THEME ?? 'light'
  const buyer = await contextFor(browser, 'buyer')
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  for (const c of [buyer, seller, admin]) {
    await c.context.addInitScript(t => localStorage.setItem('theme', t), theme)
    await c.page.setViewportSize({ width: 375, height: 812 })
  }
  const shot = (p: typeof buyer.page, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/report-${name}-375-${theme}.png`, fullPage: name !== 'dialog' }) : Promise.resolve()
  const fits = async (p: typeof buyer.page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

  // Seller: no button on their own listing.
  await seller.page.goto(`/car/${LISTING_ID}`)
  await expect(seller.page.getByText('معلومات البائع')).toBeVisible()
  await expect(seller.page.getByTestId('report-listing')).toHaveCount(0)

  // Buyer reports with «other», which needs details.
  const note = `e2e ${Date.now()}`
  const page = buyer.page
  await page.goto(`/car/${LISTING_ID}`)
  await page.getByTestId('report-listing').click()
  const dialog = page.getByTestId('report-dialog')
  await expect(dialog).toBeVisible()
  const send = dialog.getByRole('button', { name: 'إرسال البلاغ' })
  await expect(send).toBeDisabled()
  await dialog.getByText('سبب آخر').click()
  await expect(send).toBeDisabled()
  await dialog.locator('textarea').fill(note)
  await fits(page)
  await shot(page, 'dialog')
  await send.click()
  await expect(dialog.getByText('وصل بلاغك', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'تم' }).click()
  await expect(dialog).toHaveCount(0)

  // Admin: the open report is listed; dismiss it.
  const ap = admin.page
  await ap.goto('/admin')
  await ap.getByRole('navigation', { name: 'أقسام لوحة الإدارة' }).getByRole('button', { name: /البلاغات/ }).click()
  const item = ap.getByTestId('admin-listing-report').filter({ hasText: note })
  await expect(item).toBeVisible()
  await expect(item.getByRole('link')).toHaveAttribute('href', `/car/${LISTING_ID}`)
  await fits(ap)
  await shot(ap, 'admin')
  await item.getByRole('button', { name: 'رفض البلاغ' }).click()
  await expect(item).toHaveCount(0)

  const { data } = await admin.client.from('listing_reports').select('status').eq('details', note).single()
  expect(data!.status).toBe('dismissed')
})
