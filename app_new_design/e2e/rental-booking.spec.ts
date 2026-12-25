import { test, expect, contextFor } from './fixtures'

/**
 * P3-03: booking without payment at 375px. A visitor sees the server estimate and a sign-in
 * prompt; the buyer sends a request and gets the WhatsApp link; the office confirms and
 * completes it; the buyer reviews the office. A second request is cancelled by the buyer.
 * Uses the paused test car of the e2e office (P3-02) and pauses it again at the end.
 * Nothing is deleted: requests and the review stay as staging test data.
 */
const CAR_ID = 'da9deab7-ef84-4f62-8de9-0f4e5da2d9cc'

function plusDays(n: number) {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

test('rentals: request, office confirms and completes, customer reviews', async ({ browser }) => {
  test.setTimeout(180_000)
  const theme = process.env.THEME ?? 'light'
  const seller = await contextFor(browser, 'seller')
  const buyer = await contextFor(browser, 'buyer')
  const visitorCtx = await browser.newContext()
  const visitor = await visitorCtx.newPage()
  for (const c of [seller.context, buyer.context, visitorCtx]) await c.addInitScript(t => localStorage.setItem('theme', t), theme)
  for (const p of [seller.page, buyer.page, visitor]) await p.setViewportSize({ width: 375, height: 812 })
  const shot = (p: typeof visitor, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/p303-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const fits = async (p: typeof visitor) =>
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

  // Distinct dates per run so the duplicate guard does not trip on reruns.
  const offset = 20 + (Date.now() % 300)
  const from = plusDays(offset)
  const to = plusDays(offset + 8) // 8 days = 1 week + 1 day
  const stamp = Date.now().toString().slice(-6)
  const location = `مطار دمشق — اختبار ${stamp}`

  const { error: actErr } = await seller.client.from('rental_cars').update({ is_active: true }).eq('id', CAR_ID)
  expect(actErr).toBeNull()
  try {
    // 1. Visitor: live estimate from the server, sign-in prompt instead of the submit button.
    await visitor.goto(`/rent/car/${CAR_ID}?from=${from}&to=${to}`)
    await expect(visitor.getByRole('heading', { name: 'طلب الحجز' })).toBeVisible()
    await expect(visitor.getByText('أسبوع واحد + يوم واحد')).toBeVisible()
    await expect(visitor.getByText(/السعر النهائي يؤكده المكتب/)).toBeVisible()
    await expect(visitor.getByText('لا تحوّل أي مبلغ قبل تأكيد المكتب', { exact: false })).toBeVisible()
    await expect(visitor.getByRole('link', { name: 'سجّل الدخول لإرسال الطلب' })).toBeVisible()
    await fits(visitor)
    await shot(visitor, 'visitor')

    // 2. Buyer sends the request.
    const page = buyer.page
    await page.goto(`/rent/car/${CAR_ID}?from=${from}&to=${to}`)
    await expect(page.getByText('أسبوع واحد + يوم واحد')).toBeVisible()
    await expect(page.getByLabel('الاسم')).not.toHaveValue('')
    await page.getByLabel('مكان الاستلام').fill(location)
    await page.getByText('أنا مغترب أزور سوريا').click()
    await shot(page, 'form')
    await page.getByRole('button', { name: 'أرسل طلب الحجز' }).click()
    const done = page.getByRole('status').filter({ hasText: 'تم حفظ طلبك' })
    await expect(done).toBeVisible()
    const wa = await done.getByRole('link', { name: 'أرسل الطلب على واتساب' }).getAttribute('href')
    expect(wa).toMatch(/^https:\/\/wa\.me\/\d+\?text=/)
    const waText = decodeURIComponent(wa!.split('?text=')[1])
    expect(waText).toContain('طلب حجز من كارنا #')
    expect(waText).toContain(`من ${from} إلى ${to}`)
    expect(waText).toContain(`الاستلام: ${location}`)
    await fits(page)
    await shot(page, 'sent')

    // 3. Office: notification link opens the requests tab; confirm, then complete.
    const sp = seller.page
    await sp.goto('/rent/dashboard?tab=requests')
    const card = sp.locator('article').filter({ hasText: location })
    await expect(card).toContainText('جديد')
    await expect(card).toContainText('مغترب')
    await card.getByRole('button', { name: 'تأكيد' }).click()
    await expect(card).toContainText('مؤكد')
    await card.getByRole('button', { name: 'تم التسليم والإرجاع' }).click()
    await expect(card).toContainText('مكتمل')
    await expect(card.getByRole('button', { name: 'إلغاء' })).toHaveCount(0)
    await fits(sp)
    await shot(sp, 'office')

    // 4. Buyer: notification and review.
    const { data: notes } = await buyer.client.from('notifications').select('type, payload')
      .eq('user_id', buyer.user.id).eq('type', 'rental_request_completed').order('created_at', { ascending: false }).limit(1)
    expect(notes?.[0]?.payload?.link).toBe('/dashboard/rentals')
    await page.goto('/dashboard/rentals')
    await expect(page.getByRole('heading', { level: 1, name: 'حجوزاتي' })).toBeVisible()
    const mine = page.getByRole('listitem').filter({ hasText: `من ${from} إلى ${to}` })
    await expect(mine).toContainText('مكتمل')
    await mine.getByRole('button', { name: 'قيّم المكتب' }).click()
    await mine.getByRole('button', { name: 'أرسل التقييم' }).click()
    await expect(mine.getByRole('alert')).toContainText('اختر عدد النجوم')
    await mine.getByRole('button', { name: '5 من 5' }).click()
    await mine.getByRole('textbox').fill(`خدمة ممتازة — اختبار ${stamp}`)
    await mine.getByRole('button', { name: 'أرسل التقييم' }).click()
    await expect(mine).toContainText('شكراً لتقييمك')
    await fits(page)
    await shot(page, 'reviewed')

    // 5. A second request, cancelled by the buyer; the office sees it cancelled.
    const from2 = plusDays(offset + 1), to2 = plusDays(offset + 3)
    const { error: rpcErr } = await buyer.client.rpc('create_rental_request', {
      p_car_id: CAR_ID, p_pickup: from2, p_return: to2, p_with_driver: false,
      p_pickup_location: `${location} (2)`, p_notes: null, p_is_expat: false, p_name: null,
    })
    expect(rpcErr).toBeNull()
    const { error: dupErr } = await buyer.client.rpc('create_rental_request', {
      p_car_id: CAR_ID, p_pickup: from2, p_return: to2, p_with_driver: false,
      p_pickup_location: null, p_notes: null, p_is_expat: false, p_name: null,
    })
    expect(dupErr?.message).toContain('DUPLICATE_REQUEST')
    await page.reload()
    const second = page.getByRole('listitem').filter({ hasText: `من ${from2} إلى ${to2}` })
    await second.getByRole('button', { name: 'إلغاء الطلب' }).click()
    await expect(second).toContainText('ملغى')
    await sp.reload()
    await expect(sp.locator('article').filter({ hasText: `${location} (2)` })).toContainText('ملغى')

    // 6. The review shows on the office page.
    await visitor.goto('/rent/office/e2e-carna-rent')
    await expect(visitor.getByText(`خدمة ممتازة — اختبار ${stamp}`)).toBeVisible()
  } finally {
    await seller.client.from('rental_cars').update({ is_active: false }).eq('id', CAR_ID)
    await seller.context.close()
    await buyer.context.close()
    await visitorCtx.close()
  }
})
