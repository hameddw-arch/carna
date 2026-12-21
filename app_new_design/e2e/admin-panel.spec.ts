import { test, expect, contextFor } from './fixtures'

/**
 * P2-06: the admin panel at 375px. /admin is closed to non-admins (AdminRoute and the
 * admin-only RPCs), every tab is reachable from the mobile strip, a banner campaign is
 * rejected with a reason, and a workshop's verification is granted then revoked again.
 * The rejection step needs one campaign in «pending_review» on staging; no client RPC
 * makes one (purchases go live at once), so it is seeded by SQL before the run, and each
 * run uses it up (it ends «rejected»; price 0, so no refund):
 *   insert into public.promotions (user_id, type, headline_ar, link_url, ends_at, price_syp, status)
 *   values ('a0000000-0000-4000-8000-00000000000a', 'home_banner', 'حملة اختبار P2-06',
 *           'https://example.com/p206', now() + interval '7 days', 0, 'pending_review');
 * Without it that step is skipped with a note and the rest still runs.
 */
test('admin panel: campaigns, verification, prices, settings and stats at 375px', async ({ browser }) => {
  test.setTimeout(120_000)
  const seller = await contextFor(browser, 'seller')
  await seller.page.goto('/admin')
  await expect(seller.page).toHaveURL(/\/$/)
  for (const [fn, args] of [
    ['admin_review_promotion', { p_id: '00000000-0000-4000-8000-000000000000', p_approve: true }],
    ['admin_set_service_verified', { p_id: '00000000-0000-4000-8000-000000000000', p_value: true }],
    ['admin_revenue_monthly', {}],
    ['admin_daily_listings', {}],
  ] as const) {
    const { error } = await seller.client.rpc(fn, args)
    expect(error, fn).not.toBeNull()
  }
  await seller.context.close()

  const admin = await contextFor(browser, 'admin')
  const page = admin.page
  const theme = process.env.THEME ?? 'light'
  await admin.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/p206-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const strip = page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' })

  const { data: shop } = await admin.client.from('services').select('id, name, verified').eq('verified', false).limit(1).single()
  try {
    await page.goto('/admin')
    await expect(page.getByTestId('stats-daily-listings')).toBeVisible()
    await expect(page.getByTestId('stats-monthly-revenue')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await shot('dashboard')

    // Prices tab: plan prices and promotion prices.
    await strip.getByRole('button', { name: 'الأسعار' }).click()
    await expect(page.getByRole('heading', { name: 'أسعار الترويج والإعلانات' })).toBeVisible()
    await expect(page.getByTestId('promo-price-row').first()).toBeVisible()
    await shot('prices')

    // Settings: contact, social links, payment methods.
    await strip.getByRole('button', { name: 'الإعدادات' }).click()
    await expect(page.getByTestId('setting-admin_whatsapp')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'روابط التواصل الاجتماعي' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'طرق شحن المحفظة' })).toBeVisible()
    await shot('settings')

    // Paid campaigns: reject the seeded one with a reason (skipped, with a note, when it is not seeded).
    const { count: seeded } = await admin.client.from('promotions').select('id', { count: 'exact', head: true })
      .eq('headline_ar', 'حملة اختبار P2-06').eq('status', 'pending_review')
    if (!seeded) {
      test.info().annotations.push({ type: 'skipped-step', description: 'no pending «حملة اختبار P2-06» on staging: campaign rejection not checked' })
    } else {
      await strip.getByRole('button', { name: /المدفوعة/ }).click()
      const card = page.getByTestId('admin-campaign').filter({ hasText: 'حملة اختبار P2-06' })
      await expect(card).toBeVisible()
      await shot('promotions')
      await card.getByRole('button', { name: 'رفض' }).click()
      await card.getByLabel('سبب الرفض (يصل إلى المعلن)').fill('الصورة غير واضحة')
      await card.getByRole('button', { name: 'تأكيد الرفض' }).click()
      await expect(card).toHaveCount(0)
      const { data: rejected } = await admin.client.from('promotions').select('status, reject_reason')
        .eq('headline_ar', 'حملة اختبار P2-06').order('created_at', { ascending: false }).limit(1).single()
      expect(rejected).toEqual({ status: 'rejected', reject_reason: 'الصورة غير واضحة' })
    }

    // Verification: grant with a note, then revoke (the row ends as it started).
    test.skip(!shop, 'no unverified workshop on staging')
    await strip.getByRole('button', { name: 'الورشات' }).click()
    const row = page.getByTestId('admin-workshop').filter({ hasText: shop!.name })
    await row.getByRole('button', { name: 'منح التوثيق' }).click()
    await row.getByLabel(/ملاحظة التوثيق/).fill('تمت زيارة الورشة')
    await row.getByRole('button', { name: 'توثيق', exact: true }).click()
    await expect(row.getByText('موثّقة', { exact: true })).toBeVisible()
    await expect(row.getByText('تمت زيارة الورشة')).toBeVisible()
    await shot('workshops')
    await row.getByRole('button', { name: 'سحب', exact: true }).click()
    await row.getByRole('button', { name: 'سحب التوثيق' }).click()
    await expect(row.getByText('غير موثّقة', { exact: true })).toBeVisible()
  } finally {
    if (shop) await admin.client.rpc('admin_set_service_verified', { p_id: shop.id, p_value: false, p_note: null })
    await admin.context.close()
  }
})
