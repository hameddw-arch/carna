import { supabase } from '../supabase'
import { fetchAdPicks } from './promotions'

// P3-02: car rental offices (migration 37/38). Visibility, owner checks, car limits,
// licence keys and admin review are all enforced in the database; this module only reads
// and writes through RLS and the admin RPCs.

export type RentalService = 'airport_damascus' | 'airport_aleppo' | 'one_way_intercity' | 'weddings' | 'vans_trips'
export type InsuranceType = 'شامل' | 'ضد الغير' | 'بدون'
export type OfficeStatus = 'pending' | 'approved' | 'suspended'

export const SERVICE_LABELS: Record<RentalService, string> = {
  airport_damascus: 'استقبال من مطار دمشق',
  airport_aleppo: 'استقبال من مطار حلب',
  one_way_intercity: 'تسليم في مدينة أخرى',
  weddings: 'سيارات أعراس',
  vans_trips: 'فانات ورحلات',
}
export const ALL_SERVICES = Object.keys(SERVICE_LABELS) as RentalService[]
export const AIRPORT_SERVICES: RentalService[] = ['airport_damascus', 'airport_aleppo']

export interface RentalOfficeSummary {
  id: string
  name: string
  slug: string
  governorate: string
  verified: boolean
  logo_url: string | null
}

export interface RentalOffice extends RentalOfficeSummary {
  owner_user_id: string
  address: string | null
  lat: number | null
  lng: number | null
  phone: string | null
  whatsapp: string | null
  working_hours: Record<string, unknown>
  license_number: string | null
  description: string | null
  status: OfficeStatus
  reject_reason: string | null
  created_at: string
}

export interface RentalCarImage { id: string; url: string; order: number }

export interface RentalCar {
  id: string
  office_id: string
  make: string
  model: string
  year: number | null
  body_type: string | null
  transmission: string | null
  fuel: string | null
  seats: number | null
  color: string | null
  price_day: number
  price_week: number | null
  price_month: number | null
  with_driver_available: boolean
  driver_price_day: number | null
  without_driver_available: boolean
  deposit_amount: number | null
  daily_km_limit: number | null
  extra_km_price: number | null
  insurance_type: InsuranceType
  min_driver_age: number
  required_documents: string[]
  is_active: boolean
  created_at: string
  images: RentalCarImage[]
  office?: RentalOfficeSummary | null
}

export interface OfficeServiceRow { office_id: string; service: RentalService; price_note: string | null }
export interface RentalReview { id: string; rating: number; comment: string | null; created_at: string }

export interface RentalRequestRow {
  id: string
  rental_car_id: string
  customer_name: string
  customer_phone: string
  is_expat: boolean
  pickup_date: string
  return_date: string
  pickup_location: string | null
  with_driver: boolean
  notes: string | null
  estimated_total: number | null
  status: 'sent' | 'confirmed' | 'cancelled' | 'completed'
  created_at: string
}

const CAR_COLS = 'id, office_id, make, model, year, body_type, transmission, fuel, seats, color, price_day, price_week, price_month, with_driver_available, driver_price_day, without_driver_available, deposit_amount, daily_km_limit, extra_km_price, insurance_type, min_driver_age, required_documents, is_active, created_at, images:rental_car_images(id, url, order)'
const OFFICE_SUMMARY = 'id, name, slug, governorate, verified, logo_url'
const OFFICE_COLS = 'id, owner_user_id, name, slug, governorate, address, lat, lng, phone, whatsapp, working_hours, license_number, logo_url, description, verified, status, reject_reason, created_at'

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function normalizeCar(row: any): RentalCar {
  return {
    ...row,
    price_day: Number(row.price_day),
    price_week: num(row.price_week),
    price_month: num(row.price_month),
    driver_price_day: num(row.driver_price_day),
    deposit_amount: num(row.deposit_amount),
    extra_km_price: num(row.extra_km_price),
    required_documents: row.required_documents ?? [],
    images: [...(row.images ?? [])].sort((a: RentalCarImage, b: RentalCarImage) => a.order - b.order),
    office: row.office ?? null,
  }
}

// ---------------------------------------------------------------- public reads

export interface RentalSearch {
  governorate?: string
  driver?: 'with' | 'without'
  body?: string
  transmission?: string
  seats?: number
  maxPrice?: number
  service?: RentalService
}

