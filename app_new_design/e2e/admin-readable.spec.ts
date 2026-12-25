import { contextFor, expect, test } from './fixtures'

// Every admin tab in light and dark: text is readable, buttons are big enough to tap,
// nothing runs off a 360px screen. Read-only: it only switches tabs.

const TABS = ['الرئيسية', 'الورشات', 'المستخدمون', 'الإعدادات', 'التقييمات', 'التحليلات', 'السجلات']

for (const theme of ['light', 'dark'] as const) {
  test(`admin tabs are readable at 360px (${theme})`, async ({ browser }) => {
    test.setTimeout(90_000)
    const { context, page } = await contextFor(browser, 'admin')
    await context.addInitScript(t => localStorage.setItem('theme', t), theme)
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/admin')
    const strip = page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' })
    for (const tab of TABS) {
      await strip.getByRole('button', { name: tab, exact: true }).click()
      await expect(page.getByText('جاري التحميل')).toHaveCount(0)
      await page.waitForTimeout(400) // colour transitions
      const found = await page.evaluate(() => {
        const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
        const rgba = (css: string) => {
          ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1)
          const d = ctx.getImageData(0, 0, 1, 1).data
          return [d[0], d[1], d[2], d[3] / 255]
        }
        const over = (top: number[], under: number[]) => under.map((v, i) => v * (1 - top[3]) + top[i] * top[3])
        const lum = (c: number[]) => {
          const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const backdrop = (el: Element | null) => {
          const layers: number[][] = []
          for (; el; el = el.parentElement) {
            const c = rgba(getComputedStyle(el).backgroundColor)
            if (c[3] > 0) layers.push(c)
            if (c[3] > 0.99) break
          }
          return layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255])
        }
        const pale: string[] = [], small: string[] = []
        for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
          if (!el.offsetParent) continue
          const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent?.trim()).join('')
          if (text && !el.closest(':disabled')) {
            const bg = backdrop(el), fg = over(rgba(getComputedStyle(el).color), bg)
            const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a)
            const ratio = (hi + 0.05) / (lo + 0.05)
            if (ratio < 4.5) pale.push(`${ratio.toFixed(1)} «${text.slice(0, 30)}»`)
          }
          if (el.tagName === 'BUTTON' && el.closest('table, main') && el.getBoundingClientRect().height < 40) {
            small.push(`${el.title || el.innerText.slice(0, 20)} ${Math.round(el.getBoundingClientRect().height)}px`)
          }
        }
        return { pale: [...new Set(pale)], small: [...new Set(small)], overflow: document.documentElement.scrollWidth - innerWidth }
      })
      await page.screenshot({ path: test.info().outputPath(`${TABS.indexOf(tab)}.png`), fullPage: true })
      expect.soft(found, `${tab} (${theme})`).toEqual({ pale: [], small: [], overflow: 0 })
    }
    await context.close()
  })
}
