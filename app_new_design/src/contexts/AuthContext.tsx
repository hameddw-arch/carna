import { createContext, useContext, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import { getSession, clearSession } from '../lib/auth'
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadUser() {
      const sessionUser = await getSession()
      setUserState(sessionUser)
      setLoading(false)
    }
    
    loadUser()

    // The callback runs while supabase-js holds its auth lock: awaiting another
    // supabase call here deadlocks (getSession never resolves). Defer the reload.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
         setTimeout(() => { getSession().then(setUserState) }, 0)
      } else if (event === 'SIGNED_OUT') {
         setUserState(null)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  function setUser(u: AuthUser | null) {
    setUserState(u)
  }

  async function logout() {
    await disableWebPush() // P2-08: no more pushes for this account on this browser
    await clearSession()
    setUserState(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, logout, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
