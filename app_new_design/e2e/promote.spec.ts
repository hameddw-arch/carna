import { test, expect, contextFor, guardContext, topupMethod } from './fixtures'

// P2-03: the owner promotes a listing from «إعلاناتي»: urgent badge, pinned
// first on /browse, one bump a day. The listing is made here, approved by the
// admin and set expired at the end. Nothing is deleted.
test('owner buys urgent, pinned and a bump from the dashboard', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  await seller.page.setViewportSize({ width: 375, height: 812 })
  const tag = `E2E-PROMO-${Date.now()}`
  let listingId: string | null = null
  const balanceOf = async () => {
    const { data } = await seller.client.from('users').select('wallet_balance').eq('id', seller.user.id).single()
    return Number(data!.wallet_balance)
  }
  try {
    const { data: prices } = await seller.client.from('promotion_prices').select('type, price_syp, name_ar').in('type', ['bump', 'urgent', 'pinned'])
    const price = (t: string) => Number(prices!.find(p => p.type === t)!.price_syp)
    const name = (t: string) => prices!.find(p => p.type === t)!.name_ar as string
    const total = price('bump') + price('urgent') + price('pinned')

    // Enough money for the three, through the real top-up path.
    if (await balanceOf() < total) {
      const { data: txId, error } = await seller.client.rpc('request_wallet_topup', { p_amount: total, p_method: await topupMethod(seller.client), p_ref: tag })
      expect(error).toBeNull()
      const { error: aErr } = await admin.client.rpc('approve_wallet_topup', { p_tx_id: txId })
      expect(aErr).toBeNull()
    }
    const before = await balanceOf()

    const { data: ad, error: adErr } = await seller.client.from('listings').insert({
      user_id: seller.user.id, make: 'E2E', model: tag, year: 2019, km: 1000, fuel: 'بنزين', transmission: 'أوتوماتيك',
      color: 'أسود', city: 'دمشق', title: `E2E ${tag}`, price: 1234567, price_currency: 'SYP', description: 'اختبار الترويج',
    }).select('id').single()
    expect(adErr).toBeNull()
    listingId = ad!.id
    const { error: apErr } = await admin.client.from('listings').update({ status: 'active' }).eq('id', listingId)
    expect(apErr).toBeNull()

    await seller.page.goto('/dashboard')
    const row = seller.page.locator('div', { hasText: `E2E ${tag}` }).filter({ has: seller.page.getByRole('button', { name: 'روّج إعلانك' }) }).last()
    const buy = async (type: string) => {
      await row.getByRole('button', { name: 'روّج إعلانك' }).click()
      const dialog = seller.page.getByRole('dialog', { name: 'روّج إعلانك' })
      await dialog.getByRole('radio', { name: new RegExp(name(type)) }).check()
      await dialog.getByRole('button', { name: /ادفع/ }).click()
      await expect(dialog.getByText(type === 'bump' ? 'تم رفع إعلانك' : 'تم التفعيل حتى')).toBeVisible()
      await dialog.getByRole('button', { name: 'تم', exact: true }).click()
      await expect(dialog).toBeHidden()
    }

    await buy('urgent')
    await expect(row.getByText(/مستعجل حتى/)).toBeVisible()
    await buy('pinned')
    await expect(row.getByText(/مميز حتى/)).toBeVisible()
    await buy('bump')
    await seller.page.screenshot({ path: 'test-results/promote-dashboard-375.png', fullPage: false })
    expect(await balanceOf()).toBe(before - total)

    // A second bump the same day is refused in the dialog and by the server.
    await row.getByRole('button', { name: 'روّج إعلانك' }).click()
    const dialog = seller.page.getByRole('dialog', { name: 'روّج إعلانك' })
    await expect(dialog.getByRole('radio', { name: new RegExp(name('bump')) })).toBeDisabled()
    await expect(dialog.getByText(/الرفع التالي بعد/)).toBeVisible()
    await seller.page.screenshot({ path: 'test-results/promote-dialog-375.png' })
    await seller.page.emulateMedia({ colorScheme: 'dark' })
    await seller.page.evaluate(() => document.documentElement.classList.add('dark'))
    await seller.page.screenshot({ path: 'test-results/promote-dialog-375-dark.png' })
    await dialog.getByRole('button', { name: 'إغلاق' }).click()
    const { error: again } = await seller.client.rpc('purchase_promotion', { p_type: 'bump', p_listing_id: listingId })
    expect(again?.message).toBe('BUMP_TOO_SOON')
    expect(await balanceOf()).toBe(before - total)

    // Anyone browsing sees it first, with both badges.
    const anon = await browser.newContext({ viewport: { width: 375, height: 812 } })
    await guardContext(anon)
    const page = await anon.newPage()
    await page.goto('/browse')
    const first = page.locator('a[href^="/car/"]').first()
    await expect(first).toHaveAttribute('href', `/car/${listingId}`)
    const card = first.locator('xpath=..')
    await expect(card.getByText('مميز', { exact: true })).toBeVisible()
    await expect(card.getByText('مستعجل', { exact: true })).toBeVisible()
    await page.screenshot({ path: 'test-results/promote-browse-375.png' })
    await anon.close()
  } finally {
    if (listingId) await admin.client.from('listings').update({ status: 'expired' }).eq('id', listingId)
    await seller.context.close()
    await admin.context.close()
  }
})
