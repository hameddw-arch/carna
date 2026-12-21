import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { Mail, Loader2, ShieldCheck, User, Car, Heart, MessageCircle } from 'lucide-react'
import { requestEmailOTP, verifyEmailOTP, signInWithGoogle } from '../lib/auth'
import { recordTermsConsent, setMyPhone, updateUserProfile } from '../lib/queries/index'
import { useAuth } from '../contexts/AuthContext'
import logoDark from '../assets/carna-logo.svg'
import SEO from '../components/SEO'

// One page, three steps:
//   email   → enter email, a 6-digit code is sent
//   code    → enter the code; an account that has a phone goes straight in
//   profile → new account (no phone yet): name + phone + terms
// Whether an email already has an account is learned only after the code is
// verified, so the page never reveals who is registered.
// /complete-profile renders this page too: any signed-in user without a phone
// lands on the profile step (ProtectedRoute sends them there).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_LEN = 6
const RESEND_SECONDS = 60
const STEPS = ['email', 'code', 'profile'] as const
type Step = (typeof STEPS)[number]

// Google sign-in stays off until a Google OAuth client is set up in Supabase.
// Turn it on with VITE_ENABLE_GOOGLE_LOGIN=true (Cloudflare Pages env) and rebuild.
const GOOGLE_ENABLED = import.meta.env.VITE_ENABLE_GOOGLE_LOGIN === 'true'

// Only same-site paths: `next` can come from the URL.
function safePath(raw: unknown): string {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

function GoogleIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  )
}

const inputClass =
  'w-full h-[56px] bg-surface-container-lowest border border-border-light rounded-[12px] text-[17px] text-on-surface ' +
  'focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all'

const primaryButton =
  'w-full h-[56px] bg-primary-container text-on-primary-container font-bold text-[18px] rounded-[12px] ' +
  'flex items-center justify-center gap-xs hover:brightness-95 transition-all ' +
  'disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]'

