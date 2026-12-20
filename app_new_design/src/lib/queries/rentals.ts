import { supabase } from '../supabase'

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