/** Active cars of approved offices (RLS), cheapest daily price first. */
export async function fetchRentalCars(f: RentalSearch = {}) {
  // `!inner` lets the office filters drop cars whose office does not match.
  let q = supabase
    .from('rental_cars')
    .select(`${CAR_COLS}, office:rental_offices!inner(${OFFICE_SUMMARY})`)
    .eq('is_active', true)
    .eq('office.status', 'approved')
  if (f.governorate) q = q.eq('office.governorate', f.governorate)
  if (f.driver === 'with') q = q.eq('with_driver_available', true)
  if (f.driver === 'without') q = q.eq('without_driver_available', true)
  if (f.body) q = q.eq('body_type', f.body)
  if (f.transmission) q = q.eq('transmission', f.transmission)
  if (f.seats) q = q.gte('seats', f.seats)
  if (f.maxPrice) q = q.lte('price_day', f.maxPrice)
  if (f.service) {
    const { data: offices, error: sErr } = await supabase
      .from('rental_office_services').select('office_id').eq('service', f.service)
    if (sErr) throw sErr
    const ids = (offices ?? []).map(o => o.office_id)
    if (ids.length === 0) return []
    q = q.in('office_id', ids)
  }
  const { data, error } = await q.order('price_day').limit(60)
  if (error) throw error
  return (data ?? []).map(normalizeCar)
}

/** Active cars of approved offices by id, in no particular order (for sponsored cards). */
export async function fetchRentalCarsByIds(ids: string[]) {
  if (!ids.length) return []
  const { data, error } = await supabase
    .from('rental_cars')
    .select(`${CAR_COLS}, office:rental_offices!inner(${OFFICE_SUMMARY})`)
    .in('id', ids.slice(0, 20))
    .eq('is_active', true)
    .eq('office.status', 'approved')
  if (error) throw error
  return (data ?? []).map(normalizeCar)
}

export async function fetchRentalCar(id: string) {
  const { data, error } = await supabase
    .from('rental_cars')
    .select(`${CAR_COLS}, office:rental_offices(${OFFICE_SUMMARY}, phone, whatsapp, address)`)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data ? normalizeCar(data) as RentalCar & { office: (RentalOfficeSummary & { phone: string | null; whatsapp: string | null; address: string | null }) | null } : null
}

export async function fetchRentalOfficeBySlug(slug: string) {
  const { data, error } = await supabase.from('rental_offices').select(OFFICE_COLS).eq('slug', slug).maybeSingle()
  if (error) throw error
  return data as RentalOffice | null
}

export async function fetchOfficeCars(officeId: string, includePaused = false) {
  let q = supabase.from('rental_cars').select(CAR_COLS).eq('office_id', officeId)
  if (!includePaused) q = q.eq('is_active', true)
  const { data, error } = await q.order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(normalizeCar)
}

export async function fetchOfficeServices(officeId: string) {
  const { data, error } = await supabase
    .from('rental_office_services').select('office_id, service, price_note').eq('office_id', officeId)
  if (error) throw error
  return (data ?? []) as OfficeServiceRow[]
}

export async function fetchOfficeReviews(officeId: string) {
  const { data, error } = await supabase
    .from('rental_reviews').select('id, rating, comment, created_at')
    .eq('office_id', officeId).order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return (data ?? []) as RentalReview[]
}

/** Approved offices that offer an airport pickup, with their services (for /rent/expats). */
export async function fetchAirportOffices() {
  const { data, error } = await supabase
    .from('rental_office_services')
    .select(`service, price_note, office:rental_offices!inner(${OFFICE_SUMMARY}, status)`)
    .in('service', AIRPORT_SERVICES)
    .eq('office.status', 'approved')
  if (error) throw error
  const byId = new Map<string, RentalOfficeSummary & { services: { service: RentalService; price_note: string | null }[] }>()
  for (const r of (data ?? []) as any[]) {
    const o = r.office
    if (!o) continue
    const entry = byId.get(o.id) ?? { id: o.id, name: o.name, slug: o.slug, governorate: o.governorate, verified: o.verified, logo_url: o.logo_url, services: [] as { service: RentalService; price_note: string | null }[] }
    entry.services.push({ service: r.service, price_note: r.price_note })
    byId.set(o.id, entry)
  }
  return [...byId.values()].sort((a, b) => Number(b.verified) - Number(a.verified))
}

// ---------------------------------------------------------------- owner

export async function fetchMyRentalOffice(userId: string) {
  const { data, error } = await supabase.from('rental_offices').select(OFFICE_COLS).eq('owner_user_id', userId).maybeSingle()
  if (error) throw error
  return data as RentalOffice | null
}

