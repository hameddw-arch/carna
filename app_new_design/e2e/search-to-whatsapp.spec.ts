import { test, expect, anonClient } from './fixtures'
import { toInternationalPhone } from '../src/lib/phone'

// Path 1: search from the home page → /browse with the filters in the URL →
// open a car → the WhatsApp link points to the seller with the car's link.
test('search from home to a car and its WhatsApp link', async ({ page }) => {
  // Pick an active staging listing whose seller shows a phone.
  const db = anonClient()
  const { data: rows, error } = await db
    .from('listings')
    .select('id, title, make, model, year, city')
    .eq('status', 'active')
    .not('make', 'is', null)
    .order('created_at', { ascending: true })
  expect(error).toBeNull()
  let car: { id: string; title: string | null; make: string; model: string; year: number; city: string } | undefined
  let phone: string | null = null
  for (const r of rows ?? []) {
    const { data } = await db.rpc('get_listing_contact', { p_listing_id: r.id })
    phone = typeof data === 'string' ? toInternationalPhone(data) : null
    if (phone) { car = r; break }
  }
  expect(car, 'an active staging listing with a visible phone').toBeTruthy()
  const governorate = car!.city.split(' - ')[0]

  await page.goto('/')
  await page.locator('#hero-make').selectOption(car!.make)
  await page.locator('#hero-city').selectOption(governorate)
  await page.locator('form:has(#hero-make)').getByRole('button', { name: 'ابحث' }).click()

  await expect(page).toHaveURL(/\/browse\?/)
  const params = new URL(page.url()).searchParams
  expect(params.get('make')).toBe(car!.make)
  expect(params.get('city')).toBe(governorate)

  // Every card shown matches the filters, and the chosen car is among them.
  const results = page.getByRole('heading', { name: 'قائمة السيارات' }).locator('xpath=following-sibling::div[1]')
  const cardLink = results.locator(`a[href="/car/${car!.id}"]`).first()
  await expect(cardLink).toBeVisible()
  const hrefs = await results.locator('a[href^="/car/"]').evaluateAll(as => as.map(a => a.getAttribute('href')))
  const ids = [...new Set(hrefs)].map(h => h!.replace('/car/', ''))
  const { data: shown } = await db.from('listings').select('id, make, city').in('id', ids)
  for (const s of shown ?? []) {
    expect(s.make).toBe(car!.make)
    expect(s.city.split(' - ')[0]).toBe(governorate)
  }

  await cardLink.click()
  await expect(page).toHaveURL(new RegExp(`/car/${car!.id}$`))
  const title = car!.title || `${car!.make} ${car!.model} ${car!.year}`
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)

  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'تواصل عبر واتساب' }).first().click()
  const popup = await popupPromise
  await popup.waitForURL(/wa\.me/)
  const wa = new URL(popup.url())
  expect(wa.hostname).toBe('wa.me')
  expect(wa.pathname).toBe(`/${phone}`)
  expect(phone).toMatch(/^963\d{9}$/)
  const text = wa.searchParams.get('text') ?? ''
  expect(text).toContain(`https://carna.online/car/${car!.id}`)
  expect(text).toContain(`(${title})`)
})
