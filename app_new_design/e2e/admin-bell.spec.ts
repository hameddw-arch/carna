import { contextFor, expect, test } from './fixtures'

// The admin bar once had a drawn-on red dot and a bell and search box that did nothing.
// It now uses the site's own bell. Notifications are answered here, so the badge is
// known and nothing on staging is marked as read.

const THEME = process.env.THEME === 'dark' ? 'dark' : 'light'

for (const unread of [0, 2]) {
  test(`admin bell with ${unread} unread`, async ({ browser }) => {
    const { context, page } = await contextFor(browser, 'admin')
    await page.addInitScript(t => localStorage.setItem('theme', t), THEME)
    let markedRead = 0
    await context.route(/\/rest\/v1\/notifications/, async route => {
      const method = route.request().method()
      const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }
      if (method === 'HEAD') return route.fulfill({ status: 200, headers: { ...cors, 'content-range': `*/${unread}` } })
      if (method === 'PATCH') { markedRead++; return route.fulfill({ status: 204, headers: cors }) }
      if (method !== 'GET') return route.fallback()
      return route.fulfill({ status: 200, headers: cors, json: Array.from({ length: unread }, (_, i) => ({
        id: `n${i}`, type: 'message', payload: { text: `رسالة تجربة ${i + 1}` }, read_at: null, created_at: '2026-12-22T09:00:00Z',
      })) })
    })

    for (const size of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
      markedRead = 0
      await page.setViewportSize(size)
      await page.goto('/admin')
      const bell = page.getByTestId('notif-bell')
      // The page shows only a loading line until all its data is in, which is slow on staging.
      await expect(bell).toHaveCount(1, { timeout: 40_000 })
      await expect(bell).toBeVisible()
      await expect(bell).toHaveText(unread ? String(unread) : '')
      await expect(page.getByPlaceholder('البحث...', { exact: true })).toHaveCount(0)

      await bell.click()
      const menu = page.getByTestId('notif-menu')
      await expect(menu).toContainText(unread ? 'رسالة تجربة 1' : 'لا يوجد إشعارات')
      const box = (await menu.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(size.width)
      await page.screenshot({ path: `test-results/admin-bell/${unread}-${size.width}-${THEME}.png` })
      await expect(bell).toHaveText('')
      expect(markedRead).toBe(unread ? 1 : 0)
    }
    await context.close()
  })
}
