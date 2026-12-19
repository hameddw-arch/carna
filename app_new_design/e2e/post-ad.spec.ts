import { test, expect, contextFor, PNG } from './fixtures'

// Path 2: post an ad in four steps with three photos. The image Worker is
// mocked: uploads never reach R2. The listing is written to staging as
// "pending", as the server requires for non-admins.
test('post an ad in four steps with three photos', async ({ browser }) => {
  const { context, page, client, user } = await contextFor(browser, 'seller')
  const model = `E2E-${Date.now()}`

  // No saved draft from an earlier run.
  await context.addInitScript(uid => localStorage.removeItem(`carna:post-ad-draft:${uid}`), user.id)

  const uploads: { auth: string | null }[] = []
  await page.route(/\/upload(\?|$)/, async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    uploads.push({ auth: route.request().headers()['authorization'] ?? null })
    const n = uploads.length
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, url: `https://img.e2e.test/${model}/${n}.png`, key: `listings/${user.id}/e2e/${n}.png` }),
    })
  })
  await context.route(url => url.hostname === 'img.e2e.test', route => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }))

  await page.goto('/post-ad')
  const next = page.getByRole('button', { name: 'التالي' })

  // Step 1: the car.
  await page.locator('#lf-make').fill('E2E')
  await page.locator('#lf-model').fill(model)
  await page.locator('#lf-year').selectOption({ index: 1 })
  await page.locator('#lf-km').fill('50000')
  await page.locator('input[name="fuel"]').first().check({ force: true })
  await page.locator('input[name="transmission"]').first().check({ force: true })
  await page.locator('#lf-color').selectOption('أبيض')
  await next.click()

  // Step 2: condition (all optional).
  await expect(page.getByRole('group', { name: 'الحالة' })).toBeVisible()
  await next.click()

  // Step 3: photos. Fewer than three is refused.
  const photos = page.getByRole('group', { name: 'الصور' })
  await expect(photos).toBeVisible()
  await next.click()
  await expect(page.getByRole('alert')).toContainText('3 صور على الأقل')
  const files = [1, 2, 3].map(i => ({ name: `car-${i}.png`, mimeType: 'image/png', buffer: PNG }))
  await photos.locator('input[type="file"]').setInputFiles(files)
  await expect(photos.getByText('3 من 3 صور على الأقل')).toBeVisible()
  await next.click()

  // Step 4: price and place.
  await expect(page.getByRole('group', { name: 'السعر والتواصل' })).toBeVisible()
  await page.locator('#listing-price').fill('950000')
  await page.locator('#lf-city').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'أرسل الإعلان للمراجعة' }).click()

  await expect(page.getByText('تم إرسال إعلانك للمراجعة')).toBeVisible()

  // Every upload carried the session token, as the Worker requires.
  expect(uploads).toHaveLength(3)
  for (const u of uploads) expect(u.auth).toMatch(/^Bearer \S+$/)

  // The listing exists on staging, pending, with its three photos in order.
  const { data: listing, error } = await client
    .from('listings')
    .select('id, status, make, model, price, price_currency, user_id, listing_images(url, order)')
    .eq('model', model)
    .single()
  expect(error).toBeNull()
  expect(listing).toMatchObject({ status: 'pending', make: 'E2E', price: 950000, price_currency: 'SYP', user_id: user.id })
  const images = [...(listing!.listing_images as { url: string; order: number }[])].sort((a, b) => a.order - b.order)
  expect(images.map(i => i.url)).toEqual([1, 2, 3].map(n => `https://img.e2e.test/${model}/${n}.png`))

  await context.close()
})