export interface OfficeInput {
  name: string
  slug: string
  governorate: string
  address: string | null
  lat: number | null
  lng: number | null
  phone: string | null
  whatsapp: string | null
  license_number: string | null
  description: string | null
  logo_url: string | null
}

/** Owner, status, verification and reject reason are set by the guard, not by this payload. */
export async function createRentalOffice(input: OfficeInput) {
  const { data, error } = await supabase.from('rental_offices').insert(input).select(OFFICE_COLS).single()
  if (error) throw error
  return data as RentalOffice
}

/** An owner's edit of a rejected office sends it back to review (guard clears the reason). */
export async function updateRentalOffice(id: string, input: Partial<OfficeInput>) {
  const { data, error } = await supabase.from('rental_offices').update(input).eq('id', id).select(OFFICE_COLS).single()
  if (error) throw error
  return data as RentalOffice
}

export async function fetchOfficeLicense(officeId: string) {
  const { data, error } = await supabase
    .from('rental_office_licenses').select('license_image_key, uploaded_at').eq('office_id', officeId).maybeSingle()
  if (error) throw error
  return data as { license_image_key: string; uploaded_at: string } | null
}

/** The guard only accepts a key the worker issued to this user under licenses/. */
export async function saveOfficeLicense(officeId: string, key: string) {
  const { error } = await supabase
    .from('rental_office_licenses')
    .upsert({ office_id: officeId, license_image_key: key }, { onConflict: 'office_id' })
  if (error) throw error
}

export type CarInput = Omit<RentalCar, 'id' | 'office_id' | 'created_at' | 'images' | 'office'>

export async function createRentalCar(officeId: string, input: CarInput) {
  const { data, error } = await supabase.from('rental_cars').insert({ ...input, office_id: officeId }).select(CAR_COLS).single()
  if (error) throw error
  return normalizeCar(data)
}

export async function updateRentalCar(id: string, input: Partial<CarInput>) {
  const { data, error } = await supabase.from('rental_cars').update(input).eq('id', id).select(CAR_COLS).single()
  if (error) throw error
  return normalizeCar(data)
}

/** Replaces a car's image rows with the uploader's current list (images may be deleted). */
export async function setRentalCarImages(carId: string, urls: string[]) {
  const { error: delErr } = await supabase.from('rental_car_images').delete().eq('car_id', carId)
  if (delErr) throw delErr
  if (urls.length === 0) return
  const { error } = await supabase
    .from('rental_car_images')
    .insert(urls.slice(0, 10).map((url, i) => ({ car_id: carId, url, order: i })))
  if (error) throw error
}

export async function setOfficeServices(officeId: string, rows: { service: RentalService; price_note: string | null }[]) {
  const { error: delErr } = await supabase.from('rental_office_services').delete().eq('office_id', officeId)
  if (delErr) throw delErr
  if (rows.length === 0) return
  const { error } = await supabase
    .from('rental_office_services')
    .insert(rows.map(r => ({ office_id: officeId, service: r.service, price_note: r.price_note })))
  if (error) throw error
}

/** Requests for this office's cars (RLS: the office owner sees them read-only). */
export async function fetchOfficeRequests(carIds: string[]) {
  if (carIds.length === 0) return []
  const { data, error } = await supabase
    .from('rental_requests')
    .select('id, rental_car_id, customer_name, customer_phone, is_expat, pickup_date, return_date, pickup_location, with_driver, notes, estimated_total, status, created_at')
    .in('rental_car_id', carIds)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return (data ?? []).map((r: any) => ({ ...r, estimated_total: num(r.estimated_total) })) as RentalRequestRow[]
}

/** Active subscription of an office, if any (RLS: own rows). */
export async function fetchOfficeSubscription(officeId: string) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('id, plan_id, ends_at, status, plan:plans(id, code, name_ar, limits)')
    .eq('target_type', 'rental_office')
    .eq('target_id', officeId)
    .eq('status', 'active')
    .order('ends_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data as { id: string; plan_id: string; ends_at: string | null; plan: { id: string; code: string; name_ar: string; limits: Record<string, unknown> } | null } | null
}

/** Active-car limit from the office's plan (same function the insert guard uses); null = unlimited. */
export async function fetchOfficeMaxCars(officeId: string) {
  const { data, error } = await supabase.rpc('rental_office_max_cars', { p_office_id: officeId })
  if (error) throw error
  return data as number | null
}

