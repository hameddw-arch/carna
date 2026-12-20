import { supabase } from '../supabase'

// P2-07: «أعلن معنا». Visitors only call submit_ad_inquiry (validation and flood
// limits on the server, migration 35); admins read the table and change status.

export type AdInquiryStatus = 'new' | 'contacted' | 'closed'

export interface AdInquiry {
  id: string
  name: string
  phone: string
  business: string | null
  ad_type: string | null
  message: string
  status: AdInquiryStatus
  admin_note: string | null
  created_at: string
  handled_at: string | null
}

export class AdInquiryError extends Error {}

export async function submitAdInquiry(input: { name: string; phone: string; business?: string; adType?: string; message: string }): Promise<string> {
  const { data, error } = await supabase.rpc('submit_ad_inquiry', {
    p_name: input.name,
    p_phone: input.phone,
    p_business: input.business ?? null,
    p_ad_type: input.adType ?? null,
    p_message: input.message,
  })
  if (error) throw new AdInquiryError(error.message)
  return data as string
}

/** Admin only (RLS): newest first. `status` null = all. */
export async function fetchAdInquiries(status: AdInquiryStatus | null, limit = 100): Promise<AdInquiry[]> {
  let q = supabase
    .from('ad_inquiries')
    .select('id, name, phone, business, ad_type, message, status, admin_note, created_at, handled_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (status) q = q.eq('status', status)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as AdInquiry[]
}

export async function countNewAdInquiries(): Promise<number> {
  const { count, error } = await supabase.from('ad_inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new')
  if (error) throw error
  return count ?? 0
}

export async function updateAdInquiry(id: string, status: AdInquiryStatus, note: string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_ad_inquiry', { p_id: id, p_status: status, p_note: note })
  if (error) throw error
}
