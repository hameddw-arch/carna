import { supabase } from '../supabase'

// Get popular listings by view count
export async function fetchPopularListings(limit = 10) {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select('id, title, make, model, price, price_currency, views, created_at, listing_images(url)')
      .eq('status', 'active')
      .order('views', { ascending: false })
      .limit(limit)

    if (error) throw error

    return (data ?? []).map(listing => ({
      ...listing,
      image: listing.listing_images?.[0]?.url || null,
    }))
  } catch (error) {
    console.error('Error fetching popular listings:', error)
    return []
  }
}

// Get search analytics - most searched terms
export async function fetchSearchAnalytics(limit = 10) {
  try {
    // Admin only, aggregated on the server (19_search_filter_events.sql)
    const { data, error } = await supabase.rpc('search_term_counts', { p_limit: limit })

    if (error) throw error
    return data ?? []
  } catch (error) {
    console.error('Error fetching search analytics:', error)
    return []
  }
}

// Get page view analytics
export async function fetchPageViewAnalytics() {
  try {
    // Admin only, aggregated on the server (17_page_view_events.sql)
    const { data, error } = await supabase.rpc('page_view_counts', { p_limit: 50 })

    if (error) throw error
    return data ?? []
  } catch (error) {
    console.error('Error fetching page view analytics:', error)
    return []
  }
}

// Record search event: one insert-only row per search (19_search_filter_events.sql).
// Analytics must never break a page, so failures are swallowed.
export async function recordSearchEvent(searchTerm: string, resultsCount: number) {
  const term = searchTerm.trim().slice(0, 200)
  if (!term) return
  try {
    const { error } = await supabase
      .from('search_events')
      .insert({
        search_term: term,
        results_count: Number.isFinite(resultsCount) ? Math.max(0, Math.round(resultsCount)) : null,
      })
    if (error) console.debug('search not recorded:', error.message)
  } catch {
    // ignore
  }
}

// Record page view event: one insert-only row per view (17_page_view_events.sql).
// Analytics must never break a page, so failures are swallowed.
export async function recordPageViewEvent(pagePath: string) {
  if (!pagePath.startsWith('/')) return
  try {
    const { error } = await supabase
      .from('page_view_events')
      .insert({ page_path: pagePath.slice(0, 300) })
    if (error) console.debug('page view not recorded:', error.message)
  } catch {
    // ignore
  }
}

// Get listing analytics - view trends
export async function fetchListingViewStats(listingId: string) {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select('id, title, views, created_at')
      .eq('id', listingId)
      .single()

    if (error) throw error
    return data
  } catch (error) {
    console.error('Error fetching listing view stats:', error)
    return null
  }
}

// Get filter usage analytics
export async function fetchFilterUsageAnalytics() {
  try {
    // Admin only, aggregated on the server (19_search_filter_events.sql)
    const { data, error } = await supabase.rpc('filter_usage_counts', { p_limit: 20 })

    if (error) throw error
    return data ?? []
  } catch (error) {
    console.error('Error fetching filter usage analytics:', error)
    return []
  }
}

// Record filter event: one insert-only row per applied filter (19_search_filter_events.sql).
// Analytics must never break a page, so failures are swallowed.
export async function recordFilterEvent(filterType: string, filterValue: string) {
  const type = filterType.trim().slice(0, 50)
  const value = filterValue.trim().slice(0, 200)
  if (!type || !value) return
  try {
    const { error } = await supabase
      .from('filter_events')
      .insert({ filter_type: type, filter_value: value })
    if (error) console.debug('filter not recorded:', error.message)
  } catch {
    // ignore
  }
}

// Get user engagement metrics
export async function fetchUserEngagementMetrics() {
  try {
    const { data: totalUsers, error: usersError } = await supabase
      .from('users')
      .select('id', { count: 'exact' })

    const { data: activeListings, error: listingsError } = await supabase
      .from('listings')
      .select('id', { count: 'exact' })
      .eq('status', 'active')

    const { data: totalViews } = await supabase
      .from('listings')
      .select('views')

    if (usersError) throw usersError
    if (listingsError) throw listingsError

    const totalViewCount = (totalViews ?? []).reduce((sum, l) => sum + (l.views || 0), 0)
    const avgViewsPerListing = (activeListings?.length ?? 0) > 0
      ? Math.round(totalViewCount / (activeListings?.length ?? 1))
      : 0

    return {
      totalUsers: totalUsers?.length ?? 0,
      activeListings: activeListings?.length ?? 0,
      totalViews: totalViewCount,
      avgViewsPerListing
    }
  } catch (error) {
    console.error('Error fetching engagement metrics:', error)
    return {
      totalUsers: 0,
      activeListings: 0,
      totalViews: 0,
      avgViewsPerListing: 0
    }
  }
}
