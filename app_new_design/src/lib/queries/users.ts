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
