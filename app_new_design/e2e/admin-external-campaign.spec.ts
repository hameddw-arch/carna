import { test, expect, contextFor } from './fixtures'

/**
 * Migration 45: the admin publishes a banner for an outside advertiser (paid offline),
 * then pauses, resumes and ends it, at 375px. Non-admins cannot call the RPCs.
 * The campaign stays on staging as «ended» (nothing is deleted).
 */
test('admin external campaign: create, pause, resume, end at 375px', async ({ browser }) => {
  test.setTimeout(120_000)
  const seller = await contextFor(browser, 'seller')
  for (const [fn, args] of [
    ['admin_create_campaign', {
      p_type: 'home_banner', p_creative_url: null, p_headline: 'x', p_link_url: null, p_pages: ['home_banner'],
      p_governorates: [], p_makes: [], p_starts_at: null, p_days: 7, p_price_syp: 0, p_advertiser_name: 'xx', p_advertiser_phone: null,
    }],
    ['admin_set_campaign_status', { p_id: '00000000-0000-4000-8000-000000000000', p_status: 'paused' }],
    ['admin_campaign_stats', { p_ids: [] }],
  ] as const) {
    const { error } = await seller.client.rpc(fn, args)
    expect(error?.message, fn).toBe('admin only')
  }
  await seller.context.close()

  const admin = await contextFor(browser, 'admin')
  const page = admin.page
  const theme = process.env.THEME ?? 'light'
  await admin.context.addInitScript(t => localStorage.setItem('theme', t), theme)
  await page.setViewportSize({ width: 375, height: 812 })
  const shot = (name: string) => process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/ext-${name}-375-${theme}.png`, fullPage: true }) : Promise.resolve()
  const strip = page.getByRole('navigation', { name: 'أقسام لوحة الإدارة' })
  const headline = `مغسلة اختبار ${Date.now()}`

  await page.goto('/admin')
  await strip.getByRole('button', { name: /المدفوعة/ }).click()
  await page.getByTestId('campaign-create-open').click()
  const form = page.getByTestId('campaign-create-form')
  await expect(form).toBeVisible()

  // Client-side checks before anything is sent.
  await form.getByLabel('اسم المعلن *').fill('مغسلة الياسمين')
  await form.getByLabel('المبلغ المتفق عليه (ل.س)').fill('250000')
  await form.getByRole('button', { name: 'نشر الإعلان' }).click()
  await expect(form.getByRole('alert')).toHaveText('أضف صورة أو نصاً للإعلان')

  // Targeted type shows governorates; switch back to a general banner.
  await form.getByText('بانر موجّه').click()
  await expect(form.getByRole('button', { name: 'دمشق', exact: true })).toBeVisible()
  await expect(form.getByLabel('صفحة السيارة')).toBeChecked()
  await form.getByText('بانر عام').click()
  await expect(form.getByLabel('الصفحة الرئيسية')).toBeChecked()

  await form.getByLabel('هاتف المعلن (للإدارة فقط)').fill('0944 000 111')
  await form.getByLabel(/نص الإعلان/).fill(headline)
  await form.getByLabel('الرابط عند الضغط (اختياري)').fill('https://wash.example')
  await form.getByLabel('المدة (يوم)').fill('14')
  await expect(form.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await shot('form')
  await form.getByRole('button', { name: 'نشر الإعلان' }).click()
  await expect(form).toHaveCount(0)

  const card = page.getByTestId('admin-campaign').filter({ hasText: headline })
  await expect(card).toBeVisible()
  await expect(card).toContainText('خارجي')
  await expect(card).toContainText('مغسلة الياسمين')
  await expect(card).toContainText('0944000111')
  await expect(card).toContainText('250,000 ل.س')
  await shot('created')

  const { data: row } = await admin.client.from('promotions')
    .select('id, type, status, targeting, price_syp, advertiser_name, created_by_admin, starts_at, ends_at')
    .eq('headline_ar', headline).single()
  expect(row).toMatchObject({
    type: 'home_banner', status: 'active', targeting: { pages: ['home_banner'] },
    advertiser_name: 'مغسلة الياسمين', created_by_admin: true,
  })
  await expect(card).toContainText('الأماكن: الرئيسية')
  expect(Number(row!.price_syp)).toBe(250000)
  expect(new Date(row!.ends_at).getTime() - new Date(row!.starts_at).getTime()).toBe(14 * 86_400_000)

  await card.getByRole('button', { name: 'إيقاف' }).click()
  await expect(card).toContainText('متوقفة')
  await card.getByRole('button', { name: 'استئناف' }).click()
  await expect(card).toContainText('جارية')
  await card.getByRole('button', { name: 'إنهاء' }).click()
  await expect(card).toContainText('منتهية')
  await expect(card.getByRole('button', { name: 'استئناف' })).toHaveCount(0)
  await shot('ended')

  const { data: ended } = await admin.client.from('promotions').select('status').eq('id', row!.id).single()
  expect(ended?.status).toBe('ended')
  await admin.context.close()
})
