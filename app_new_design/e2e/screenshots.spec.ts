import { readFileSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import { anonClient, contextFor, guardContext, test } from './fixtures'

/**
 * Follow-up 16: screenshots of the main pages in docs/screenshots/, at 375
 * and 1280px, light and dark. Read-only, against staging. It is skipped in
 * the normal run; take the pictures with:
 *   SCREENSHOTS=1 npx playwright test screenshots
 */
test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to take the screenshots.')
test.setTimeout(600_000)

const OUT = 'docs/screenshots'
const SIZES = [{ width: 375, height: 812 }, { width: 1280, height: 900 }]
const THEMES = ['light', 'dark'] as const
// Staging test listings point at fake image hosts: show the site's default picture.
const PHOTO = readFileSync('public/og-default.jpg')

async function prepare(context: BrowserContext, theme: string) {
  await context.addInitScript(t => localStorage.setItem('theme', t), theme)
  await context.route(url => url.hostname === 'img.e2e.test' || url.host === 'localhost:8787',
    r => r.fulfill({ status: 200, contentType: 'image/jpeg', body: PHOTO }))
}

async function shoot(page: Page, path: string, name: string, theme: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${OUT}/${name}-${size.width}-${theme}.jpg`, type: 'jpeg', quality: 70 })
  }
}

async function ids() {
  const db = anonClient()
  const { data: car } = await db.from('listings').select('id').eq('status', 'active').limit(1).single()
  const { data: shop } = await db.from('services').select('id').eq('status', 'active').limit(1).single()
  return { car: car?.id as string | undefined, shop: shop?.id as string | undefined }
}

for (const theme of THEMES) {
  test(`public pages, ${theme}`, async ({ browser }) => {
    const { car, shop } = await ids()
    const context = await browser.newContext()
    await guardContext(context)
    await prepare(context, theme)
    const page = await context.newPage()
    const pages: [string, string][] = [
      ['/', 'home'], ['/browse', 'browse'], ['/workshops', 'workshops'], ['/plans', 'plans'],
      ['/about', 'about'], ['/contact', 'contact'], ['/login', 'login'], ['/no-such-page', 'not-found'],
      // Phases 2 and 3
      ['/advertise', 'advertise'], ['/rent', 'rent'], ['/rent/expats', 'rent-expats'],
      ['/rent/office/e2e-carna-rent', 'rent-office'],
    ]
    if (car) pages.splice(2, 0, [`/car/${car}`, 'car'])
    if (shop) pages.push([`/workshop/${shop}`, 'workshop'])
    for (const [path, name] of pages) await shoot(page, path, name, theme)
    await context.close()
  })

  test(`signed-in pages, ${theme}`, async ({ browser }) => {
    for (const [who, pages] of [
      ['seller', [['/dashboard', 'dashboard'], ['/post-ad', 'post-ad'], ['/wallet', 'wallet'],
        ['/messages', 'messages'], ['/favorites', 'favorites'], ['/account-settings', 'account-settings'],
        ['/workshop-admin', 'workshop-admin'], ['/dashboard/ads', 'ads-dashboard'],
        ['/dashboard/rentals', 'my-rentals'], ['/rent/dashboard', 'rent-dashboard']]],
      ['admin', [['/admin', 'admin']]],
    ] as const) {
      const { context, page } = await contextFor(browser, who)
      await prepare(context, theme)
      for (const [path, name] of pages) await shoot(page, path, name, theme)
      await context.close()
    }
  })
}
