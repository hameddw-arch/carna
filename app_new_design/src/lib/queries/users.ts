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

// 9639xxxxxxxx → 09xxxxxxxx for display and editing; anything else unchanged.
export function toLocalPhone(phone: string | null | undefined): string {
  if (!phone) return ''
  const d = phone.replace(/\D/g, '')
  return /^9639\d{8}$/.test(d) ? '0' + d.slice(3) : phone
}
