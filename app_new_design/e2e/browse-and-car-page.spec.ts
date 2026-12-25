import { anonClient, expect, guardContext, test } from './fixtures'
import type { BrowserContext } from '@playwright/test'

/** Redesign phase 2: filters on /browse, and the photos and status note on the car page. Read-only. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function activeCars() {
  const { data } = await anonClient().from('listings').select('id,title,make,city').eq('status', 'active')
  return data ?? []
}

/** Changes the one listing the car page asks for, in the browser only. */
async function patchListing(context: BrowserContext, id: string, patch: Record<string, unknown>) {
  await context.route(url => url.pathname.endsWith('/rest/v1/listings') && url.searchParams.get('id') === `eq.${id}`, async route => {
    if (route.request().method() !== 'GET') return route.fallback()
    const res = await route.fetch()
    const body = await res.json()
    await route.fulfill({ response: res, json: Array.isArray(body) ? body.map(r => ({ ...r, ...patch })) : { ...body, ...patch } })
  })
}

test('filters: removable chips, extra section and a widening suggestion', async ({ browser }) => {
  const cars = await activeCars()
  // A make and a governorate that both have cars, but none together.
  const makes = [...new Set(cars.map(c => c.make))]
  const cities = [...new Set(cars.map(c => c.city))]
  const pair = makes.flatMap(make => cities.map(city => ({ make, city })))
    .find(p => p.make && p.city && !cars.some(c => c.make === p.make && c.city === p.city))
  test.skip(!pair, 'Needs a make and a governorate with no car in common.')
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await guardContext(context)
  const page = await context.newPage()

  await page.goto(`/browse?${new URLSearchParams({ city: pair!.city, make: pair!.make })}`)
  await expect(page.getByRole('heading', { name: 'لا توجد سيارات مطابقة' })).toBeVisible()
  const extra = page.getByRole('button', { name: /^فلاتر إضافية/ })
  await expect(extra).toHaveAttribute('aria-expanded', 'false')
  await extra.click()
  await expect(page.getByLabel('نوع الوقود')).toBeVisible()

  await page.getByRole('button', { name: /^ابحث بدون/ }).click()
  await expect(page.getByRole('heading', { name: 'قائمة السيارات' })).toBeAttached()
  const chips = page.getByRole('list', { name: 'الفلاتر المطبقة' })
  await expect(chips.getByRole('button', { name: /^إزالة الفلتر/ })).toHaveCount(1)
  await chips.getByRole('button', { name: /^إزالة الفلتر/ }).click()
  await expect(chips).toHaveCount(0)
  await expect(page).toHaveURL(/\/browse$/)
  await context.close()
})

test('car page: gallery moves through every photo and survives a broken one', async ({ browser }) => {
  const [car] = await activeCars()
  const context = await browser.newContext({ viewport: { width: 375, height: 800 } })
  await guardContext(context)
  await context.route(url => url.hostname === 'img.e2e.test', r =>
    r.request().url().includes('broken') ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
  // Out of order on purpose: the page sorts by `order`.
  await patchListing(context, car.id, { listing_images: [
    { url: 'https://img.e2e.test/broken.png', order: 2 },
    { url: 'https://img.e2e.test/a.png', order: 0 },
    { url: 'https://img.e2e.test/b.png', order: 1 },
  ] })
  const page = await context.newPage()
  await page.goto(`/car/${car.id}`)
  const gallery = page.getByRole('region', { name: 'صور السيارة' })
  const main = gallery.getByRole('img', { name: /صورة \d من 3/ })
  await expect(main).toHaveAttribute('src', /a\.png/)
  await gallery.getByRole('button', { name: 'الصورة التالية' }).click()
  await expect(main).toHaveAttribute('src', /b\.png/)
  await gallery.getByRole('button', { name: 'الصورة السابقة' }).click()
  await expect(main).toHaveAttribute('src', /a\.png/)
  await gallery.getByRole('button', { name: 'عرض الصورة 3' }).click()
  await expect(gallery.getByText('تعذّر تحميل هذه الصورة')).toBeVisible()
  await expect(gallery.getByText('3 / 3')).toBeVisible()
  await context.close()
})

test('car page: a sold car shows a note and no contact buttons; a missing one says so', async ({ browser }) => {
  const [car] = await activeCars()
  const context = await browser.newContext({ viewport: { width: 375, height: 800 } })
  await guardContext(context)
  await patchListing(context, car.id, { status: 'sold' })
  const page = await context.newPage()
  await page.goto(`/car/${car.id}`)
  await expect(page.getByRole('status').filter({ hasText: 'بيعت هذه السيارة' })).toBeVisible()
  await expect(page.getByRole('button', { name: /واتساب/ })).toHaveCount(0)

  await page.goto('/car/00000000-0000-0000-0000-000000000000')
  await expect(page.getByRole('heading', { level: 1, name: 'هذا الإعلان لم يعد متاحاً' })).toBeVisible()
  await expect(page.locator('meta[name="robots"][content="noindex"]')).toBeAttached()
  await context.close()
})

test('a sponsored car is the third card, labelled, in the same row layout', async ({ browser }) => {
  const cars = await activeCars()
  test.skip(cars.length < 3, 'Needs three active cars.')
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await guardContext(context)
  // The campaign exists only in this browser; nothing is logged on staging.
  await context.route(/\/rest\/v1\/rpc\/pick_promotion/, r => r.fulfill({
    json: r.request().postDataJSON()?.p_placement === 'results_native'
      ? [{ promotion_id: '00000000-0000-0000-0000-000000000001', type: 'native', listing_id: cars[0].id }] : [],
  }))
  await context.route(/\/rest\/v1\/rpc\/log_ad_event/, r => r.fulfill({ status: 204, body: '' }))
  const page = await context.newPage()
  await page.goto('/browse')
  const cards = page.getByRole('heading', { name: 'قائمة السيارات' }).locator('xpath=following-sibling::div[1]').locator('> *')
  await expect(cards.nth(2).getByText('ممول')).toBeVisible()
  const [plain, paid] = [await cards.nth(1).boundingBox(), await cards.nth(2).boundingBox()]
  expect(paid!.width).toBe(plain!.width)
  expect(Math.abs(paid!.height - plain!.height)).toBeLessThan(40)
  await context.close()
})
