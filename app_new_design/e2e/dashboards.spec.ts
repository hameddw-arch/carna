import type { Page } from '@playwright/test'
import { contextFor, expect, PNG, test } from './fixtures'

// Follow-up 5: the user, workshop and admin dashboards after the switch from
// the Material icon font to lucide. At 375px and 1280px each view must have no
// sideways scroll, no icon-only control left empty (an unknown icon name
// renders nothing), and no console errors. Screenshots go to test-results.
// Read-only: the test only opens pages and switches tabs.

const SIZES = [{ width: 375, height: 812 }, { width: 1280, height: 900 }]

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  // Failed requests are listed below with their URL instead of this bare message.
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()) })
  page.on('pageerror', e => errors.push(e.message))
  // ERR_ABORTED is a request cut short by a page or tab change, not a fault.
  page.on('requestfailed', r => r.failure()?.errorText === 'net::ERR_ABORTED' || errors.push(`request failed: ${r.url().slice(0, 100)} ${r.failure()?.errorText}`))
  return errors
}

// Images of test listings from other specs use fake hosts: answer with a PNG.
async function fakeImages(page: Page) {
  // localhost:8787 is a local Worker that earlier upload tests used.
  await page.context().route(url => url.hostname === 'img.e2e.test' || url.host === 'localhost:8787',
    r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }))
}

async function checkView(page: Page, name: string, errors: string[]) {
  await page.waitForLoadState('networkidle')
  const { width } = page.viewportSize()!
  const result = await page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
    }
    const empty = [...document.querySelectorAll('button, a[href]')]
      .filter(visible)
      .filter(el => !el.textContent?.trim() && !el.querySelector('svg, img')
        && !el.getAttribute('aria-label') && !el.getAttribute('title'))
      .map(el => el.outerHTML.slice(0, 120))
    // Elements wider than the screen, for a readable failure message.
    const wide = [...document.querySelectorAll('body *')]
      // RTL pages overflow to the left, LTR ones to the right.
      .filter(el => visible(el) && getComputedStyle(el).position !== 'fixed'
        && (el.getBoundingClientRect().left < -1 || el.getBoundingClientRect().right > window.innerWidth + 1))
      .slice(0, 8).map(el => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`)
    return { scrollWidth: document.documentElement.scrollWidth, empty, wide }
  })
  await page.screenshot({ path: `test-results/dashboards/${name}-${width}.png`, fullPage: true })
  expect.soft(result.scrollWidth, `${name} @${width}: sideways scroll (${result.wide.join(', ')})`).toBeLessThanOrEqual(width + 1)
  expect.soft(result.empty, `${name} @${width}: controls with no content`).toEqual([])
  expect.soft(errors, `${name} @${width}: console errors`).toEqual([])
  errors.length = 0
}

test('signed-in home, user dashboard, wallet and account settings', async ({ browser }) => {
  // Eight page loads on staging; the default 90s runs out when its network is slow.
  test.setTimeout(180_000)
  const { context, page } = await contextFor(browser, 'seller')
  const errors = watchErrors(page)
  await fakeImages(page)
  try {
    for (const size of SIZES) {
      await page.setViewportSize(size)
      for (const [path, name] of [['/', 'home-signed-in'], ['/dashboard', 'user'], ['/wallet', 'wallet'], ['/account-settings', 'account']]) {
        await page.goto(path)
        await expect(page.getByRole('heading').first()).toBeVisible()
        await checkView(page, name, errors)
      }
    }
  } finally { await context.close() }
})

test('workshop dashboard', async ({ browser }) => {
  const { context, page } = await contextFor(browser, 'seller')
  const errors = watchErrors(page)
  await fakeImages(page)
  try {
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.goto('/workshop-admin')
      await expect(page.getByRole('heading').first()).toBeVisible()
      await checkView(page, 'workshop', errors)
    }
  } finally { await context.close() }
})

test('admin dashboard, every tab', async ({ browser }) => {
  const { context, page } = await contextFor(browser, 'admin')
  const errors = watchErrors(page)
  await fakeImages(page)
  try {
    // Desktop: every tab in the side menu.
    await page.setViewportSize(SIZES[1])
    await page.goto('/admin')
    const side = page.locator('aside').first()
    await expect(side).toBeVisible()
    // Skip the logout button: it would end the session for the rest of the test.
    const sideTabs = side.getByRole('button').filter({ hasNotText: 'خروج' })
    const tabs = await sideTabs.count()
    expect(tabs).toBeGreaterThan(5)
    for (let i = 0; i < tabs; i++) {
      await sideTabs.nth(i).click()
      await checkView(page, `admin-tab${i}`, errors)
    }
    // Mobile: every tab in the scrolling section strip.
    await page.setViewportSize(SIZES[0])
    await page.goto('/admin')
    const bar = page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' })
    await expect(bar).toBeVisible()
    const items = await bar.getByRole('button').count()
    for (let i = 0; i < items; i++) {
      await bar.getByRole('button').nth(i).click()
      await checkView(page, `admin-bar${i}`, errors)
    }
  } finally { await context.close() }
})
