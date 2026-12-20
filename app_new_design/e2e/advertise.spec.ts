import { test, expect, contextFor, anonClient } from './fixtures'

/**
 * P2-07: /advertise at 375px. A visitor who is not signed in sees the types and prices
 * from promotion_prices and sends an inquiry; only an admin can read it and change its
 * status. Each run uses a fresh phone number (the server allows 3 a day per phone).
 * Rows are closed at the end, never deleted.
 */
test('advertise: visitor sends an inquiry, admin handles it', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const theme = process.env.THEME ?? 'light'
  await page.context().addInitScript(t => localStorage.setItem('theme', t), theme)
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (p: typeof page, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/p207-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()

  const stamp = Date.now().toString()
  const phone = '09' + stamp.slice(-8)
  const message = `أريد بانراً في الرئيسية لمعرضي — اختبار ${stamp}`

  // Prices come from the database.
  const { data: prices } = await anonClient().from('promotion_prices')
    .select('type, name_ar, price_syp').eq('is_active', true).gt('price_syp', 0)
  await page.goto('/advertise')
  await expect(page.getByRole('heading', { level: 1, name: 'أعلن معنا' })).toBeVisible()
  await expect(page.getByTestId('advertise-price')).toHaveCount(prices!.length)
  for (const p of prices!) {
    await expect(page.getByTestId('advertise-price').filter({ hasText: p.name_ar })).toContainText(Number(p.price_syp).toLocaleString('en-US'))
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await shot(page, 'page')

  // Checked in the browser first, then on the server.
  await page.getByRole('button', { name: 'أرسل الطلب' }).click()
  await expect(page.getByRole('alert')).toContainText('اسمك')

  const banner = prices!.find(p => p.type === 'home_banner')
  if (banner) {
    await page.getByTestId('advertise-price').filter({ hasText: banner.name_ar }).getByRole('button', { name: 'اطلب هذا الإعلان' }).click()
    await expect(page.getByLabel('نوع الإعلان')).toHaveValue('home_banner')
  }
  await page.getByLabel('الاسم').fill('معرض الاختبار')
  await page.getByLabel('رقم الهاتف أو واتساب').fill(phone)
  await page.getByLabel(/اسم النشاط/).fill('معرض E2E')
  await page.getByLabel('رسالتك').fill(message)
  await page.getByRole('button', { name: 'أرسل الطلب' }).click()
  await expect(page.getByTestId('advertise-sent')).toBeVisible()
  await shot(page, 'sent')

  // Visitors cannot read inquiries, a signed-in non-admin sees none and cannot change them.
  const anonRead = await anonClient().from('ad_inquiries').select('id').limit(1)
  expect(anonRead.error).not.toBeNull()
  const seller = await contextFor(browser, 'seller')
  const { data: sellerRows } = await seller.client.from('ad_inquiries').select('id').eq('phone', phone)
  expect(sellerRows).toEqual([])
  const { error: sellerUpdate } = await seller.client.rpc('admin_update_ad_inquiry', { p_id: '00000000-0000-4000-8000-000000000000', p_status: 'closed', p_note: null })
  expect(sellerUpdate).not.toBeNull()
  await seller.context.close()

  // Admin: the inquiry is in «طلبات الإعلان», marked contacted with a note.
  const admin = await contextFor(browser, 'admin')
  const ap = admin.page
  await admin.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  await ap.setViewportSize({ width: 375, height: 812 })
  try {
    await ap.goto('/admin')
    await ap.getByRole('navigation', { name: 'أقسام لوحة الإدارة' }).getByRole('button', { name: /طلبات الإعلان/ }).click()
    const card = ap.getByTestId('admin-ad-inquiry').filter({ hasText: stamp })
    await expect(card).toBeVisible()
    await expect(card).toContainText('معرض E2E')
    expect(await ap.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(ap, 'admin')
    await card.getByLabel('ملاحظة داخلية').fill('اتصلت به، ينتظر عرض السعر')
    await card.getByRole('button', { name: 'تم التواصل' }).click()
    await expect(card).toHaveCount(0) // leaves the «جديدة» list
    const { data: row } = await admin.client.from('ad_inquiries')
      .select('status, admin_note, ad_type, phone, business').ilike('message', `%${stamp}%`).single()
    expect(row).toEqual({
      status: 'contacted', admin_note: 'اتصلت به، ينتظر عرض السعر',
      ad_type: banner ? 'home_banner' : null, phone, business: 'معرض E2E',
    })
  } finally {
    const { data: mine } = await admin.client.from('ad_inquiries').select('id').ilike('message', `%${stamp}%`)
    for (const r of mine ?? []) await admin.client.rpc('admin_update_ad_inquiry', { p_id: r.id, p_status: 'closed', p_note: 'اختبار e2e' })
    await admin.context.close()
  }
})
