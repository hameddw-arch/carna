import { useState, useEffect } from 'react'
import { X, Download, Share } from 'lucide-react'
import logoLight from '../assets/carna-logo-white.svg'
import { iosNeedsInstall } from '../lib/push'

// P1-13: show from the second visit only, and not again for 30 days after
// the user closes it. A "visit" is a new browser session (sessionStorage).
const VISITS_KEY = 'pwa-visits'
const DISMISSED_KEY = 'pwa-dismissed-at'
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

function countVisit(): number {
  try {
    let visits = Number(localStorage.getItem(VISITS_KEY)) || 0
    if (!sessionStorage.getItem(VISITS_KEY)) {
      visits += 1
      localStorage.setItem(VISITS_KEY, String(visits))
      sessionStorage.setItem(VISITS_KEY, '1')
    }
    return visits
  } catch {
    return 0
  }
}

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY))
    return !!at && Date.now() - at < SNOOZE_MS
  } catch {
    return false
  }
}

export default function InstallPrompt() {
  const [prompt, setPrompt] = useState<any>(null)
  const [shown,  setShown]  = useState(false)
  const [closed, setClosed] = useState(false)
  // Safari on iPhone never fires beforeinstallprompt: adding to the Home Screen is manual
  // (Share, then «إضافة إلى الشاشة الرئيسية»), and only then does iOS allow notifications.
  const [ios] = useState(iosNeedsInstall)

  useEffect(() => {
    // Don't show if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) return
    if (countVisit() < 2 || recentlyDismissed()) return
    if (ios) {
      const t = setTimeout(() => setShown(true), 3000)
      return () => clearTimeout(t)
    }

    const handler = (e: Event) => {
      e.preventDefault()
      setPrompt(e)
      setTimeout(() => setShown(true), 3000) // show after 3s
    }
    window.addEventListener('beforeinstallprompt', handler as any)
    return () => window.removeEventListener('beforeinstallprompt', handler as any)
  }, [ios])

  async function install() {
    if (!prompt) return
    prompt.prompt()
    const { outcome } = await prompt.userChoice
    if (outcome === 'accepted') setClosed(true)
    else dismiss() // declining the browser dialog counts as closing
  }

  function dismiss() {
    try { localStorage.setItem(DISMISSED_KEY, String(Date.now())) } catch { /* private mode */ }
    setClosed(true)
  }

  // P1-08: lets the floating sell button move above this banner.
  useEffect(() => {
    if (!shown || closed) return
    document.body.classList.add('has-install-prompt')
    return () => document.body.classList.remove('has-install-prompt')
  }, [shown, closed])

  if (!shown || closed) return null

  return (
    <div role={ios ? 'note' : undefined} data-testid="install-prompt" className="install-prompt" style={{
      position: 'fixed', bottom: 20, right: 20, left: 20,
      maxWidth: 400, margin: '0 auto',
      background: '#1A1C1C', color: '#fff',
      borderRadius: 16, padding: '16px 18px',
      border: '2px solid #FFB800',
      boxShadow: '0 8px 32px rgba(0,0,0,.4)',
      display: 'flex', alignItems: 'center', gap: 14,
      zIndex: 999,
      animation: 'fadeUp .3s ease both',
    }}>
      <img src={logoLight} alt="CARNA" style={{ width: 40, height: 40, flexShrink: 0 }}/>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>أضف كارنا للشاشة</div>
        {ios ? (
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.8)', lineHeight: 1.6 }}>
            اضغط زر المشاركة <Share size={13} aria-label="المشاركة" style={{ display: 'inline', verticalAlign: '-2px' }}/> ثم «إضافة إلى الشاشة الرئيسية». بعدها تصلك الإشعارات.
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.7)' }}>وصول سريع من الشاشة الرئيسية</div>
        )}
      </div>
      {!ios && <button onClick={install} className="hover:opacity-90" style={{
        background: '#FFB800',
        color: '#000',
        border: 'none',
        borderRadius: 8,
        padding: '8px 12px',
        cursor: 'pointer',
        fontWeight: 600,
        fontSize: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
        transition: 'all 0.2s'
      }}>
        <Download size={13}/> تثبيت
      </button>}
      <button onClick={dismiss} aria-label="إغلاق" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.6)', padding: 4, flexShrink: 0, transition: 'color 0.2s' }}>
        <X size={16}/>
      </button>
    </div>
  )
}
