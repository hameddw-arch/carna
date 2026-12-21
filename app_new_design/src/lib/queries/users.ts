import { supabase } from '../supabase'

// Only these columns are client-writable (column-level GRANT in migration 14).
const EDITABLE_PROFILE_FIELDS = ['name', 'avatar_url'] as const
type EditableProfile = Partial<Record<(typeof EDITABLE_PROFILE_FIELDS)[number], string | null>>

export async function updateUserProfile(userId: string, updates: Record<string, unknown>) {
  const safe: EditableProfile = {}
  for (const key of EDITABLE_PROFILE_FIELDS) {
    if (key in updates) safe[key] = (updates[key] as string | null) ?? null
  }

  const { data, error } = await supabase
    .from('users')
    .update(safe)
    .eq('id', userId)
    .select()
    .single()

  if (error) throw error
  return data
}

// Soft-deactivate the signed-in user's account (server-side RPC).
export async function deactivateMyAccount() {
  const { error } = await supabase.rpc('deactivate_my_account')
  if (error) throw error
}

// Set the signed-in user's contact phone (server-side RPC, migration 21).
// Returns the stored form, 9639xxxxxxxx.
export async function setMyPhone(phone: string): Promise<string> {
  const { data, error } = await supabase.rpc('set_my_phone', { p_phone: phone })
  if (error) {
    const m = error.message ?? ''
    if (m.includes('invalid_phone')) throw new Error('الرقم يجب أن يبدأ بـ 09 ويتكون من 10 أرقام')
    if (m.includes('phone_taken')) throw new Error('هذا الرقم مسجّل في حساب آخر')
    if (m.includes('account_inactive')) throw new Error('هذا الحساب موقوف')
    throw new Error(m || 'تعذّر حفظ الرقم')
  }
  return data as string
}

// Record that the signed-in user accepted the terms and privacy policy
// (legal_agreements, insert-own policy from migration 14). The version names
// the texts accepted: each page's last save from the admin panel, or
// "default" while the built-in text is shown. A failure throws so sign-up
// stops before anything else is saved.
export async function recordTermsConsent(userId: string): Promise<void> {
  const { data } = await supabase
    .from('system_settings')
    .select('key, updated_at')
    .in('key', ['page_terms', 'page_privacy'])
  const at = (k: string) => (data ?? []).find(r => r.key === k)?.updated_at ?? 'default'
  const version = `terms:${at('page_terms')};privacy:${at('page_privacy')}`
  const { error } = await supabase.from('legal_agreements').insert({ user_id: userId, version })
  if (error) throw new Error('تعذّر حفظ موافقتك على الشروط، حاول مرة أخرى')
}

export { toLocalPhone } from '../phone'
