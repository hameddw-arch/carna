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

export async function getSession(): Promise<AuthUser | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return null

    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', session.user.id)
      .single()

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
  } catch {
    return null
  }
}

export async function clearSession() {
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

  const { data: profile, error: profileErr } = await supabase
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
