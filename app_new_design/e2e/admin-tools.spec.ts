import { test, expect, contextFor } from './fixtures'

/**
 * Migration 46 and the four admin tabs at 375px: the admin finds a pending
 * listing by search, rejects it with a reason the seller then sees on their
 * dashboard, and approves it again; the wallet history, broadcast form and
 * static-page editor render. The test listing is left expired, the terms page
 * is saved with its built-in text. Nothing is deleted; no broadcast is sent.
 */
test('admin tools: listing review, wallet history, broadcast, static pages at 375px', async ({ browser }) => {
  test.setTimeout(120_000)
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const theme = process.env.THEME ?? 'light'
  for (const c of [seller, admin]) await c.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  const title = `E2E review ${Date.now()}`
  const reason = 'الصور غير واضحة أو لا تخص السيارة'
  const { data: ad, error } = await seller.client.from('listings').insert({
    user_id: seller.user.id, title, make: 'E2E', model: 'E2E-REVIEW', year: 2020, km: 1000,
    fuel: 'بنزين', transmission: 'أوتوماتيك', color: 'أبيض', city: 'اللاذقية',
    price: 1000000, price_currency: 'SYP', description: 'اختبار آلي على staging',
  }).select('id').single()
  expect(error).toBeNull()
  const row = async () => (await admin.client.from('listings').select('status, reject_reason').eq('id', ad!.id).single()).data

  const page = admin.page
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (p: typeof page, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/m46-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const strip = page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' })
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

  try {
    await page.goto('/admin')
    await strip.getByRole('button', { name: /الإعلانات/ }).click()
    await page.getByTestId('admin-listings-search').fill(title)
    const card = page.getByTestId('admin-listing-row').filter({ hasText: title })
    await expect(card).toHaveCount(1)
    await expect(page.getByTestId('admin-listings-total')).toHaveText('إعلان واحد')
    await noOverflow()

    await card.getByTestId('reject-listing').click()
    await card.getByRole('button', { name: reason }).click()
    await expect(card.getByTestId('reject-reason')).toHaveValue(reason)
    await shot(page, 'reject-form')
    await card.getByTestId('confirm-reject').click()
    await expect.poll(row).toEqual({ status: 'rejected', reject_reason: reason })

    // The seller sees why.
    await seller.page.setViewportSize({ width: 375, height: 812 })
    await seller.page.goto('/dashboard')
    const note = seller.page.getByTestId('listing-reject-reason').filter({ hasText: reason })
    await expect(note).toBeVisible()
    await note.scrollIntoViewIfNeeded()
    await shot(seller.page, 'seller-reason')

    await page.getByTestId('admin-listings-status').selectOption('rejected')
    await expect(card.getByText(`سبب الرفض: ${reason}`)).toBeVisible()
    await card.getByTestId('approve-listing').click()
    await expect.poll(row).toEqual({ status: 'active', reject_reason: null })

    await strip.getByRole('button', { name: /المحفظة/ }).click()
    await expect(page.getByTestId('wallet-history-total')).toBeVisible()
    await noOverflow()
    await shot(page, 'wallet')

    await strip.getByRole('button', { name: /إشعار عام/ }).click()
    await expect(page.getByTestId('broadcast-send')).toBeDisabled()
    await page.getByTestId('broadcast-text').fill('نص تجريبي لا يُرسل')
    await expect(page.getByTestId('broadcast-send')).toBeEnabled()
    await noOverflow()
    await shot(page, 'broadcast')

    await strip.getByRole('button', { name: /الصفحات/ }).click()
    await expect(page.getByTestId('page-section').first()).toBeVisible()
    await page.getByRole('button', { name: 'استعادة النص الأصلي' }).click()
    await page.getByTestId('page-save').click()
    await expect(page.getByTestId('page-msg')).toHaveText(/حُفظت الصفحة/)
    await noOverflow()
    await shot(page, 'pages')

    await seller.page.goto('/terms')
    await expect(seller.page.getByText(/آخر تحديث/)).toBeVisible()
  } finally {
    await admin.client.from('listings').update({ status: 'expired' }).eq('id', ad!.id)
    await seller.context.close(); await admin.context.close()
  }
})
