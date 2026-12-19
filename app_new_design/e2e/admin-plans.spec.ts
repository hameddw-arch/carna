import { test, expect, contextFor } from './fixtures'

// The admin sets a plan's price (new SYP) and duration from the «الباقات» tab;
// a non-admin cannot call the RPC. The original values are restored at the end.
test('admin sets a plan price; others cannot', async ({ browser }) => {
  const seller = await contextFor(browser, 'seller')
  const { data: plan } = await seller.client.from('plans').select('id, name_ar, price_syp, duration_days').eq('code', 'ws_gold').single()
  expect(plan).not.toBeNull()

  const denied = await seller.client.rpc('admin_update_plan', { p_plan_id: plan!.id, p_price_syp: 1, p_duration_days: 1 })
  expect(denied.error?.code).toBe('42501')
  await seller.context.close()

  const admin = await contextFor(browser, 'admin')
  const original = { price: Number(plan!.price_syp), days: plan!.duration_days }
  const next = { price: original.price + 1000, days: original.days === 30 ? 31 : 30 }
  const readPlan = async () => {
    const { data } = await admin.client.from('plans').select('price_syp, duration_days').eq('id', plan!.id).single()
    return { price: Number(data!.price_syp), days: data!.duration_days }
  }
  const setInUi = async (v: { price: number; days: number }) => {
    const row = admin.page.locator('li', { has: admin.page.getByText(plan!.name_ar, { exact: true }) })
    await row.getByLabel('السعر (ل.س)').fill(String(v.price))
    await row.getByLabel('المدة (يوم)').fill(String(v.days))
    await row.getByRole('button', { name: 'حفظ' }).click()
    await expect.poll(readPlan).toEqual(v)
  }

  try {
    await admin.page.goto('/admin')
    await admin.page.getByRole('button', { name: 'الباقات' }).first().click()
    await expect(admin.page.getByRole('heading', { name: 'أسعار الباقات' })).toBeVisible()
    await setInUi(next)
    await expect(admin.page.getByText(`${next.price.toLocaleString('en-US')} ل.س`).first()).toBeVisible()
  } finally {
    await admin.client.rpc('admin_update_plan', { p_plan_id: plan!.id, p_price_syp: original.price, p_duration_days: original.days })
    expect(await readPlan()).toEqual(original)
    await admin.context.close()
  }
})
