import { expect } from '@playwright/test'
import { test, guardContext, signIn } from './fixtures'

// iPhone Safari never offers to install a site and sends web notifications only to one
// added to the Home Screen, so the site says how, in the install banner and in the bell.
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

test('iPhone: install banner and bell explain Add to Home Screen', async ({ browser }) => {
  const theme = process.env.THEME ?? 'light'
  const context = await browser.newContext({ userAgent: IPHONE_UA, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  await guardContext(context)
  await signIn(context, 'seller')
  await context.addInitScript(t => {
    localStorage.setItem('theme', t)
    // First load only: counts as the second visit, when the banner may show (P1-13).
    if (!sessionStorage.getItem('pwa-visits')) {
      localStorage.removeItem('pwa-dismissed-at')
      localStorage.setItem('pwa-visits', '1')
    }
  }, theme)
  const page = await context.newPage()
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/ios-${name}-375-${theme}.png` }) : Promise.resolve()

  await page.goto('/')
  const banner = page.getByTestId('install-prompt')
  await expect(banner).toBeVisible({ timeout: 10_000 })
  await expect(banner).toContainText('إضافة إلى الشاشة الرئيسية')
  await expect(banner.getByRole('button', { name: /تثبيت/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await shot('banner')

  await banner.getByRole('button', { name: 'إغلاق' }).click()
  await expect(banner).toHaveCount(0)

  // The bell must actually be drawn: it once used undefined CSS colours and was invisible.
  const bellIcon = page.getByTestId('notif-bell').locator('svg')
  await expect(bellIcon).toBeVisible()
  const stroke = await bellIcon.evaluate(el => getComputedStyle(el).stroke)
  expect(stroke).toMatch(/^rgb/)
  expect(stroke).not.toBe('rgba(0, 0, 0, 0)')
  const bellBox = await page.getByTestId('notif-bell').boundingBox()
  expect(bellBox && bellBox.x >= 0 && bellBox.x + bellBox.width <= 375).toBeTruthy()
  await page.getByRole('button', { name: 'الإشعارات' }).first().click()
  const hint = page.getByTestId('push-hint')
  await expect(hint).toBeVisible()
  await expect(hint).toContainText('على iPhone')
  // The menu stays on screen at 375px.
  const box = await page.getByTestId('notif-menu').boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
  await expect(page.getByTestId('notif-menu').getByText('الإشعارات', { exact: true })).toBeVisible()
  await page.waitForTimeout(1500)
  await shot('bell')

  // Closed banner stays closed on the next load.
  await page.reload()
  await page.waitForTimeout(4000)
  await expect(page.getByTestId('install-prompt')).toHaveCount(0)
  await context.close()
})

test('desktop: no iPhone hint in the bell', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await guardContext(context)
  await signIn(context, 'seller')
  await context.grantPermissions(['notifications'])
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: 'الإشعارات' }).first().click()
  await expect(page.getByText('الإشعارات', { exact: true }).last()).toBeVisible()
  await expect(page.getByTestId('push-hint')).toHaveCount(0)
  await context.close()
})
