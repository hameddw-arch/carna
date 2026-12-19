import { test, expect, contextFor } from './fixtures'

// Path 3 (adapted, see DECISIONS.md): top up the wallet → the admin confirms
// → buy the «مميزة» workshop plan → the workshop shows among the featured
// workshops. There is no per-listing "bump" purchase in the code yet.
test('top up, admin confirms, buy a plan, workshop is featured', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const balanceOf = async () => {
    const { data, error } = await seller.client.from('users').select('wallet_balance').eq('id', seller.user.id).single()
    expect(error).toBeNull()
    return Number(data!.wallet_balance)
  }
  const { data: plan } = await seller.client.from('plans').select('id, price_syp, name_ar').eq('code', 'ws_featured').single()
  const { data: workshop } = await seller.client.from('services').select('id, name, status').eq('user_id', seller.user.id).single()
  expect(workshop?.status).toBe('active')

  // A unique amount, so the admin picks this request and not an older one.
  // All money is in new SYP; the amount covers the plan price.
  const amount = Number(plan!.price_syp) + 1000 + (Date.now() % 4000)
  const before = await balanceOf()

  // 1. The seller asks for a top-up.
  await seller.page.goto('/wallet')
  await seller.page.getByPlaceholder('أدخل المبلغ بالليرة').fill(String(amount))
  await seller.page.getByRole('button', { name: 'إرسال طلب الشحن' }).click()
  await expect(seller.page.getByText('تم إرسال طلب الشحن بنجاح')).toBeVisible()
  expect(await balanceOf()).toBe(before)

  // 2. The admin confirms it.
  const admin = await contextFor(browser, 'admin')
  const adminDialogs: string[] = []
  admin.page.on('dialog', d => adminDialogs.push(d.message()))
  await admin.page.goto('/admin')
  const row = admin.page.locator('tr', { hasText: 'بائع تجريبي' }).filter({ hasText: `${amount.toLocaleString('en-US')} ل.س` }).first()
  await row.getByRole('button', { name: 'تأكيد الشحن' }).click()
  await expect.poll(() => adminDialogs.some(m => m.includes('تم تأكيد الحوالة'))).toBe(true)
  await expect.poll(balanceOf).toBe(before + amount)
  await admin.context.close()

  // 3. The seller buys the plan; the server charges the price stored in `plans`.
  const sellerDialogs: string[] = []
  seller.page.on('dialog', d => sellerDialogs.push(d.message()))
  await seller.page.goto('/plans')
  const card = seller.page.getByRole('heading', { name: plan!.name_ar, exact: true }).locator('xpath=ancestor::div[.//button][1]')
  await card.getByRole('button').click()
  await expect.poll(() => sellerDialogs.some(m => m.includes('تم الاشتراك بالباقة بنجاح'))).toBe(true)
  await expect.poll(balanceOf).toBe(before + amount - Number(plan!.price_syp))
  await expect(card.getByText('باقتك الحالية')).toBeVisible()

  // 4. The workshop is now among the featured workshops.
  await seller.page.goto('/workshops')
  const featured = seller.page.locator('section', { has: seller.page.getByRole('heading', { name: /ورشات مميزة/ }) })
  await expect(featured.getByText(workshop!.name).first()).toBeVisible()

  await seller.context.close()
})
