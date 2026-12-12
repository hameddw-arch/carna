import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Mail, ArrowLeft, Loader2, ShieldCheck } from 'lucide-react'
import { requestEmailOTP, verifyEmailOTP, signInWithGoogle } from '../lib/auth'
import { useAuth } from '../contexts/AuthContext'
import logoDark from '../assets/carna logo.svg'
import SEO from '../components/SEO'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Google sign-in stays off until a Google OAuth client is set up in Supabase.
// Turn it on with VITE_ENABLE_GOOGLE_LOGIN=true (Cloudflare Pages env) and rebuild.
const GOOGLE_ENABLED = import.meta.env.VITE_ENABLE_GOOGLE_LOGIN === 'true'

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  )
}

export default function Login() {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { setUser } = useAuth()
  const from: string = (location.state as any)?.from ?? '/'

  const [step,    setStep]    = useState<'email' | 'otp'>('email')
  const [email,   setEmail]   = useState('')
  const [otp,     setOtp]     = useState('')
  const [loading, setLoading] = useState<'' | 'email' | 'google' | 'otp'>('')
  const [error,   setError]   = useState('')
  const [agreed,  setAgreed]  = useState(false)

  async function handleGoogle() {
    if (!agreed) return setError('يجب الموافقة على الشروط أولاً')
    setError('')
    setLoading('google')
    try {
      await signInWithGoogle(from)
      // The browser is now leaving for Google; keep the spinner.
    } catch (e: any) {
      setError(e?.message ?? 'تعذّر بدء الدخول عبر Google')
      setLoading('')
    }
  }

  async function handleSendOTP() {
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) return setError('أدخل بريداً إلكترونياً صحيحاً')
    if (!agreed) return setError('يجب الموافقة على الشروط أولاً')
    setError('')
    setLoading('email')
    try {
      await requestEmailOTP(value)
      setEmail(value)
      setStep('otp')
    } catch (e: any) {
      setError(e?.message ?? 'حدث خطأ غير معروف')
    } finally {
      setLoading('')
    }
  }

  async function handleVerifyOTP() {
    if (otp.length !== 6) return setError('الرمز يجب أن يتكون من 6 أرقام')
    setError('')
    setLoading('otp')
    try {
      const user = await verifyEmailOTP(email, otp.trim())
      setUser(user)
      navigate(from, { replace: true })
    } catch (e: any) {
      setError(e.message ?? 'الرمز غير صحيح')
    } finally {
      setLoading('')
    }
  }

  const errorBox = error && (
    <div className="p-sm bg-error-container text-on-error-container rounded-[8px] font-body-sm text-[14px] flex items-center gap-xs">
      <ShieldCheck size={18} className="shrink-0" />
      <span>{error}</span>
    </div>
  )

  return (
    <main className="min-h-[80vh] flex items-center justify-center p-md bg-surface-white">
      <SEO
        title="تسجيل الدخول"
        description="سجّل دخولك إلى كارنا ببريدك الإلكتروني برمز تحقق واحد، وابدأ بتصفح ونشر إعلانات السيارات في سوريا."
        url="/login"
      />
      <div className="w-full max-w-[450px]">

        {/* Header Section */}
        <div className="text-center mb-lg">
          <img src={logoDark} alt="CARNA" className="h-[48px] mx-auto mb-md" />
          <h1 className="font-headline-lg text-[32px] font-bold text-on-surface mb-xs">
            {step === 'email' ? 'أهلاً بك في كارنا' : 'تأكيد الرمز'}
          </h1>
          <p className="font-body-md text-[16px] text-text-muted">
            {step === 'email'
              ? 'سجّل دخولك أو أنشئ حساباً جديداً بخطوة واحدة'
              : <>أرسلنا رمز التحقق إلى <span dir="ltr" className="font-bold">{email}</span></>
            }
          </p>
        </div>

        {/* Card Section */}
        <div className="bg-surface-white border border-border-light shadow-sm rounded-[16px] p-md md:p-lg">
          {step === 'email' ? (
            <div className="flex flex-col gap-md">
              <label className="flex items-start gap-sm cursor-pointer p-sm bg-surface-container-low rounded-[12px] border border-transparent hover:border-border-light transition-all">
                <input
                  type="checkbox"
                  className="mt-[4px] w-[20px] h-[20px] rounded border-border-light text-primary focus:ring-primary"
                  checked={agreed}
                  onChange={e => setAgreed(e.target.checked)}
                />
                <span className="font-body-sm text-[14px] text-on-surface-variant leading-relaxed">
                  قرأت وأوافق على <a href="#" className="text-verification-blue hover:underline">شروط الاستخدام</a> و <a href="#" className="text-verification-blue hover:underline">سياسة الخصوصية</a>
                </span>
              </label>

              {GOOGLE_ENABLED && (<>
              <button
                onClick={handleGoogle}
                disabled={!!loading}
                className="w-full h-[56px] bg-surface-white border border-border-light text-on-surface font-bold text-[17px] rounded-[12px] flex items-center justify-center gap-sm hover:bg-surface-container-low transition-all disabled:opacity-70 active:scale-[0.98]"
              >
                {loading === 'google' ? <Loader2 size={20} className="animate-spin" /> : <GoogleIcon />}
                المتابعة عبر Google
              </button>

              <div className="flex items-center gap-sm text-text-muted text-[13px]">
                <span className="flex-1 h-px bg-border-light" />
                أو بالبريد الإلكتروني
                <span className="flex-1 h-px bg-border-light" />
              </div>
              </>)}

              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-[16px] flex items-center pointer-events-none text-text-muted">
                  <Mail size={20} />
                </div>
                <input
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  aria-label="البريد الإلكتروني"
                  className="w-full h-[56px] pl-[16px] pr-[48px] bg-surface-container-lowest border border-border-light rounded-[12px] text-[17px] text-right text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="name@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSendOTP()}
                />
              </div>

              {errorBox}

              <button
                onClick={handleSendOTP}
                disabled={!!loading}
                className="w-full h-[56px] bg-primary-container text-on-primary-container font-bold text-[18px] rounded-[12px] flex items-center justify-center gap-xs hover:brightness-95 transition-all disabled:opacity-70 active:scale-[0.98]"
              >
                {loading === 'email' ? <Loader2 size={20} className="animate-spin" /> : <Mail size={20} />}
                {loading === 'email' ? 'جاري الإرسال...' : 'إرسال رمز التحقق'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-md">
              <div>
                <label className="block font-label-lg text-[14px] font-bold text-on-surface mb-xs text-center">
                  أدخل الرمز المكون من 6 أرقام
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="w-full h-[64px] bg-surface-container-lowest border border-border-light rounded-[12px] text-[32px] font-bold tracking-[0.5em] text-center text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="000000"
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={e => e.key === 'Enter' && handleVerifyOTP()}
                  autoFocus
                />
                <p className="text-center text-[13px] text-text-muted mt-xs">لم تصلك الرسالة؟ تحقّق من مجلد الرسائل غير المرغوب فيها (Spam).</p>
              </div>

              {errorBox}

              <button
                onClick={handleVerifyOTP}
                disabled={!!loading || otp.length !== 6}
                className="w-full h-[56px] bg-primary-container text-on-primary-container font-bold text-[18px] rounded-[12px] flex items-center justify-center gap-xs hover:brightness-95 transition-all disabled:opacity-70 active:scale-[0.98]"
              >
                {loading === 'otp' && <Loader2 size={20} className="animate-spin" />}
                {loading === 'otp' ? 'جاري التحقق...' : 'دخول إلى حسابي'}
              </button>

              <button
                onClick={() => { setStep('email'); setOtp(''); setError('') }}
                className="w-full h-[48px] flex items-center justify-center gap-xs text-on-surface-variant hover:text-primary hover:bg-surface-container-low rounded-[12px] transition-all"
              >
                <ArrowLeft size={18} />
                تعديل البريد الإلكتروني
              </button>
            </div>
          )}
        </div>

        {/* Footer Text */}
        <p className="text-center font-label-sm text-[12px] text-text-muted mt-lg flex items-center justify-center gap-[4px]">
          <ShieldCheck size={14} />
          بريدك محمي ولن يظهر للزوار — التواصل يتم عبر كارنا فقط
        </p>
      </div>
    </main>
  )
}
