import { test, expect, contextFor } from './fixtures'

// The admin adds, shows and hides wallet top-up methods from the «الإعدادات» tab; a
// non-admin cannot change them (RLS). The original list is restored at the end.
test('admin manages wallet top-up methods; others cannot', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const read = async (client = seller.client) =>
    (await client.from('system_settings').select('value').eq('key', 'payment_methods').single()).data!.value
  const original = await read()

  const denied = await seller.client.from('system_settings').update({ value: [] }).eq('key', 'payment_methods').select()
  expect(denied.data ?? []).toHaveLength(0)
  expect(await read()).toEqual(original)

  const admin = await contextFor(browser, 'admin')
  const name = `طريقة اختبار ${Date.now()}`
  try {
    await admin.page.goto('/admin')
    await admin.page.getByRole('button', { name: 'الإعدادات' }).first().click()
    await expect(admin.page.getByRole('heading', { name: 'طرق شحن المحفظة' })).toBeVisible()
    await admin.page.getByRole('button', { name: 'إضافة طريقة شحن' }).click()
    await admin.page.getByLabel('الاسم').fill(name)
    await admin.page.getByLabel('رقم الحساب أو المحفظة (اختياري)').fill('0900000000')
    await admin.page.getByLabel('تعليمات التحويل (تظهر للمستخدم كما هي)').fill('تعليمات اختبار')
    await admin.page.getByRole('button', { name: 'حفظ' }).last().click()
    await expect.poll(async () => (await read(admin.client)).some((m: any) => m.name === name && !m.hidden)).toBe(true)

    await seller.page.goto('/wallet')
    await expect(seller.page.getByRole('button', { name })).toBeVisible()

    await admin.page.getByRole('button', { name: `إخفاء ${name}` }).click()
    await expect.poll(async () => (await read(admin.client)).find((m: any) => m.name === name)?.hidden).toBe(true)

    const fresh = await seller.context.newPage()
    await fresh.goto('/wallet')
    await expect(fresh.getByRole('heading', { name: 'شحن المحفظة', exact: true })).toBeVisible()
    await expect(fresh.getByRole('button', { name: 'طريقة تجريبية' })).toBeVisible() // methods have loaded
    await expect(fresh.getByRole('button', { name })).toHaveCount(0)
  } finally {
    await admin.client.from('system_settings').update({ value: original }).eq('key', 'payment_methods')
    expect(await read(admin.client)).toEqual(original)
    await admin.context.close()
    await seller.context.close()
  }
})
