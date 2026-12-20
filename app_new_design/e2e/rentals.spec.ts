import { test, expect, contextFor, anonClient, PNG } from './fixtures'

/**
 * P3-02: rental offices at 375px. The seller registers an office with a private licence,
 * the admin approves and verifies it, the seller adds a car, and a visitor finds it on
 * /rent, its page and the office page. Staging's upload Worker is a dead port, so uploads
 * are answered here; the licence key still has to pass the database guard.
 * Nothing is deleted: the office stays as test data (one per owner) and the car is paused at the end.
 */
test('rentals: register office, admin approval, car listed publicly', async ({ browser }) => {
  test.setTimeout(180_000)
  const theme = process.env.THEME ?? 'light'
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const visitorCtx = await browser.newContext()
  const visitor = await visitorCtx.newPage()
  for (const c of [seller.context, admin.context, visitorCtx]) await c.addInitScript(t => localStorage.setItem('theme', t), theme)
  const shot = (p: typeof visitor, name: string) => process.env.SHOTS
    ? p.screenshot({ path: `${process.env.SHOTS}/p302-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const page = seller.page
  await page.setViewportSize({ width: 375, height: 812 })
  await visitor.setViewportSize({ width: 375, height: 812 })

  const now = new Date()
  const licenseKey = `licenses/${seller.user.id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.png`
  let n = 0
  await page.route(/\/upload(\?|$)/, async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    const isLicense = route.request().url().includes('type=licenses')
    n += 1
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(isLicense ? { success: true, key: licenseKey } : { success: true, url: `https://img.e2e.test/rent/${n}.png`, key: `listings/${seller.user.id}/e2e/${n}.png` }),
    })
  })

  const stamp = Date.now().toString().slice(-6)
  let carId: string | null = null
  try {
    // 1. Registration (or an edit on reruns: one office per owner, never deleted).
    await page.goto('/rent/register')
    const h1 = page.getByRole('heading', { level: 1, name: /سجّل مكتب التأجير|بيانات مكتب التأجير/ })
    await expect(h1).toBeVisible()
    const fresh = (await h1.textContent())?.includes('سجّل') ?? false
    if (fresh) {
      await page.getByRole('button', { name: 'إرسال للمراجعة' }).click()
      await expect(page.getByRole('alert')).toContainText('اكتب اسم المكتب')
      await page.getByLabel(/اسم المكتب/).fill('مكتب اختبار كارنا للتأجير')
      await page.getByLabel(/رابط الصفحة/).fill('e2e-carna-rent')
      await page.getByLabel(/المحافظة/).selectOption({ index: 1 })
      await page.getByLabel(/رقم الهاتف/).fill('0991000000')
      await page.getByRole('button', { name: 'إرسال للمراجعة' }).click()
      await expect(page.getByRole('alert')).toContainText('ارفع صورة رخصة المكتب')
      await page.locator('input[name="license"]').setInputFiles({ name: 'license.png', mimeType: 'image/png', buffer: PNG })
    }
    await page.getByLabel(/نبذة عن المكتب/).fill(`أسطول نظيف وخدمة توصيل للمطار — اختبار ${stamp}`)
    await page.getByRole('button', { name: fresh ? 'إرسال للمراجعة' : 'حفظ التعديلات' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'تم حفظ بيانات المكتب' })).toBeVisible()
    await expect(page.getByText('حالة الطلب:')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(page, 'register')

    const { data: office } = await seller.client.from('rental_offices').select('id, slug, status, verified').eq('owner_user_id', seller.user.id).single()
    expect(office).toBeTruthy()
    // The licence is private: the visitor cannot read it, the owner can.
    const { data: lic } = await seller.client.from('rental_office_licenses').select('license_image_key').eq('office_id', office!.id).single()
    expect(lic!.license_image_key).toMatch(new RegExp(`^licenses/${seller.user.id}/`))
    const { data: anonLic } = await anonClient().from('rental_office_licenses').select('office_id').eq('office_id', office!.id)
    expect(anonLic ?? []).toHaveLength(0)
    // The owner cannot approve himself.
    await seller.client.from('rental_offices').update({ status: 'approved', verified: true }).eq('id', office!.id)
    const { data: still } = await seller.client.from('rental_offices').select('status, verified').eq('id', office!.id).single()
    expect(still!.status).toBe(office!.status)
    expect(still!.verified).toBe(office!.verified)

    // 2. Admin approves (first run) and verifies, from «مكاتب التأجير».
    await admin.page.setViewportSize({ width: 375, height: 812 })
    await admin.page.goto('/admin')
    await expect(admin.page.getByRole('heading', { level: 1 })).toBeVisible()
    await admin.page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' }).getByRole('button', { name: /التأجير/ }).click()
    await admin.page.getByRole('tab', { name: 'الكل' }).click()
    const row = admin.page.getByTestId('admin-rental-office').filter({ hasText: 'e2e-carna-rent' }).or(
      admin.page.getByTestId('admin-rental-office').filter({ hasText: 'مكتب اختبار كارنا' })).first()
    await expect(row.getByRole('button', { name: 'عرض الرخصة' })).toBeVisible()
    if (office!.status !== 'approved') {
      await row.getByRole('button', { name: 'قبول', exact: true }).click()
      await expect(row.getByText('مقبول')).toBeVisible()
    }
    if (!office!.verified) {
      await row.getByRole('button', { name: 'توثيق', exact: true }).click()
      await expect(row.getByRole('button', { name: 'إلغاء التوثيق' })).toBeVisible()
    }

    // 3. The seller adds a car from the dashboard.
    await page.goto('/rent/dashboard')
    await expect(page.getByText('سيارات نشطة')).toBeVisible()
    const addBtn = page.getByRole('button', { name: 'إضافة سيارة' })
    if (await addBtn.isDisabled()) {
      // A rerun at the free plan's limit: pause the oldest active car first.
      await page.getByRole('button', { name: 'إيقاف' }).last().click()
      await expect(addBtn).toBeEnabled()
    }
    await addBtn.click()
    const form = page.getByRole('form', { name: 'إضافة سيارة' })
    await form.getByLabel(/الشركة/).fill('كيا')
    await form.getByLabel(/الموديل/).fill(`ريو ${stamp}`)
    await form.getByLabel(/سنة الصنع/).fill('2019')
    await form.getByLabel(/الهيكل/).selectOption('sedan')
    await form.getByLabel(/المقاعد/).fill('5')
    await form.getByLabel('يومي *', { exact: true }).fill('250000')
    await form.getByLabel(/أسبوعي/).fill('1500000')
    await form.getByLabel(/مبلغ الضمان المسترد/).fill('1000000')
    await form.getByLabel('رخصة قيادة سارية').check()
    await form.locator('input[type="file"]').setInputFiles({ name: 'car.png', mimeType: 'image/png', buffer: PNG })
    await page.getByRole('button', { name: 'حفظ السيارة' }).click()
    await expect(page.getByText(`كيا ريو ${stamp}`)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(page, 'dashboard')

    const { data: car } = await seller.client.from('rental_cars').select('id, images:rental_car_images(url, order)').eq('model', `ريو ${stamp}`).single()
    carId = car!.id
    expect(car!.images).toHaveLength(1)

    // 4. A visitor finds it.
    await visitor.goto('/rent?gov=')
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('استأجر سيارتك')
    const card = visitor.getByRole('link').filter({ hasText: `ريو ${stamp}` })
    await expect(card).toBeVisible()
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(visitor, 'search')
    await card.click()
    await expect(visitor).toHaveURL(new RegExp(`/rent/car/${carId}`))
    await expect(visitor.getByText('مبلغ الضمان المسترد')).toBeVisible()
    await expect(visitor.getByText('شروط الإيجار')).toBeVisible()
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(visitor, 'car')
    await visitor.goto(`/rent/office/${office!.slug}`)
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('مكتب اختبار كارنا')
    await expect(visitor.getByText(`ريو ${stamp}`)).toBeVisible()
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot(visitor, 'office')
    await visitor.goto('/rent/expats')
    await expect(visitor.getByRole('heading', { level: 1 })).toContainText('زيارتك لسوريا')
    await shot(visitor, 'expats')

    // 5. Paused, it leaves the public list.
    await page.getByRole('listitem').filter({ hasText: `ريو ${stamp}` }).getByRole('button', { name: 'إيقاف' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: `ريو ${stamp}` })).toContainText('متوقفة')
    carId = null
    const { data: pub } = await anonClient().from('rental_cars').select('id').eq('model', `ريو ${stamp}`)
    expect(pub ?? []).toHaveLength(0)
  } finally {
    if (carId) await seller.client.from('rental_cars').update({ is_active: false }).eq('id', carId)
    await seller.context.close()
    await admin.context.close()
    await visitorCtx.close()
  }
})
