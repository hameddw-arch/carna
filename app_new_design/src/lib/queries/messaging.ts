import { supabase } from '../supabase'
import { PLACEHOLDER } from './utils'

export const MESSAGE_MAX_LENGTH = 2000

export interface ChatUser {
  id: string
  name: string | null
  avatar_url: string | null
}

// The other party's row in users is private (RLS); names come from public_profiles.
async function fetchProfiles(ids: string[]): Promise<Map<string, ChatUser>> {
  const map = new Map<string, ChatUser>()
  if (ids.length === 0) return map
  const { data } = await supabase.from('public_profiles').select('id, name, avatar_url').in('id', ids)
  for (const p of (data ?? []) as ChatUser[]) map.set(p.id, p)
  return map
}

export async function fetchUserChats(userId: string) {
  const { data, error } = await supabase
    .from('chats')
    .select(`
      id, listing_id, buyer_id, seller_id, updated_at,
      listing:listings (id, title, listing_images(url)),
      messages (content, is_read, created_at, sender_id)
    `)
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order('updated_at', { ascending: false })

  if (error) throw error

  const rows = (data || []) as any[]
  const otherIds = [...new Set(rows.map(c => (c.buyer_id === userId ? c.seller_id : c.buyer_id)).filter(Boolean))]
  const profiles = await fetchProfiles(otherIds)

  return rows.map(chat => {
    const sortedMessages = (chat.messages ?? []).slice().sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    const otherId = chat.buyer_id === userId ? chat.seller_id : chat.buyer_id
    return {
      id: chat.id,
      listing_id: chat.listing_id,
      // listing hidden by RLS (sold / paused / deleted) → the chat stays readable
      listing_available: !!chat.listing,
      listing_title: chat.listing?.title || 'إعلان غير متاح',
      listing_image: chat.listing?.listing_images?.[0]?.url || PLACEHOLDER,
      is_seller: chat.seller_id === userId,
      other_user: profiles.get(otherId) ?? null,
      latest_message: sortedMessages[0] || null,
      unread_count: sortedMessages.filter((m: any) => !m.is_read && m.sender_id !== userId).length,
      updated_at: chat.updated_at,
    }
  })
}

export async function fetchChatMessages(chatId: string) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return data
}

export async function sendMessage(chatId: string, senderId: string, content: string) {
  const { data, error } = await supabase
    .from('messages')
    .insert({ chat_id: chatId, sender_id: senderId, content })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function markChatAsRead(chatId: string, userId: string) {
  const { error } = await supabase
    .from('messages')
    .update({ is_read: true })
    .eq('chat_id', chatId)
    .neq('sender_id', userId)
    .eq('is_read', false)

  if (error) throw error
  // the server sends one unread 'message' notification per chat; reading the chat clears it
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('type', 'message')
    .eq('payload->>chatId', chatId)
    .is('read_at', null)
  return true
}

// Server-side: seller comes from the listing, listing must be active (25_messaging_integrity.sql)
export async function startListingChat(listingId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_listing_chat', { p_listing_id: listingId })
  if (error) throw error
  return data as string
}

const CHAT_ERRORS: Record<string, string> = {
  own_listing: 'هذا إعلانك، لا يمكنك مراسلة نفسك.',
  listing_not_active: 'هذا الإعلان غير متاح للمراسلة حالياً.',
  listing_not_found: 'الإعلان غير موجود.',
  not_allowed: 'حسابك غير مفعّل للمراسلة.',
  EMPTY_MESSAGE: 'لا يمكن إرسال رسالة فارغة.',
  MESSAGE_TOO_LONG: `الرسالة أطول من ${MESSAGE_MAX_LENGTH} حرف.`,
}

export function chatErrorMessage(err: unknown): string {
  const msg = (err as { message?: string })?.message ?? ''
  for (const key of Object.keys(CHAT_ERRORS)) if (msg.includes(key)) return CHAT_ERRORS[key]
  return 'تعذّر إتمام العملية، حاول مرة أخرى.'
}
