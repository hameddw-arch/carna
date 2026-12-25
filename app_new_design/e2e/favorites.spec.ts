import { test, expect, contextFor } from './fixtures'

/** Favorites follow the account: saved in one browser, shown and removable in another. */
test('a car saved on one device shows on the other, with one request per page', async ({ browser }) => {
  const phone = await contextFor(browser, 'buyer')
  const laptop = await contextFor(browser, 'buyer')
  await phone.client.from('favorites').delete().eq('user_id', phone.user.id)
  const inDb = async () => (await phone.client.from('favorites').select('listing_id').eq('user_id', phone.user.id)).data!.map(f => f.listing_id)

  // The laptop is open on an empty list before the car is saved.
  await laptop.page.goto('/favorites')
  await expect(laptop.page.getByRole('heading', { name: 'لا توجد سيارات محفوظة' })).toBeVisible()

  let reads = 0
  phone.page.on('request', r => { if (r.method() === 'GET' && r.url().includes('/rest/v1/favorites')) reads++ })
  await phone.page.goto('/browse')
  const card = phone.page.locator('main article').first()
  await expect(card).toBeVisible()
  expect(await phone.page.locator('main article').count()).toBeGreaterThan(3)
  const id = (await card.locator('a[href^="/car/"]').first().getAttribute('href'))!.split('/').pop()!
  await phone.page.waitForLoadState('networkidle')
  expect(reads).toBe(1)

  const heart = card.getByRole('button', { name: /المفضلة/ })
  await heart.click()
  await expect.poll(inDb).toEqual([id])

  await laptop.page.reload()
  const saved = laptop.page.locator('main article').filter({ has: laptop.page.locator(`a[href="/car/${id}"]`) })
  await expect(saved).toBeVisible()
  for (const width of [360, 1280]) {
    await laptop.page.setViewportSize({ width, height: 800 })
    await laptop.page.screenshot({ path: test.info().outputPath(`favorites-${width}.png`) })
  }

  await saved.getByRole('button', { name: /^إزالة/ }).click()
  await expect(saved).toHaveCount(0)
  await expect.poll(inDb).toEqual([])

  await phone.page.goto('/favorites')
  await expect(phone.page.getByRole('heading', { name: 'لا توجد سيارات محفوظة' })).toBeVisible()
  await phone.context.close()
  await laptop.context.close()
})

test('the favorites page says so when the list cannot be loaded', async ({ browser }) => {
  const { context, page } = await contextFor(browser, 'buyer')
  await page.route('**/rest/v1/favorites*', r => r.abort())
  await page.goto('/favorites')
  await expect(page.getByText('تعذّر تحميل المفضلة')).toBeVisible()
  await page.unroute('**/rest/v1/favorites*')
  await page.getByRole('button', { name: 'إعادة المحاولة' }).click()
  await expect(page.getByRole('heading', { name: 'لا توجد سيارات محفوظة' })).toBeVisible()
  await context.close()
})
