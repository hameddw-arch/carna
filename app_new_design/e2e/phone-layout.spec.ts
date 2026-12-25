import { anonClient, contextFor, expect, guardContext, test } from './fixtures'

// Redesign phase 5 on a 360px phone. Read-only: the comparison test puts two saved
// cars in this browser's storage only.

const PHONE = { width: 360, height: 740 }

test('the sell button floats on the home and browse pages only', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE })
  await guardContext(context)
  const page = await context.newPage()
  const sell = page.locator('.sell-fab')
  for (const [path, shown] of [['/', true], ['/browse', true], ['/workshops', false], ['/plans', false], ['/contact', false]] as const) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(sell).toHaveCount(shown ? 1 : 0)
  }
  await context.close()
})

test('account pages fit the phone and show the open section in the bar', async ({ browser }) => {
  const { context } = await contextFor(browser, 'seller')
  const page = await context.newPage()
  await page.setViewportSize(PHONE)
  for (const path of ['/dashboard', '/dashboard/ads', '/wallet', '/messages', '/favorites', '/account-settings']) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(over, `${path} scrolls sideways`).toBeLessThanOrEqual(0)
    await expect(page.getByRole('navigation', { name: 'أقسام الحساب' }).locator('[aria-current="page"]')).toBeInViewport({ ratio: 0.9 })
  }
  await context.close()
})

test('cars picked in favourites reach the comparison page', async ({ browser }) => {
  const { data } = await anonClient().from('listings').select('id, title').eq('status', 'active').limit(2)
  expect(data).toHaveLength(2)
  const { context, user } = await contextFor(browser, 'seller')
  const saved = data!.map(l => ({ id: l.id, title: l.title, year: 2020, location: '', price: 1, currency: 'SYP', image: '/car-placeholder.svg' }))
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [`favorites_${user.id}`, JSON.stringify(saved)])
  const page = await context.newPage()
  await page.setViewportSize(PHONE)
  await page.goto('/favorites')
  const boxes = page.locator('main article input[type="checkbox"]')
  await expect(boxes).toHaveCount(2)
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  await page.screenshot({ path: test.info().outputPath('favorites-360.png') })
  await page.getByRole('link', { name: 'قارن الآن' }).click()
  await expect(page).toHaveURL(/\/compare\?ids=[^,]+,.+/)
  for (const l of saved) await expect(page.locator(`a[href="/car/${l.id}"]`).first()).toBeVisible()
  await context.close()
})