// ---------------------------------------------------------------- admin

export async function fetchRentalOfficesForAdmin(status: OfficeStatus | null) {
  let q = supabase.from('rental_offices').select(`${OFFICE_COLS}, license:rental_office_licenses(license_image_key)`)
  if (status) q = q.eq('status', status)
  const { data, error } = await q.order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return (data ?? []).map((o: any) => ({
    ...o,
    license_key: (Array.isArray(o.license) ? o.license[0] : o.license)?.license_image_key ?? null,
  })) as (RentalOffice & { license_key: string | null })[]
}

export async function adminReviewRentalOffice(id: string, action: 'approve' | 'reject' | 'suspend', reason?: string) {
  const { data, error } = await supabase.rpc('admin_review_rental_office', { p_id: id, p_action: action, p_reason: reason ?? null })
  if (error) throw new Error(error.message)
  return data
}

export async function adminSetRentalOfficeVerified(id: string, value: boolean) {
  const { data, error } = await supabase.rpc('admin_set_rental_office_verified', { p_id: id, p_value: value })
  if (error) throw new Error(error.message)
  return data
}

// ---------------------------------------------------------------- booking (P3-03)

export interface RentalEstimate {
  rent: number
  driver: number
  total: number
  rental_days: number
  months: number
  weeks: number
  days: number
}

export interface CreatedRentalRequest {
  id: string
  estimate: RentalEstimate
  customer_name: string
  customer_phone: string
  office_whatsapp: string | null
}

/** Arabic text for errors raised by the booking RPCs (migration 39). */
export function rentalErrorMessage(err: unknown): string {
  const m = String((err as { message?: string })?.message ?? '')
  const map: [string, string][] = [
    ['PHONE_REQUIRED', 'أضف رقم هاتفك في الإعدادات أولاً ليتمكن المكتب من التواصل معك.'],
    ['NAME_REQUIRED', 'اكتب اسمك (حرفان على الأقل).'],
    ['INVALID_DATES', 'تاريخ التسليم يجب أن يكون بعد تاريخ الاستلام أو في نفس اليوم.'],
    ['PICKUP_OUT_OF_RANGE', 'تاريخ الاستلام يجب أن يكون من اليوم وحتى سنة قادمة.'],
    ['RENTAL_TOO_LONG', 'أقصى مدة للطلب عبر كارنا 180 يوماً. تواصل مع المكتب للمدد الأطول.'],
    ['DRIVER_NOT_AVAILABLE', 'هذه السيارة لا تتوفر مع سائق.'],
    ['DRIVER_REQUIRED', 'هذه السيارة تؤجَّر مع سائق فقط.'],
    ['CAR_NOT_AVAILABLE', 'هذه السيارة غير متاحة حالياً.'],
    ['OWN_OFFICE', 'لا يمكنك حجز سيارة من مكتبك.'],
    ['RATE_LIMITED', 'وصلت للحد اليومي من طلبات الحجز (10). حاول غداً.'],
    ['DUPLICATE_REQUEST', 'لديك طلب مفتوح لنفس السيارة ونفس التاريخين.'],
    ['TEXT_TOO_LONG', 'النص طويل جداً.'],
    ['INVALID_TRANSITION', 'لا يمكن تغيير الطلب إلى هذه الحالة.'],
    ['account_inactive', 'حسابك غير نشط.'],
    ['REVIEW_NOT_ALLOWED', 'التقييم متاح فقط بعد اكتمال الإيجار.'],
  ]
  for (const [code, text] of map) if (m.includes(code)) return text
  if (m.includes('duplicate key') && m.includes('rental_reviews')) return 'قيّمت هذا الإيجار من قبل.'
  return 'حدث خطأ، حاول مرة أخرى.'
}

function normalizeEstimate(e: any): RentalEstimate {
  return {
    rent: Number(e.rent), driver: Number(e.driver), total: Number(e.total),
    rental_days: Number(e.rental_days), months: Number(e.months), weeks: Number(e.weeks), days: Number(e.days),
  }
}

/** Server-side estimate (cheapest mix of day/week/month prices, plus the driver). */
export async function estimateRental(carId: string, pickup: string, ret: string, withDriver: boolean) {
  const { data, error } = await supabase.rpc('estimate_rental', {
    p_car_id: carId, p_pickup: pickup, p_return: ret, p_with_driver: withDriver,
  })
  if (error) throw new Error(error.message)
  return normalizeEstimate(data)
}

