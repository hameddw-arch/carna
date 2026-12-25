import { test, expect, contextFor, topupMethod } from './fixtures'

// P2-04: «حملاتي الإعلانية» at 375px. The seller buys «مستعجل» on a fresh listing,
// sees it running, renews it from the page (the server extends ends_at and
// charges the wallet), and sees the 30-day numbers of an earlier banner match
// ad_stats_daily. The listing is set expired at the end. Nothing is deleted.
test('advertiser sees campaigns with stats and renews one', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const page = seller.page
  await page.setViewportSize({ width: 375, height: 812 })
  const tag = `E2E-ADS-${Date.now()}`
  let listingId: string | null = null
  const balanceOf = async () => {
    const { data } = await seller.client.from('users').select('wallet_balance').eq('id', seller.user.id).single()
    return Number(data!.wallet_balance)
  }
  try {
    const { data: pr } = await seller.client.from('promotion_prices').select('price_syp, duration_days').eq('type', 'urgent').single()
    const price = Number(pr!.price_syp), days = Number(pr!.duration_days)

    if (await balanceOf() < price * 2) {
      const { data: txId, error } = await seller.client.rpc('request_wallet_topup', { p_amount: price * 2, p_method: await topupMethod(seller.client), p_ref: tag })
      expect(error).toBeNull()
      expect((await admin.client.rpc('approve_wallet_topup', { p_tx_id: txId })).error).toBeNull()
    }

    const { data: ad, error: adErr } = await seller.client.from('listings').insert({
      user_id: seller.user.id, make: 'E2E', model: tag, year: 2019, km: 1000, fuel: 'بنزين', transmission: 'أوتوماتيك',
      color: 'أسود', city: 'دمشق', title: `E2E ${tag}`, price: 1234567, price_currency: 'SYP', description: 'اختبار لوحة الحملات',
    }).select('id').single()
    expect(adErr).toBeNull()
    listingId = ad!.id
    expect((await admin.client.from('listings').update({ status: 'active' }).eq('id', listingId)).error).toBeNull()
    const { data: bought, error: buyErr } = await seller.client.rpc('purchase_promotion', { p_type: 'urgent', p_listing_id: listingId })
    expect(buyErr).toBeNull()
    const promoId = (bought as { promotion_id: string }).promotion_id
    const endsBefore = new Date((bought as { ends_at: string }).ends_at).getTime()

    // The menu reaches the page.
    await page.goto('/dashboard')
    await page.getByRole('link', { name: 'حملاتي الإعلانية' }).first().click()
    await expect(page).toHaveURL(/\/dashboard\/ads$/)
    await expect(page.getByRole('heading', { name: 'حملاتي الإعلانية' })).toBeVisible()

    const card = page.getByTestId('campaign-card').filter({ hasText: `E2E ${tag}` })
    await expect(card.getByTestId('campaign-status')).toHaveText('نشطة')
    await expect(card.getByTestId('campaign-period')).toContainText('متبقٍ')
    await expect(card.getByText(/لا نسجّل لها مرات ظهور/)).toBeVisible()
    await page.screenshot({ path: 'test-results/ads-dashboard-375.png' })
    // Nothing wider than the phone (the tab bar scrolls on its own).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

    // Renew: confirm step, then the server extends by the price's duration and charges once.
    const before = await balanceOf()
    await card.getByRole('button', { name: /تجديد/ }).click()
    await expect(card.getByText(/تُمدّد الحملة/)).toBeVisible()
    await card.getByRole('button', { name: 'تأكيد الخصم' }).click()
    await expect(card.getByText(/تم التجديد حتى/)).toBeVisible()
    expect(await balanceOf()).toBe(before - price)
    const { data: after } = await seller.client.from('promotions').select('ends_at').eq('id', promoId).single()
    expect(new Date(after!.ends_at).getTime() - endsBefore).toBe(days * 86400000)

    // A banner campaign (seeded earlier as E2E-AD) shows the same 30-day totals as ad_stats_daily.
    const { data: banner } = await seller.client.from('promotions').select('id, headline_ar')
      .eq('user_id', seller.user.id).eq('type', 'home_banner').like('headline_ar', 'E2E-AD%').limit(1).maybeSingle()
    if (banner) {
      const since = new Date(Date.now() - 29 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' })
      const { data: rows } = await seller.client.from('ad_stats_daily').select('impressions, clicks').eq('promotion_id', banner.id).gte('day', since)
      const impressions = (rows ?? []).reduce((a, r) => a + Number(r.impressions), 0)
      const bCard = page.getByTestId('campaign-card').filter({ hasText: banner.headline_ar! })
      await bCard.scrollIntoViewIfNeeded()
      await expect(bCard.getByTestId('campaign-stats')).toContainText(impressions.toLocaleString('ar-SY-u-nu-latn'))
      await expect(bCard.getByRole('img')).toBeVisible()
      await page.screenshot({ path: 'test-results/ads-dashboard-banner-375.png' })
    }

    await page.emulateMedia({ colorScheme: 'dark' })
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await page.screenshot({ path: 'test-results/ads-dashboard-375-dark.png' })

    // Renewing someone else's campaign is refused by the server.
    const { error: notMine } = await admin.client.rpc('renew_promotion', { p_promotion_id: promoId })
    expect(notMine?.message).toBe('NOT_OWNER')
  } finally {
    if (listingId) await admin.client.from('listings').update({ status: 'expired' }).eq('id', listingId)
    await seller.context.close()
    await admin.context.close()
  }
})
