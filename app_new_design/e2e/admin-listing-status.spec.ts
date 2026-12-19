import { test, expect, contextFor } from './fixtures'

// Follow-up 26: the admin approves a pending listing, disables it, and enables
// it again from the dashboard. Disabling used to send 'inactive', which
// listings_status_check rejects; it now sends 'expired'. The test listing is
// left expired. Nothing is deleted.
test('admin approves, disables and re-enables a listing', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const title = `E2E status ${Date.now()}`
  const { data: ad, error } = await seller.client.from('listings').insert({
    user_id: seller.user.id, title, make: 'E2E', model: 'E2E-STATUS', year: 2020, km: 1000,
    fuel: 'بنزين', transmission: 'أوتوماتيك', color: 'أبيض', city: 'اللاذقية',
    price: 1000000, price_currency: 'SYP', description: 'اختبار آلي على staging',
  }).select('id').single()
  expect(error).toBeNull()
  const status = async () => {
    const { data } = await admin.client.from('listings').select('status').eq('id', ad!.id).single()
    return data!.status
  }

  try {
    const page = admin.page
    page.on('dialog', d => { throw new Error(`unexpected dialog: ${d.message()}`) })
    await page.goto('/admin')
    const row = page.locator('tr', { has: page.getByText(title, { exact: true }) })
    await expect(row.getByText('بانتظار الموافقة')).toBeVisible()

    await row.getByRole('button', { name: 'قبول' }).click()
    await expect(row.getByText('فعال', { exact: true })).toBeVisible()
    await expect.poll(status).toBe('active')

    await row.getByTitle('تغيير الحالة').click()
    await expect(row.getByText('غير فعال')).toBeVisible()
    await expect.poll(status).toBe('expired')

    await row.getByTitle('تغيير الحالة').click()
    await expect(row.getByText('فعال', { exact: true })).toBeVisible()
    await expect.poll(status).toBe('active')
  } finally {
    await admin.client.from('listings').update({ status: 'expired' }).eq('id', ad!.id)
    await seller.context.close(); await admin.context.close()
  }
})