export interface RentalRequestInput {
  carId: string
  pickup: string
  ret: string
  withDriver: boolean
  pickupLocation: string
  notes: string
  isExpat: boolean
  name: string
}

/** Saves the request; the phone comes from the account on the server. */
export async function createRentalRequest(i: RentalRequestInput): Promise<CreatedRentalRequest> {
  const { data, error } = await supabase.rpc('create_rental_request', {
    p_car_id: i.carId, p_pickup: i.pickup, p_return: i.ret, p_with_driver: i.withDriver,
    p_pickup_location: i.pickupLocation, p_notes: i.notes, p_is_expat: i.isExpat, p_name: i.name,
  })
  if (error) throw new Error(error.message)
  const d = data as any
  return { ...d, estimate: normalizeEstimate(d.estimate) }
}

export async function setRentalRequestStatus(id: string, status: 'confirmed' | 'cancelled' | 'completed') {
  const { data, error } = await supabase.rpc('set_rental_request_status', { p_id: id, p_status: status })
  if (error) throw new Error(error.message)
  return data as { id: string; status: RentalRequestRow['status'] }
}

/** WhatsApp text the customer sends to the office after saving the request (spec P3-03.3). */
export function bookingWhatsAppText(r: {
  id: string; carTitle: string; pickup: string; ret: string; withDriver: boolean
  pickupLocation: string; name: string; phone: string
}) {
  return `طلب حجز من كارنا #${r.id.slice(0, 8)}: ${r.carTitle}، من ${r.pickup} إلى ${r.ret}، ${r.withDriver ? 'مع' : 'بدون'} سائق، الاستلام: ${r.pickupLocation || 'يُحدد مع المكتب'}. الاسم: ${r.name}، الهاتف: ${r.phone}`
}

export interface MyRentalRequest extends RentalRequestRow {
  car: { id: string; make: string; model: string; year: number | null; office: RentalOfficeSummary | null } | null
  reviewed: boolean
}

/** The signed-in customer's requests, newest first, with whether each has a review. */
export async function fetchMyRentalRequests(userId: string): Promise<MyRentalRequest[]> {
  const { data, error } = await supabase
    .from('rental_requests')
    .select(`id, rental_car_id, customer_name, customer_phone, is_expat, pickup_date, return_date, pickup_location, with_driver, notes, estimated_total, status, created_at,
      car:rental_cars(id, make, model, year, office:rental_offices(${OFFICE_SUMMARY}))`)
    .eq('customer_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  const rows = data ?? []
  const completedIds = rows.filter((r: any) => r.status === 'completed').map((r: any) => r.id)
  let reviewed = new Set<string>()
  if (completedIds.length) {
    const { data: revs, error: revErr } = await supabase
      .from('rental_reviews').select('request_id').eq('customer_user_id', userId).in('request_id', completedIds)
    if (revErr) throw revErr
    reviewed = new Set((revs ?? []).map((r: any) => r.request_id))
  }
  return rows.map((r: any) => ({
    ...r,
    estimated_total: num(r.estimated_total),
    car: Array.isArray(r.car) ? r.car[0] ?? null : r.car ?? null,
    reviewed: reviewed.has(r.id),
  }))
}

/** Review after a completed request; the server fills office and customer (rental_reviews_guard). */
export async function createRentalReview(requestId: string, rating: number, comment: string) {
  const { error } = await supabase.from('rental_reviews').insert({
    // office_id and customer_user_id are filled by the guard trigger from the request.
    request_id: requestId, rating, comment: comment.trim() || null,
  })
  if (error) throw new Error(error.message)
}

/** P3-04: sponsored rental cars for the /rent grid (positions 3 and 10), in pick order. */
export async function fetchRentalNativeAds(governorate?: string | null): Promise<{ promotionId: string; car: RentalCar }[]> {
  const picks = (await fetchAdPicks('rent_results_native', { governorate, limit: 2 })).filter(p => p.rental_car_id)
  if (!picks.length) return []
  const cars = await fetchRentalCarsByIds(picks.map(p => p.rental_car_id!)).catch(() => [] as RentalCar[])
  const byId = new Map(cars.map(c => [c.id, c]))
  return picks.flatMap(p => {
    const car = byId.get(p.rental_car_id!)
    return car ? [{ promotionId: p.promotion_id, car }] : []
  })
}
