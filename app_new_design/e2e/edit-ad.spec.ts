import { test, expect, contextFor, PNG } from './fixtures'

// Follow-up 4: edit an ad from the UI, with the market price warning
// (check_listing_price, migration 24). The warning needs five active listings
// of the same model, so the test makes them and approves them as admin; they
// are set expired at the end. Nothing is deleted.
test('owner edits an ad; far price warns; others cannot edit', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const buyer = await contextFor(browser, 'buyer')
  const model = `E2E-EDIT-${Date.now()}`
  const base = {
    make: 'E2E', model, year: 2020, km: 50000, fuel: 'بنزين', transmission: 'أوتوماتيك',
    color: 'أبيض', city: 'اللاذقية', title: `E2E ${model} 2020`, price_currency: 'SYP', description: 'اختبار آلي على staging',
  }
  const made: string[] = []
  try {
    // Five market listings around 1,000,000, approved by the admin.
    const { data: market, error: mErr } = await seller.client.from('listings')
      .insert([900000, 950000, 1000000, 1050000, 1100000].map(price => ({ ...base, user_id: seller.user.id, price })))
      .select('id')
    expect(mErr).toBeNull()
    made.push(...market!.map(r => r.id))
    const { error: aErr } = await admin.client.from('listings').update({ status: 'active' }).in('id', made)
    expect(aErr).toBeNull()

    // The listing to edit, pending, with three photos.
    const { data: ad, error: adErr } = await seller.client.from('listings')
      .insert({ ...base, user_id: seller.user.id, price: 1000000 }).select('id').single()
    expect(adErr).toBeNull()
    made.push(ad!.id)
    const { error: iErr } = await seller.client.from('listing_images')
      .insert([0, 1, 2].map(order => ({ listing_id: ad!.id, url: `https://img.e2e.test/${model}/${order}.png`, order })))
    expect(iErr).toBeNull()
    await seller.context.route(url => url.hostname === 'img.e2e.test', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))

    // Another user can neither open the edit page nor update the row.
    await buyer.page.goto(`/edit-ad/${ad!.id}`)
    // A pending listing is not even readable by others, so the page says it
    // could not load it; an active one would say "no permission".
    await expect(buyer.page.getByRole('alert')).toHaveText(/ليس لديك صلاحية|تعذر تحميل بيانات الإعلان/)
    await expect(buyer.page.locator('#listing-price')).toHaveCount(0)
    await buyer.page.goto(`/edit-ad/${made[0]}`)
    await expect(buyer.page.getByRole('alert')).toContainText('ليس لديك صلاحية')
    await expect(buyer.page.locator('#listing-price')).toHaveCount(0)
    const { data: hijack } = await buyer.client.from('listings').update({ price: 1 }).in('id', [ad!.id, made[0]]).select('id')
    expect(hijack ?? []).toHaveLength(0)

    // The owner opens the edit page; the form is filled from the listing.
    const page = seller.page
    await page.goto(`/edit-ad/${ad!.id}`)
    await expect(page.getByRole('heading', { name: 'تعديل الإعلان' })).toBeVisible()
    await expect(page.locator('#lf-model')).toHaveValue(model)
    const next = page.getByRole('button', { name: 'التالي' })
    await next.click()
    await expect(page.getByRole('group', { name: 'الحالة' })).toBeVisible()
    await next.click()
    await expect(page.getByText('الصور الحالية (3)')).toBeVisible()
    await next.click()
    await expect(page.getByRole('group', { name: 'السعر والتواصل' })).toBeVisible()

    // A price far from the market warns, but does not block.
    const warning = page.getByRole('status').filter({ hasText: 'بعيداً عن أسعار السوق' })
    const price = page.locator('#listing-price')
    await price.fill('100000')
    await expect(warning).toBeVisible()
    await price.fill('1020000')
    await expect(warning).toHaveCount(0)
    await price.fill('5000000')
    await expect(warning).toBeVisible()

    await page.getByRole('button', { name: 'حفظ التعديلات' }).click()
    await expect(page.getByText('تم تعديل إعلانك بنجاح')).toBeVisible()

    // Saved on the server; still pending, photos unchanged.
    const { data: saved } = await seller.client.from('listings')
      .select('price, status, listing_images(url)').eq('id', ad!.id).single()
    expect(saved).toMatchObject({ price: 5000000, status: 'pending' })
    expect(saved!.listing_images).toHaveLength(3)
  } finally {
    // 'expired' takes them off the site; the status check has no 'inactive'.
    if (made.length) {
      const { data: off, error } = await admin.client.from('listings').update({ status: 'expired' }).in('id', made).select('id')
      expect(error).toBeNull()
      expect(off).toHaveLength(made.length)
    }
    await seller.context.close(); await admin.context.close(); await buyer.context.close()
  }
})
