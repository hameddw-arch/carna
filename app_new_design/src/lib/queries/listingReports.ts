import { supabase } from '../supabase'

// «تبليغ عن الإعلان» (migration 44). Users only call submit_listing_report: the
// server checks the reason, refuses one's own or a hidden listing and limits how
// often an account reports. Admins read every report and close it.

export type ReportReason = 'sold' | 'wrong_info' | 'wrong_price' | 'fake' | 'scam' | 'offensive' | 'other'
export type ReportStatus = 'open' | 'resolved' | 'dismissed'

export const REPORT_REASONS: { v: ReportReason; l: string }[] = [
  { v: 'sold', l: 'السيارة بيعت' },
  { v: 'wrong_info', l: 'معلومات أو صور غير صحيحة' },
  { v: 'wrong_price', l: 'السعر غير حقيقي' },
  { v: 'fake', l: 'إعلان وهمي أو مكرر' },
  { v: 'scam', l: 'احتيال أو طلب دفع مسبق' },
  { v: 'offensive', l: 'محتوى مسيء' },
  { v: 'other', l: 'سبب آخر' },
]

export const reasonLabel = (r: string) => REPORT_REASONS.find(x => x.v === r)?.l ?? r

export interface ListingReport {
  id: string
  listing_id: string
  reason: ReportReason
  details: string | null
  status: ReportStatus
  admin_note: string | null
  created_at: string
  handled_at: string | null
  listings: { id: string; title: string | null; make: string | null; model: string | null; status: string; user_id: string } | null
}

const MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: 'سجّل الدخول لإرسال البلاغ.',
  INVALID_REASON: 'اختر سبب البلاغ.',
  INVALID_DETAILS: 'اكتب التفاصيل (حتى 500 حرف).',
  NOT_FOUND: 'هذا الإعلان لم يعد معروضاً.',
  OWN_LISTING: 'لا يمكنك التبليغ عن إعلانك.',
  TOO_MANY: 'أرسلت بلاغات كثيرة اليوم. حاول غداً.',
}

/** Arabic message for a failed submit_listing_report call. */
export function reportErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  const code = Object.keys(MESSAGES).find(k => msg.includes(k))
  return code ? MESSAGES[code] : 'تعذّر إرسال البلاغ. حاول مرة أخرى.'
}

export async function submitListingReport(listingId: string, reason: ReportReason, details: string): Promise<string> {
  const { data, error } = await supabase.rpc('submit_listing_report', {
    p_listing_id: listingId, p_reason: reason, p_details: details || null,
  })
  if (error) throw new Error(error.message)
  return data as string
}

/** Admin only (RLS): newest first. `status` null = all. */
export async function fetchListingReports(status: ReportStatus | null, limit = 100): Promise<ListingReport[]> {
  let q = supabase
    .from('listing_reports')
    .select('id, listing_id, reason, details, status, admin_note, created_at, handled_at, listings(id, title, make, model, status, user_id)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (status) q = q.eq('status', status)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as unknown as ListingReport[]
}

export async function countOpenListingReports(): Promise<number> {
  const { count, error } = await supabase.from('listing_reports').select('id', { count: 'exact', head: true }).eq('status', 'open')
  if (error) throw error
  return count ?? 0
}

export async function closeListingReport(id: string, status: 'resolved' | 'dismissed', note: string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_listing_report', { p_id: id, p_status: status, p_note: note })
  if (error) throw error
}
