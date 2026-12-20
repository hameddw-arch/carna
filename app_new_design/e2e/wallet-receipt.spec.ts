import { test, expect, contextFor, PNG, topupMethod } from './fixtures'

// P2-05: an optional receipt with a top-up. Staging points the upload Worker at
// a dead port on purpose, so the browser path checks the failure (message, and
// the request still goes through without it); the stored key is checked
// through the RPC, which accepts only a key under the caller's own folder.
// Every request made here is rejected at the end, never deleted.
test('top-up receipt: optional, private to its owner, shown to the admin', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const admin = await contextFor(browser, 'admin')
  const made: string[] = []
  const uuid = () => crypto.randomUUID()
  try {
    await seller.page.setViewportSize({ width: 375, height: 812 })
    const method = await topupMethod(seller.client)
    const { data: min } = await seller.client.from('system_settings').select('value').eq('key', 'wallet_min_topup_syp').single()
    const minimum = Number(min?.value ?? 500)

    // 1. The form: minimum line, receipt input, a failed upload that does not block.
    await seller.page.goto('/wallet')
    await expect(seller.page.getByTestId('topup-min')).toContainText(minimum.toLocaleString('en-US'))
    await seller.page.getByLabel('إرفاق صورة الإيصال').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG })
    await expect(seller.page.getByTestId('receipt-status')).toContainText('تعذّر رفع الإيصال')
    const amount = minimum + 1000 + (Date.now() % 4000)
    await seller.page.getByPlaceholder('أدخل المبلغ بالليرة').fill(String(amount))
    await seller.page.getByRole('button', { name: 'إرسال طلب الشحن' }).click()
    await expect(seller.page.getByText('تم إرسال طلب الشحن بنجاح')).toBeVisible()
    const { data: viaForm } = await seller.client.from('wallet_transactions').select('id, receipt_key')
      .eq('user_id', seller.user.id).eq('type', 'pending').eq('amount', amount).single()
    made.push(viaForm!.id)
    expect(viaForm!.receipt_key).toBeNull()
    expect(await seller.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

    // 2. A key in someone else's folder, or in the public bucket, is refused.
    const now = new Date()
    const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${uuid()}.png`
    for (const key of [`receipts/${admin.user.id}/${path}`, `listings/${seller.user.id}/${path}`]) {
      const { error } = await seller.client.rpc('request_wallet_topup', { p_amount: minimum, p_method: method, p_receipt_key: key })
      expect(error?.message).toBe('INVALID_RECEIPT')
    }
    const bad = await seller.client.rpc('request_wallet_topup', { p_amount: minimum, p_method: 'not-a-method' })
    expect(bad.error?.message).toBe('INVALID_METHOD')

    // 3. The caller's own key is stored with the request.
    const own = `receipts/${seller.user.id}/${path}`
    const withReceipt = minimum + 5000 + (Date.now() % 4000)
    const { data: txId, error } = await seller.client.rpc('request_wallet_topup', { p_amount: withReceipt, p_method: method, p_receipt_key: own })
    expect(error).toBeNull()
    made.push(txId as string)
    const { data: row } = await seller.client.from('wallet_transactions').select('receipt_key').eq('id', txId).single()
    expect(row!.receipt_key).toBe(own)

    // 4. The admin sees «عرض الإيصال» on that row; the image itself needs the Worker.
    await admin.page.goto('/admin')
    const adminRow = admin.page.locator('tr', { hasText: `${withReceipt.toLocaleString('en-US')} ل.س` })
    await adminRow.getByRole('button', { name: 'عرض الإيصال' }).click()
    await expect(adminRow.getByRole('button', { name: /تعذّر فتح الإيصال/ })).toBeVisible()
    await expect(admin.page.locator('tr', { hasText: `${amount.toLocaleString('en-US')} ل.س` })).toContainText('بدون إيصال')

    // 5. The owner sees the same button in the wallet history.
    await seller.page.reload()
    await expect(seller.page.getByRole('button', { name: 'عرض الإيصال' }).first()).toBeVisible()
  } finally {
    for (const id of made) await admin.client.rpc('reject_wallet_topup', { p_tx_id: id, p_reason: 'اختبار e2e' })
    await seller.context.close()
    await admin.context.close()
  }
})
