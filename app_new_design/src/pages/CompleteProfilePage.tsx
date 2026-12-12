import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Phone, User, Loader2, ShieldCheck } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { setMyPhone, updateUserProfile } from '../lib/queries/index'
import { Helmet } from 'react-helmet-async'

// Only same-site paths: `next` comes from the URL.
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export default function CompleteProfilePage() {
  const { user, setUser, loading } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))

  const [name,   setName]   = useState(user?.name ?? '')
  const [phone,  setPhone]  = useState('')
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  if (loading) return <div className="min-h-[60vh] flex items-center justify-center">جاري التحميل...</div>
  if (!user) return <Navigate to="/login" state={{ from: next }} replace />
  if (user.phone) return <Navigate to={next} replace />

  async function handleSave() {
    if (!user) return
    if (!/^09\d{8}$/.test(phone.trim())) return setError('الرقم يجب أن يبدأ بـ 09 ويتكون من 10 أرقام')
    if (!name.trim()) return setError('أدخل اسمك')
    setError('')
    setSaving(true)
    try {
      const stored = await setMyPhone(phone.trim())
      if (name.trim() !== (user.name ?? '')) await updateUserProfile(user.id, { name: name.trim() })
      setUser({ ...user, phone: stored, name: name.trim() })
      navigate(next, { replace: true })
    } catch (e: any) {
      setError(e?.message ?? 'تعذّر حفظ البيانات')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'w-full h-[56px] pl-[16px] pr-[48px] bg-surface-container-lowest border border-border-light rounded-[12px] text-[17px] text-right text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all'

  return (
    <main className="min-h-[80vh] flex items-center justify-center p-md bg-surface-white">
      <Helmet>
        <title>إكمال الحساب | كارنا</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="w-full max-w-[450px]">
        <div className="text-center mb-lg">
          <h1 className="font-headline-lg text-[28px] font-bold text-on-surface mb-xs">خطوة أخيرة</h1>
          <p className="font-body-md text-[16px] text-text-muted">أضف رقم موبايلك ليتواصل معك المشترون والورشات</p>
        </div>

        <div className="bg-surface-white border border-border-light shadow-sm rounded-[16px] p-md md:p-lg flex flex-col gap-md">
          <div>
            <label htmlFor="cp-name" className="block font-label-lg text-[14px] font-bold text-on-surface mb-xs">الاسم</label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-[16px] flex items-center pointer-events-none text-text-muted"><User size={20} /></div>
              <input id="cp-name" className={inputClass} value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
            </div>
          </div>

          <div>
            <label htmlFor="cp-phone" className="block font-label-lg text-[14px] font-bold text-on-surface mb-xs">رقم الموبايل</label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-[16px] flex items-center pointer-events-none text-text-muted"><Phone size={20} /></div>
              <input
                id="cp-phone"
                type="tel"
                dir="ltr"
                inputMode="numeric"
                autoComplete="tel-national"
                className={inputClass}
                placeholder="09xxxxxxxx"
                value={phone}
                onChange={e => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                onKeyDown={e => e.key === 'Enter' && handleSave()}
                autoFocus
              />
            </div>
          </div>

          {error && (
            <div className="p-sm bg-error-container text-on-error-container rounded-[8px] font-body-sm text-[14px] flex items-center gap-xs">
              <ShieldCheck size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full h-[56px] bg-primary-container text-on-primary-container font-bold text-[18px] rounded-[12px] flex items-center justify-center gap-xs hover:brightness-95 transition-all disabled:opacity-70 active:scale-[0.98]"
          >
            {saving && <Loader2 size={20} className="animate-spin" />}
            {saving ? 'جاري الحفظ...' : 'متابعة'}
          </button>
        </div>

        <p className="text-center font-label-sm text-[12px] text-text-muted mt-lg flex items-center justify-center gap-[4px]">
          <ShieldCheck size={14} />
          رقمك محمي ولن يظهر للزوار — التواصل يتم عبر كارنا فقط
        </p>
      </div>
    </main>
  )
}