export default function Login({ mode = 'login' }: { mode?: 'login' | 'profile' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { user, setUser, loading: authLoading } = useAuth()
  const next = safePath(params.get('next') ?? (location.state as any)?.from)

  const [step,     setStep]     = useState<Step>('email')
  const [email,    setEmail]    = useState('')
  const [code,     setCode]     = useState<string[]>(Array(CODE_LEN).fill(''))
  const [name,     setName]     = useState('')
  const [phone,    setPhone]    = useState('')
  const [agreed,   setAgreed]   = useState(false)
  const [busy,     setBusy]     = useState<'' | 'email' | 'google' | 'code' | 'resend' | 'profile'>('')
  const [error,    setError]    = useState('')
  const [resendIn, setResendIn] = useState(0)
  const codeRefs = useRef<(HTMLInputElement | null)[]>([])

  // A signed-in account without a phone is always on the profile step.
  const needsProfile = !authLoading && !!user && !user.phone
  const active: Step = needsProfile ? 'profile' : step

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn(s => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  useEffect(() => {
    if (needsProfile && user?.name) setName(n => n || user.name || '')
  }, [needsProfile, user?.name])

  if (authLoading && mode === 'profile') {
    return <div className="min-h-[60vh] flex items-center justify-center">جاري التحميل...</div>
  }
  if (!authLoading && user?.phone) return <Navigate to={next} replace />
  if (mode === 'profile' && !authLoading && !user) return <Navigate to="/login" state={{ from: next }} replace />

  // ── step 1: email ───────────────────────────────────────────────────────────
  async function sendCode(isResend = false) {
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) return setError('أدخل بريداً إلكترونياً صحيحاً')
    setError('')
    setBusy(isResend ? 'resend' : 'email')
    try {
      await requestEmailOTP(value)
      setEmail(value)
      setCode(Array(CODE_LEN).fill(''))
      setStep('code')
      setResendIn(RESEND_SECONDS)
      setTimeout(() => codeRefs.current[0]?.focus(), 50)
    } catch (e: any) {
      setError(e?.message ?? 'حدث خطأ غير معروف')
    } finally {
      setBusy('')
    }
  }

  async function handleGoogle() {
    setError('')
    setBusy('google')
    try {
      await signInWithGoogle(next)
    } catch (e: any) {
      setError(e?.message ?? 'تعذّر بدء الدخول عبر Google')
      setBusy('')
    }
  }

  // ── step 2: code ────────────────────────────────────────────────────────────
  async function verify(digits: string) {
    if (digits.length !== CODE_LEN || busy) return
    setError('')
    setBusy('code')
    try {
      // setUser flips the page: with a phone it redirects to `next`,
      // without one it shows the profile step.
      setUser(await verifyEmailOTP(email, digits))
    } catch (e: any) {
      setError(e?.message ?? 'الرمز غير صحيح')
      setCode(Array(CODE_LEN).fill(''))
      setTimeout(() => codeRefs.current[0]?.focus(), 50)
    } finally {
      setBusy('')
    }
  }

  function fillCode(from: number, raw: string) {
    const digits = raw.replace(/\D/g, '')
    const nextCode = [...code]
    if (!digits) { nextCode[from] = ''; setCode(nextCode); return }
    digits.slice(0, CODE_LEN - from).split('').forEach((d, i) => { nextCode[from + i] = d })
    setCode(nextCode)
    codeRefs.current[Math.min(from + digits.length, CODE_LEN - 1)]?.focus()
    const joined = nextCode.join('')
    if (joined.length === CODE_LEN) verify(joined)
  }

  function codeKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !code[i] && i > 0) codeRefs.current[i - 1]?.focus()
    if (e.key === 'Enter') verify(code.join(''))
  }

  // ── step 3: profile ─────────────────────────────────────────────────────────
  // The field holds the 9 digits after +963; a typed leading 0 is dropped.
  async function saveProfile() {
    if (!user) return
    const digits = phone.replace(/^0/, '')
    if (!name.trim()) return setError('أدخل اسمك')
    if (!/^9\d{8}$/.test(digits)) return setError('أدخل رقم موبايل سوري صحيحاً، مثل 9xxxxxxxx')
    if (!agreed) return setError('يجب الموافقة على شروط الاستخدام وسياسة الخصوصية')
    setError('')
    setBusy('profile')
    try {
      // First, so a failed save leaves nothing half-done; a retry only adds another row.
      await recordTermsConsent(user.id)
      const stored = await setMyPhone('0' + digits)
      if (name.trim() !== (user.name ?? '')) await updateUserProfile(user.id, { name: name.trim() })
      setUser({ ...user, phone: stored, name: name.trim() })
      navigate(next, { replace: true })
    } catch (e: any) {
      setError(e?.message === 'هذا الرقم مسجّل في حساب آخر'
        ? 'هذا الرقم مسجّل في حساب آخر. إذا كان رقمك، تواصل مع الدعم.'
        : e?.message ?? 'تعذّر حفظ البيانات')
      setBusy('')
    }
  }

  const errorBox = error && (
    <div role="alert" className="p-sm bg-error-container text-on-error-container rounded-[8px] text-[14px] flex items-center gap-xs">
      <ShieldCheck size={18} className="shrink-0" />
      <span>{error}</span>
    </div>
  )

  const titles: Record<Step, [string, React.ReactNode]> = {
    email:   ['مرحباً بك في كارنا', 'سجّل دخولك أو أنشئ حساباً جديداً ببريدك الإلكتروني'],
    code:    ['أدخل رمز التحقق', <>أرسلنا رمزاً من 6 أرقام إلى <span dir="ltr" className="font-bold text-on-surface">{email}</span>{' '}
               <button type="button" onClick={() => { setStep('email'); setError('') }} className="text-verification-blue underline">تصحيح</button></>],
    profile: ['إنشاء حساب', 'خطوة أخيرة: اسمك ورقم موبايلك ليتواصل معك المشترون والورشات'],
  }

  return (
    <main className="min-h-[80vh] flex items-center justify-center p-md bg-surface-container-low">
      {mode === 'profile' ? (
        <Helmet>
          <title>إنشاء حساب | كارنا — CARNA</title>
          <meta name="robots" content="noindex" />
        </Helmet>
      ) : (
        <SEO
          title="تسجيل الدخول"
          description="سجّل دخولك إلى كارنا ببريدك الإلكتروني برمز تحقق واحد، وابدأ بتصفح ونشر إعلانات السيارات في سوريا."
          url="/login"
        />
      )}

      <div className="w-full max-w-[460px] bg-surface-white rounded-[20px] shadow-sm border border-border-light overflow-hidden">

        {/* Banner: real features only */}
        <div className="bg-primary-container text-on-primary-container px-lg py-md flex items-center justify-between gap-md">
          <ul className="flex flex-col gap-[6px] text-[15px] font-bold">
            <li className="flex items-center gap-xs"><Car size={18} className="shrink-0" /> انشر إعلان سيارتك</li>
            <li className="flex items-center gap-xs"><Heart size={18} className="shrink-0" /> احفظ السيارات المفضلة</li>
            <li className="flex items-center gap-xs"><MessageCircle size={18} className="shrink-0" /> تواصل عبر كارنا دون كشف رقمك</li>
          </ul>
          <img src={logoDark} alt="CARNA" className="h-[56px] shrink-0" />
        </div>

        <div className="p-md md:p-lg">
          {/* Progress */}
          <div className="flex gap-[6px] mb-md" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s} className={`h-[4px] flex-1 rounded-full ${i <= STEPS.indexOf(active) ? 'bg-primary-container' : 'bg-border-light'}`} />
            ))}
          </div>

          <div className="text-center mb-md">
            <h1 className="text-[26px] font-bold text-on-surface mb-xs">{titles[active][0]}</h1>
            <p className="text-[15px] text-text-muted leading-relaxed">{titles[active][1]}</p>
          </div>

          {active === 'email' && (
            <div className="flex flex-col gap-md">
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-[16px] flex items-center pointer-events-none text-text-muted">
                  <Mail size={20} />
                </div>
                <input
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  aria-label="البريد الإلكتروني"
                  className={`${inputClass} pl-[16px] pr-[48px] text-right`}
                  placeholder="أدخل بريدك الإلكتروني"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && sendCode()}
                  autoFocus
                />
              </div>

              {errorBox}

              <button onClick={() => sendCode()} disabled={!!busy} className={primaryButton}>
                {busy === 'email' && <Loader2 size={20} className="animate-spin" />}
                {busy === 'email' ? 'جاري الإرسال...' : 'متابعة'}
              </button>

              {GOOGLE_ENABLED && (
                <>
                  <div className="flex items-center gap-sm text-text-muted text-[13px]">
                    <span className="flex-1 h-px bg-border-light" />
                    أو تابع باستخدام
                    <span className="flex-1 h-px bg-border-light" />
                  </div>
                  <button
                    onClick={handleGoogle}
                    disabled={!!busy}
                    aria-label="المتابعة عبر Google"
                    className="mx-auto w-[56px] h-[56px] bg-surface-white border border-border-light rounded-[14px] shadow-sm flex items-center justify-center hover:bg-surface-container-low transition-all disabled:opacity-70"
                  >
                    {busy === 'google' ? <Loader2 size={20} className="animate-spin" /> : <GoogleIcon />}
                  </button>
                </>
              )}
            </div>
          )}

          {active === 'code' && (
            <div className="flex flex-col gap-md">
              <div dir="ltr" className="flex justify-center gap-[8px]">
                {code.map((d, i) => (
                  <input
                    key={i}
                    ref={el => { codeRefs.current[i] = el }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    aria-label={`الرقم ${i + 1} من رمز التحقق`}
                    maxLength={i === 0 ? CODE_LEN : 1}
                    className="w-[46px] h-[58px] bg-surface-container-lowest border-b-2 border-border-light focus:border-primary rounded-t-[8px] text-[26px] font-bold text-center text-on-surface focus:outline-none transition-all disabled:opacity-60"
                    value={d}
                    onChange={e => fillCode(i, e.target.value)}
                    onKeyDown={e => codeKeyDown(i, e)}
                    onFocus={e => e.target.select()}
                    disabled={busy === 'code'}
                  />
                ))}
              </div>

              <p className="text-center text-[14px] text-text-muted">
                {resendIn > 0 ? (
                  <>إعادة إرسال الرمز خلال <span dir="ltr" className="font-bold text-verification-blue">00:{String(resendIn).padStart(2, '0')}</span></>
                ) : (
                  <button type="button" onClick={() => sendCode(true)} disabled={!!busy} className="text-verification-blue font-bold underline disabled:opacity-50">
                    {busy === 'resend' ? 'جاري الإرسال...' : 'إعادة إرسال الرمز'}
                  </button>
                )}
              </p>
              <p className="text-center text-[13px] text-text-muted -mt-xs">لم تصلك الرسالة؟ تحقّق من مجلد الرسائل غير المرغوب فيها (Spam).</p>

              {errorBox}

              <button onClick={() => verify(code.join(''))} disabled={!!busy || code.join('').length !== CODE_LEN} className={primaryButton}>
                {busy === 'code' && <Loader2 size={20} className="animate-spin" />}
                {busy === 'code' ? 'جاري التحقق...' : 'تحقق'}
              </button>
            </div>
          )}

          {active === 'profile' && (
            <div className="flex flex-col gap-md">
              {user?.email && (
                <p className="text-center text-[14px] text-text-muted -mt-xs">
                  الحساب: <span dir="ltr" className="font-bold text-on-surface">{user.email}</span>
                </p>
              )}

              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-[16px] flex items-center pointer-events-none text-text-muted">
                  <User size={20} />
                </div>
                <input
                  aria-label="الاسم"
                  autoComplete="name"
                  className={`${inputClass} pl-[16px] pr-[48px]`}
                  placeholder="الاسم الكامل"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </div>

              <div dir="ltr" className="flex gap-[8px]">
                <div className="h-[56px] px-[14px] bg-surface-container-low border border-border-light rounded-[12px] flex items-center gap-[6px] text-[17px] text-on-surface shrink-0">
                  <span aria-hidden="true">🇸🇾</span> +963
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  aria-label="رقم الموبايل"
                  className={`${inputClass} px-[16px]`}
                  placeholder="9xxxxxxxx"
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  onKeyDown={e => e.key === 'Enter' && saveProfile()}
                />
              </div>

              <label className="flex items-start gap-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-[3px] w-[20px] h-[20px] rounded border-border-light accent-primary shrink-0"
                  checked={agreed}
                  onChange={e => setAgreed(e.target.checked)}
                />
                <span className="text-[14px] text-on-surface-variant leading-relaxed">
                  قرأت وأوافق على <Link to="/terms" target="_blank" className="text-verification-blue underline">شروط الاستخدام</Link>
                  {' '}و<Link to="/privacy" target="_blank" className="text-verification-blue underline">سياسة الخصوصية</Link>
                </span>
              </label>

              {errorBox}

              <button onClick={saveProfile} disabled={!!busy} className={primaryButton}>
                {busy === 'profile' && <Loader2 size={20} className="animate-spin" />}
                {busy === 'profile' ? 'جاري الحفظ...' : 'إنشاء الحساب'}
              </button>
            </div>
          )}

          <p className="text-center text-[12px] text-text-muted mt-lg flex items-center justify-center gap-[4px]">
            <ShieldCheck size={14} />
            بياناتك محمية ولا تظهر للزوار — التواصل يتم عبر كارنا
          </p>
        </div>
      </div>
    </main>
  )
}
