import { supabase } from '../supabase'
import type { PaidTier } from '../workshopTier'

// Live paid plans by workshop id (migration 47). Null when the function cannot
// be read: the pages then use the older subscription_tier column.
async function fetchPaidTiers(): Promise<Map<string, PaidTier> | null> {
  const { data, error } = await supabase.rpc('workshop_paid_tiers')
  if (error) {
    console.warn('workshop_paid_tiers:', error.message)
    return null
  }
  return new Map((data ?? []).map((r: { service_id: string; tier: PaidTier }) => [r.service_id, r.tier]))
}

function paidTierOf(s: any, tiers: Map<string, PaidTier> | null): PaidTier {
  if (tiers) return tiers.get(s.id) ?? null
  return s.subscription_tier === 'حصري' ? 'gold' : s.subscription_tier === 'premium' ? 'featured' : null
}

export async function fetchServices(filters?: {
  category?: string
  city?: string
  tier?: string
  sortBy?: 'rating' | 'inspections' | 'newest'
}) {
  // The public directory lists approved workshops only (owners/admins can
  // otherwise see their own pending ones through RLS).
  let query = supabase
    .from('services')
    .select(`*, service_categories(name), service_images(url, "order")`)
    .eq('status', 'active')

  const sortBy = filters?.sortBy ?? 'rating'
  if (sortBy === 'rating') query = query.order('rating', { ascending: false })
  else if (sortBy === 'inspections') query = query.order('inspections_count', { ascending: false })
  else query = query.order('created_at', { ascending: false })

  if (filters?.category && filters.category !== 'الكل') {
    const { data: cats } = await supabase
      .from('service_categories').select('id').eq('name', filters.category).single()
    if (cats) query = query.eq('category_id', cats.id)
  }
  if (filters?.city && filters.city !== 'كل المدن') query = query.eq('city', filters.city)
  if (filters?.tier && filters.tier !== 'الكل') query = query.eq('subscription_tier', filters.tier)

  const [{ data, error }, tiers] = await Promise.all([query, fetchPaidTiers()])
  if (error) throw error
  return (data ?? []).map(s => ({ ...withDisplayFields(s), paid_tier: paidTierOf(s, tiers) }))
}

// Derived fields the pages read, built from the real columns.
function withDisplayFields(s: any) {
  const images = [...(s.service_images ?? [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
  return {
    ...s,
    category: s.service_categories?.name ?? '',
    images,
    image: s.logo_url || images[0]?.url || '',
    specialties: s.service_types ?? [],
  }
}

export async function fetchServiceCategories(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase.from('service_categories').select('id, name').order('name')
  if (error) throw error
  return data ?? []
}

// Photo limit for a workshop, from its plan (server function, migration 23).
export async function fetchServiceMaxImages(serviceId: string): Promise<number> {
  const { data, error } = await supabase.rpc('service_max_images', { p_service_id: serviceId })
  if (error) throw error
  return Number(data) || 1
}

// Photo limit for a new workshop: the free plan's.
export async function fetchFreePlanMaxImages(): Promise<number> {
  const { data, error } = await supabase.from('plans').select('limits').eq('code', 'ws_free').maybeSingle()
  if (error) throw error
  return Number((data?.limits as any)?.max_images) || 1
}

// Arabic message for errors from the workshop insert/update (raw text is English).
export function workshopErrorMessage(err: any): string {
  const msg = String(err?.message || '')
  if (err?.code === '23505' || msg.includes('services_user_id_key')) return 'لديك ورشة مسجلة على هذا الحساب بالفعل.'
  if (err?.code === '42501') return 'لا تملك صلاحية لهذه العملية. سجّل الدخول من جديد ثم أعد المحاولة.'
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) return 'تعذر الاتصال. تحقق من الإنترنت وأعد المحاولة.'
  return 'حدث خطأ أثناء حفظ بيانات الورشة. أعد المحاولة.'
}

export async function fetchService(id: string) {
  const [{ data, error }, tiers] = await Promise.all([
    supabase
      .from('services')
      .select(`*, service_categories(name), service_images(id, url, "order")`)
      .eq('id', id)
      .single(),
    fetchPaidTiers(),
  ])
  if (error) throw error
  return { ...withDisplayFields(data), paid_tier: paidTierOf(data, tiers) }
}

export interface InspectionWorkshop { service_id: string; service_name: string; service_city: string; service_logo: string | null }

/** One gold-plan workshop in this governorate, at random, or null (migration 47). */
export async function fetchGoldInspectionWorkshop(governorate: string): Promise<InspectionWorkshop | null> {
  const { data, error } = await supabase.rpc('pick_gold_inspection_workshop', { p_governorate: governorate })
  if (error) {
    console.warn('pick_gold_inspection_workshop:', error.message)
    return null
  }
  return (data?.[0] as InspectionWorkshop | undefined) ?? null
}

export async function fetchUserService(ownerId: string) {
  const { data, error } = await supabase
    .from('services')
    .select(`*, service_categories(name), service_images(id, url, "order")`)
    .eq('user_id', ownerId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return withDisplayFields(data)
}

export async function checkWorkshopStatus() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('services')
    .select('id, name')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) return null
  return data
}

export async function incrementServiceAnalytics(serviceId: string, colName: 'views_count' | 'whatsapp_clicks' | 'shares_count') {
  const { error } = await supabase.rpc('increment_service_stat', {
    row_id: serviceId,
    col_name: colName
  })
  if (error) console.error('Error incrementing analytics:', error)
}

export async function updateServiceStatus(id: string, status: 'active' | 'inactive') {
  const { data, error } = await supabase
    .from('services')
    .update({ status })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteService(id: string) {
  const { error } = await supabase
    .from('services')
    .delete()
    .eq('id', id)

  if (error) throw error
  return true
}

export async function insertService(serviceData: any) {
  const { data, error } = await supabase
    .from('services')
    .insert(serviceData)
    .select('id')
    .single()

  if (error) throw error
  return data
}

export async function updateService(id: string, updates: any) {
  const { data, error } = await supabase
    .from('services')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function uploadServiceImage(serviceId: string, file: File, order: number = 0) {
  if (!file) return null
  const fileExt = file.name.split('.').pop()
  const fileName = `services/${serviceId}/${crypto.randomUUID()}.${fileExt}`

  const { error: uploadError } = await supabase.storage
    .from('workshop-images')
    .upload(fileName, file)

  if (uploadError) throw uploadError

  const { data: { publicUrl } } = supabase.storage
    .from('workshop-images')
    .getPublicUrl(fileName)

  const { error: dbError, data } = await supabase
    .from('service_images')
    .insert({
      service_id: serviceId,
      url: publicUrl,
      order: order
    })
    .select()
    .single()

  if (dbError) throw dbError

  return data
}

export async function deleteServiceImage(imageId: string) {
  const { error } = await supabase
    .from('service_images')
    .delete()
    .eq('id', imageId)

  if (error) throw error
  return true
}
