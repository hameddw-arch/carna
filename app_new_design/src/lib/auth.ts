import { supabase } from './supabase'

export interface AuthUser {
  id: string
  phone: string
  name: string | null
  email?: string | null
  avatar_url: string | null
  verified: boolean
  wallet_balance: number
  is_admin: boolean
  role?: string
  email_notifications?: boolean
  sms_notifications?: boolean
  user_metadata?: Record<string, unknown>
}

// The last profile of the signed-in account, so pages can render before the
// profile request returns. Only for display: every read and write is still
// checked by RLS and the RPCs on the server. Cleared on sign-out.
const PROFILE_KEY = 'carna:profile'

export function readCachedProfile(userId: string): AuthUser | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as AuthUser | null
    return p && p.id === userId ? p : null
  } catch {
    return null
  }
}

export function writeCachedProfile(u: AuthUser | null) {
  try {
    if (u) localStorage.setItem(PROFILE_KEY, JSON.stringify(u))
    else localStorage.removeItem(PROFILE_KEY)
  } catch { /* storage full or blocked: no cache */ }
}

/** The signed-in account id from the stored session (no network unless the token needs a refresh). */
export async function getSessionUserId(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    return session?.user.id ?? null
  } catch {
    return null
  }
}

/**
 * The signed-in account with its profile, or null when signed out.
 * `strict`: a failed profile request throws instead of returning null or the
 * bare fallback, so the caller can keep a cached profile (offline, timeouts).
 */
export async function getSession(opts: { strict?: boolean } = {}): Promise<AuthUser | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return null

    const { data: profile, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle()
    if (error && opts.strict) throw error

    if (profile) {
      return {
        ...profile,
        phone: profile.phone || session.user.phone || '',
        email: profile.email ?? session.user.email ?? null,
      } as AuthUser
    }
    
    // Fallback if profile is not created by trigger yet
    return {
      id: session.user.id,
      phone: session.user.phone || '',
      email: session.user.email ?? null,
      name: null,
      avatar_url: null,
      verified: true,
      wallet_balance: 0,
      is_admin: false
    }
  } catch (err) {
    if (opts.strict) throw err
    return null
  }
}

export async function clearSession() {
  writeCachedProfile(null)
  await supabase.auth.signOut()
}

// Supabase Auth answers in English; show the common cases in Arabic.
function authErrorMessage(message: string | undefined, fallback: string): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('rate limit') || m.includes('for security purposes'))
    return 'طلبت رموزاً كثيرة خلال وقت قصير. انتظر دقيقة ثم حاول مجدداً.'
  if (m.includes('is invalid') && m.includes('email')) return 'البريد الإلكتروني غير صالح.'
  if (m.includes('expired') || m.includes('invalid')) return 'الرمز غير صحيح أو انتهت صلاحيته.'
  if (m.includes('provider is not enabled')) return 'الدخول عبر Google غير مفعّل بعد.'
  if (m.includes('signups not allowed')) return 'إنشاء الحسابات الجديدة متوقف مؤقتاً.'
  return message || fallback
}

// Google sign-in: the browser leaves for Google and comes back to `returnPath`,
// where supabase-js reads the session from the URL and AuthContext picks it up.
export async function signInWithGoogle(returnPath: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + returnPath },
  })
  if (error) throw new Error(authErrorMessage(error.message, 'تعذّر بدء الدخول عبر Google'))
}

// Email sign-in: Supabase mails a 6-digit code ({{ .Token }} in the template).
export async function requestEmailOTP(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  })
  if (error) throw new Error(authErrorMessage(error.message, 'حدث خطأ أثناء إرسال الرمز'))
}

export async function verifyEmailOTP(email: string, code: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
  if (error) throw new Error(authErrorMessage(error.message, 'الرمز غير صحيح أو انتهت صلاحيته'))
  if (!data.session) throw new Error('لم يتم إنشاء جلسة صالحة')
  const user = await getSession()
  if (!user) throw new Error('لم يتم إنشاء جلسة صالحة')
  return user
}

// SMS sign-in. Not offered on the login page: no SMS provider reaches Syria yet
// (Twilio stopped delivering there). Kept for when an SMS hook is connected.
export async function requestOTP(phone: string): Promise<void> {
  const formattedPhone = phone.startsWith('0') ? '+963' + phone.slice(1) : phone;
  
  const { error } = await supabase.auth.signInWithOtp({
    phone: formattedPhone,
  })

  if (error) {
    throw new Error(error.message || 'حدث خطأ أثناء إرسال الرمز')
  }
}

// Verify OTP via Supabase Auth
export async function verifyOTP(phone: string, code: string): Promise<AuthUser> {
  const formattedPhone = phone.startsWith('0') ? '+963' + phone.slice(1) : phone;
  
  const { data, error } = await supabase.auth.verifyOtp({
    phone: formattedPhone,
    token: code,
    type: 'sms',
  })

  if (error) {
    console.error('OTP Verification Error:', error)
    throw new Error(error.message || 'الرمز غير صحيح أو انتهت صلاحيته')
  }
  if (!data.user || !data.session) {
    throw new Error('لم يتم إنشاء جلسة صالحة')
  }

  // Wait a small bit to allow the database trigger to create the profile row
  await new Promise(resolve => setTimeout(resolve, 500));

  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', data.user.id)
    .single()
    
  if (profile) {
    return { ...profile, phone: formattedPhone } as AuthUser
  }
  
  // Fallback
  return {
    id: data.user.id,
    phone: formattedPhone,
    name: null,
    avatar_url: null,
    verified: true,
    wallet_balance: 0,
    is_admin: false
  }
}

export async function updateProfile(userId: string, name: string): Promise<void> {
  const { error } = await supabase
    .from('users')
    .update({ name })
    .eq('id', userId)

  if (error) throw error
}
