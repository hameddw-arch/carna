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

test('the floating sell button covers nothing on the first screen of the home page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE })
  await guardContext(context)
  const page = await context.newPage()
  const float = page.locator('.sell-fab')
  const inPage = page.locator('main').getByRole('link', { name: 'بيع سيارتك' }).first()
  for (const size of [{ width: 360, height: 640 }, { width: 375, height: 667 }, PHONE, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    await page.goto('/')
    await expect(inPage).toBeInViewport({ ratio: 1 })
    await expect(float).toBeHidden()
    await page.screenshot({ path: test.info().outputPath(`home-${size.height}.png`) })
  }
  // It comes back further down, once the visitor scrolls up again, and leaves at the top.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(2400)
  // Resolves after the page has handled the scroll event, so two jumps are never seen as one.
  const scrollTo = (y: number) => page.evaluate(top => new Promise<number>(done => {
    window.scrollTo({ top, behavior: 'instant' })
    requestAnimationFrame(() => requestAnimationFrame(() => done(window.scrollY)))
  }), y)
  expect(await scrollTo(1400)).toBe(1400)
  await expect(float).toBeHidden()
  await scrollTo(1200)
  await expect(float).toBeVisible()
  await scrollTo(0)
  await expect(float).toBeHidden()
  await inPage.click()
  await expect(page).toHaveURL(/\/login/)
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
  const { context, client, user } = await contextFor(browser, 'seller')
  await client.from('favorites').delete().eq('user_id', user.id)
  const { error } = await client.from('favorites').insert(data!.map(l => ({ user_id: user.id, listing_id: l.id })))
  expect(error).toBeNull()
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
  for (const l of data!) await expect(page.locator(`a[href="/car/${l.id}"]`).first()).toBeVisible()
  await client.from('favorites').delete().eq('user_id', user.id)
  await context.close()
})

test('two compared cars are both on screen on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } })
  const page = await context.newPage()
  await page.goto('/browse')
  const pick = page.getByRole('button', { name: /^مقارنة / })
  await pick.nth(0).click()
  await pick.nth(1).click()
  await page.getByText('قارن الآن').first().click()
  const heads = page.getByRole('table').getByRole('columnheader')
  await expect(heads).toHaveCount(2)
  for (const i of [0, 1]) {
    const box = (await heads.nth(i).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
  }
  await context.close()
})
