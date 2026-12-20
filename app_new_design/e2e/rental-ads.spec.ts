import { test, expect, contextFor, anonClient } from './fixtures'

/**
 * P3-04: rental ad placements at 375px. Campaigns cannot be created from a client (RLS:
 * promotions are read-only, the team creates them), so this spec expects three live test
 * campaigns seeded on staging with SQL (ids e2e00000-…-0401/0402/0403):
 *   native            rental_car_id = CAR_IDS[0]                     -> rent_results_native
 *   home_banner       headline «بانر تأجير للاختبار e2e», pages ['rent_home_banner']
 *   seasonal_featured rental_office_id = the e2e office              -> rent_featured / expats_featured
 * The office's three test cars are activated for the run and paused again at the end.
 * Nothing is deleted; afterwards the campaigns are set to «ended» with SQL.
 */
const CAR_IDS = [
  'da9deab7-ef84-4f62-8de9-0f4e5da2d9cc',
  '5a4de1b0-64aa-4f41-bcf0-ea99ba0a028f',
  'f380cc01-1c4b-4a86-b82d-d3b179986ad9',
]
const BANNER = 'بانر تأجير للاختبار e2e'

test('rentals: sponsored car, featured office and rent banner', async ({ browser }) => {
  test.setTimeout(120_000)
  const theme = process.env.THEME ?? 'light'
  const seller = await contextFor(browser, 'seller')
  const visitorCtx = await browser.newContext()
  await visitorCtx.addInitScript(t => localStorage.setItem('theme', t), theme)
  const page = await visitorCtx.newPage()
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/p304-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

  const office = (await anonClient().from('rental_offices').select('name').eq('slug', 'e2e-carna-rent').single()).data!
  const { error: actErr } = await seller.client.from('rental_cars').update({ is_active: true }).in('id', CAR_IDS)
  expect(actErr).toBeNull()
  try {
    // 1. /rent: featured office strip, a sponsored card before result #3, the opt-in rent banner.
    await page.goto('/rent')
    const featured = page.getByRole('region', { name: 'مكاتب مميزة' })
    await expect(featured.getByText(office.name)).toBeVisible()
    await expect(featured.getByText('ممول')).toBeVisible()
    const grid = page.locator('section[aria-live="polite"]')
    await expect(grid.getByText('ممول')).toHaveCount(1)
    await expect(grid.locator('a[href^="/rent/car/"]')).toHaveCount(4)
    await expect(page.getByText(BANNER)).toBeVisible()
    await fits()
    await shot('rent')

    // Impression once half the card is on screen; a click is logged and opens the car page.
    const adLog = (event: string) => page.waitForResponse(r =>
      r.url().includes('/rpc/log_ad_event') && (r.request().postData() ?? '').includes(`"${event}"`) && r.ok())
    const sponsored = grid.locator('a', { has: page.getByText('ممول') })
    const impression = adLog('impression')
    await sponsored.scrollIntoViewIfNeeded()
    await impression
    const click = adLog('click')
    await sponsored.click()
    await click
    await expect(page).toHaveURL(new RegExp(`/rent/car/${CAR_IDS[0]}`))

    // 2. /rent/expats: the same office in the featured strip.
    await page.goto('/rent/expats')
    await expect(page.getByRole('region', { name: 'مكاتب مميزة' }).getByText(office.name)).toBeVisible()
    await fits()
    await shot('expats')

    // 3. The rent banner (pages = rent_home_banner) never shows on the home page.
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText(BANNER)).toHaveCount(0)
  } finally {
    await seller.client.from('rental_cars').update({ is_active: false }).in('id', CAR_IDS)
    await visitorCtx.close()
    await seller.context.close()
  }

  // 4. A paused sponsored car is not picked any more (server rule in pick_promotion).
  const { data: picks } = await anonClient().rpc('pick_promotion', { p_placement: 'rent_results_native', p_limit: 4 })
  expect((picks ?? []).length).toBe(0)
})
