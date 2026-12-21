import { test, expect, contextFor } from './fixtures'

/**
 * Sign-up records the terms consent in legal_agreements (insert-own policy, migration 14).
 * The buyer test account already has a phone, so the page is shown the profile step by
 * blanking the phone in its profile read and in the stored session, and set_my_phone is
 * answered in the browser: the account's phone never changes. The legal_agreements insert is real.
 * Nothing is deleted: the consent row stays as test data.
 */
test('sign-up profile step records the terms consent', async ({ browser }) => {
  test.setTimeout(60_000)
  const theme = process.env.THEME ?? 'light'
  const buyer = await contextFor(browser, 'buyer')
  const { context, page, client, user } = buyer
  await context.addInitScript(t => localStorage.setItem('theme', t), theme)
  await page.setViewportSize({ width: 375, height: 812 })

  await context.addInitScript(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('sb-') && k.endsWith('-auth-token'))
    if (!key) return
    const s = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (s?.user) { s.user.phone = ''; localStorage.setItem(key, JSON.stringify(s)) }
  })
  await context.route(url => url.pathname.endsWith('/rest/v1/users'), async route => {
    if (route.request().method() !== 'GET') return route.continue()
    const res = await route.fetch()
    const body = await res.json()
    const strip = (r: Record<string, unknown>) => (r && r.id === user.id ? { ...r, phone: null } : r)
    await route.fulfill({ response: res, json: Array.isArray(body) ? body.map(strip) : strip(body) })
  })
  let phoneCalls = 0
  await context.route(url => url.pathname.endsWith('/rpc/set_my_phone'), route => {
    phoneCalls++
    return route.fulfill({ status: 200, contentType: 'application/json', body: '"963900000001"' })
  })

  const before = await client.from('legal_agreements').select('id', { count: 'exact', head: true }).eq('user_id', user.id)

  await page.goto('/complete-profile')
  await expect(page.getByRole('button', { name: 'إنشاء الحساب' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.getByLabel('الاسم').fill('مشتري تجريبي')
  await page.getByLabel('رقم الموبايل').fill('900000001')

  // Without the box ticked nothing is saved.
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
  await expect(page.getByRole('alert')).toContainText('يجب الموافقة')
  expect(phoneCalls).toBe(0)

  await page.getByRole('checkbox').check()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/consent-375-${theme}.png`, fullPage: true })
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
  await expect(page).not.toHaveURL(/complete-profile/)
  expect(phoneCalls).toBe(1)

  const { data, count } = await client.from('legal_agreements')
    .select('version, agreed_at', { count: 'exact' }).eq('user_id', user.id).order('agreed_at', { ascending: false })
  expect(count).toBe((before.count ?? 0) + 1)
  expect(data?.[0]?.version).toMatch(/^terms:[^;]+;privacy:.+$/)
})
