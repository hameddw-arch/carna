import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import type { ReactNode } from 'react'
import { getSession, getSessionUserId, clearSession, readCachedProfile, writeCachedProfile } from '../lib/auth'
import { disableWebPush } from '../lib/push'
import type { AuthUser } from '../lib/auth'
import { supabase } from '../lib/supabase'

interface AuthContextType {
  user: AuthUser | null
  setUser: (u: AuthUser | null) => void
  logout: () => Promise<void>
  loading: boolean
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  setUser: () => {},
  logout: async () => {},
  loading: true,
})

// Same account, same profile: keep the old object so effects that depend on
// `user` don't run again (they used to load every page twice).
function sameUser(a: AuthUser | null, b: AuthUser | null) {
  return a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const userIdRef = useRef<string | null>(null)

  const applyUser = useCallback((u: AuthUser | null) => {
    userIdRef.current = u?.id ?? null
    writeCachedProfile(u)
    setUserState(prev => (sameUser(prev, u) ? prev : u))
  }, [])

  useEffect(() => {
    let alive = true
    async function loadUser() {
      // Render at once from the cached profile when the stored session matches;
      // the fresh profile replaces it a moment later if anything changed.
      const id = await getSessionUserId()
      const cached = id ? readCachedProfile(id) : null
      if (cached && alive) {
        userIdRef.current = id
        setUserState(cached)
        setLoading(false)
      }
      try {
        const fresh = await getSession({ strict: !!cached })
        if (!alive) return
        applyUser(fresh)
      } catch {
        // Network trouble: keep showing the cached profile.
      }
      if (alive) setLoading(false)
    }

    const initial = loadUser()

    // The callback runs while supabase-js holds its auth lock: awaiting another
    // supabase call here deadlocks (getSession never resolves). Defer the reload.
    // Supabase also fires SIGNED_IN when it restores a stored session and
    // TOKEN_REFRESHED every hour: the profile is the same, so skip those.
    // The restore-time SIGNED_IN comes before loadUser has the account id, so decide after it.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'USER_UPDATED' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
         setTimeout(() => {
           initial.then(() => {
             const sameAccount = !!session && session.user.id === userIdRef.current
             if (alive && (event === 'USER_UPDATED' || !sameAccount)) getSession().then(u => { if (alive) applyUser(u) })
           })
         }, 0)
      } else if (event === 'SIGNED_OUT') {
         applyUser(null)
      }
    })

    return () => {
      alive = false
      subscription.unsubscribe()
    }
  }, [applyUser])

  function setUser(u: AuthUser | null) {
    applyUser(u)
  }

  async function logout() {
    await disableWebPush() // P2-08: no more pushes for this account on this browser
    await clearSession()
    applyUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, logout, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
