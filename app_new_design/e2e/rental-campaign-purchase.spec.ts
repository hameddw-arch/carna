import { test, expect, contextFor, anonClient } from './fixtures'

/**
 * Rental campaign purchase from /rent/dashboard «الإعلانات» (migration 43) at 375px.
 * 1. With the rental prices unset the tab says «غير متاح الآن» and nothing can be bought.
 * 2. The admin sets test prices; the office owner buys «مكتب مميز» and a sponsored car
 *    from the wallet; both show as running here and in /dashboard/ads.
 * The prices are put back to «unset» (0, 30 days, off, as on production until the admin
 * decides) even after a timed-out run, and the test car is paused again. Nothing is
 * deleted; afterwards the two test campaigns are set to «ended» with SQL.
 */
const CAR_ID = 'da9deab7-ef84-4f62-8de9-0f4e5da2d9cc'
const TYPES = ['seasonal_featured', 'native'] as const

test('rentals: buy a featured office and a sponsored car from the wallet', async ({ browser }) => {
  test.setTimeout(120_000)
  const theme = process.env.THEME ?? 'light'
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  await seller.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  const page = seller.page
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/rcp-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  const balance = async () => {
    const { data } = await seller.client.from('users').select('wallet_balance').eq('id', seller.user.id).single()
    return Number(data!.wallet_balance)
  }
  const setPrice = async (type: string, price: number, days: number, active: boolean) => {
    const { error } = await admin.client.rpc('admin_update_promotion_price', { p_type: type, p_price_syp: price, p_duration_days: days, p_is_active: active })
    expect(error).toBeNull()
  }

  const { data: rows } = await anonClient().from('promotion_prices').select('type').in('type', [...TYPES])
  expect(rows).toHaveLength(2)
  const { error: actErr } = await seller.client.from('rental_cars').update({ is_active: true }).eq('id', CAR_ID)
  expect(actErr).toBeNull()
  try {
    // 1. Prices unset: both cards say so and their buttons are disabled.
    for (const t of TYPES) await setPrice(t, 0, 30, false)
    await page.goto('/rent/dashboard?tab=ads')
    const office = page.getByTestId('rental-ad-office')
    const car = page.getByTestId('rental-ad-car')
    await expect(office.getByText('غير متاح الآن', { exact: false })).toBeVisible()
    await expect(car.getByText('غير متاح الآن', { exact: false })).toBeVisible()
    await expect(office.getByRole('button')).toBeDisabled()
    await expect(car.getByRole('button')).toBeDisabled()
    await fits()
    await shot('unset')

    // 2. Test prices set by the admin; buy both.
    await setPrice('seasonal_featured', 700, 30, true)
    await setPrice('native', 500, 30, true)
    await page.reload()
    const start = await balance()
    await office.getByRole('button', { name: /ادفع 700/ }).click()
    await expect(page.getByText('تم التفعيل حتى', { exact: false })).toBeVisible()
    await expect(office.getByText('مفعّل حتى', { exact: false })).toBeVisible()
    await expect.poll(balance).toBe(start - 700)

    await car.getByRole('combobox', { name: 'السيارة' }).selectOption(CAR_ID)
    await car.getByRole('button', { name: /ادفع 500/ }).click()
    await expect(car.getByText('هذه السيارة ممولة حتى', { exact: false })).toBeVisible()
    await expect.poll(balance).toBe(start - 1200)
    const running = page.getByRole('region', { name: 'حملاتك الجارية' })
    await expect(running.getByRole('listitem')).toHaveCount(2)
    await fits()
    await shot('bought')

    // 3. Both appear in «حملاتي الإعلانية» with links to the office and the car.
    await page.goto('/dashboard/ads')
    await expect(page.getByText('مكتب مميز في التأجير').first()).toBeVisible()
    await expect(page.getByText('سيارة ممولة في التأجير').first()).toBeVisible()
    await expect(page.locator(`a[href="/rent/car/${CAR_ID}"]`).first()).toBeVisible()
    await fits()
    await shot('ads-dashboard')
  } finally {
    for (const t of TYPES) await setPrice(t, 0, 30, false)
    await seller.client.from('rental_cars').update({ is_active: false }).eq('id', CAR_ID)
    await admin.context.close()
    await seller.context.close()
  }
})
