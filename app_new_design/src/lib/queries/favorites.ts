import { supabase } from '../supabase'

/** Listing ids the account saved, oldest first. Throws, so a failed request is never read as «no favorites». */
export async function fetchFavoritesDb(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('favorites')
    .select('listing_id')
    .eq('user_id', userId)
    .order('created_at')
  if (error) throw error
  return data.map(d => d.listing_id)
}

export async function addFavoriteDb(userId: string, listingId: string) {
  const { error } = await supabase
    .from('favorites')
    .insert({ user_id: userId, listing_id: listingId })
  // 23505: already saved (from another device), which is what was asked for.
  if (error && error.code !== '23505') throw error
}

export async function removeFavoriteDb(userId: string, listingId: string) {
  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('listing_id', listingId)
  if (error) throw error
}
