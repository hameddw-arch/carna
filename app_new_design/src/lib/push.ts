// Browser notifications.
// - Web Push (P2-08, migration 42): the browser's push subscription is saved for the
//   signed-in user; the carna-api Worker sends each new notification to it every minute,
//   so it arrives even when the site is closed. The service worker shows it (push-sw.js).
// - showBrowserNotification: the in-tab Notification API, kept as a helper.
import { supabase } from './supabase'

/** Public half of the VAPID key pair; the private half is a Worker secret only. */
export const VAPID_PUBLIC_KEY =
  'BHnkfsFoVxw1Mdg6wzjm9EzsfoBPCaXKsc6dPQ56-Q5f8fgl6y-msjeIaV4tU4so1X3MC_tZEKCkeTA8zlnWiDg'

/** iPhone / iPad, including iPadOS that reports itself as a Mac. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** Opened from the Home Screen icon rather than a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** iOS sends web notifications only to a site added to the Home Screen (iOS 16.4+). */
export function iosNeedsInstall(): boolean {
  return isIOS() && !isStandalone()
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function webPushSupported(): boolean {
  return pushSupported() && 'serviceWorker' in navigator && 'PushManager' in window
}

export function pushPermission(): NotificationPermission {
  return pushSupported() ? Notification.permission : 'denied'
}

/** Asks for permission (needs a user gesture) and, when granted, turns on Web Push. */
export async function requestPushPermission(): Promise<boolean> {
  if (!pushSupported()) return false
  if (Notification.permission === 'denied') return false
  if (Notification.permission !== 'granted') {
    try {
      if ((await Notification.requestPermission()) !== 'granted') return false
    } catch {
      return false
    }
  }
  void enableWebPush()
  return true
}

function urlB64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToUrlB64(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  let s = ''
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!webPushSupported()) return null
  // No service worker in dev (vite-plugin-pwa builds it only for production).
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>(resolve => setTimeout(() => resolve(null), 5000)),
  ])
  return reg
}

/**
 * Subscribes this browser (or reuses its subscription) and saves it for the signed-in
 * user. Safe to call often: the server upserts by endpoint. Returns true when active.
 */
export async function enableWebPush(): Promise<boolean> {
  try {
    if (pushPermission() !== 'granted') return false
    const reg = await registration()
    if (!reg) return false
    let sub = await reg.pushManager.getSubscription()
    const wanted = bytesToUrlB64(urlB64ToBytes(VAPID_PUBLIC_KEY).buffer)
    const current = sub?.options.applicationServerKey ? bytesToUrlB64(sub.options.applicationServerKey) : wanted
    if (sub && current !== wanted) { await sub.unsubscribe(); sub = null }
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(VAPID_PUBLIC_KEY) })
    }
    const { error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: bytesToUrlB64(sub.getKey('p256dh')),
      p_auth: bytesToUrlB64(sub.getKey('auth')),
    })
    return !error
  } catch {
    return false
  }
}

/** On sign-out: stop pushes for this account on this browser. */
export async function disableWebPush(): Promise<void> {
  try {
    if (!webPushSupported()) return
    // getRegistration answers at once (no waiting for a worker that may not exist).
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return
    await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint })
    await sub.unsubscribe()
  } catch { /* ignore */ }
}

export function showBrowserNotification(title: string, body: string, url?: string) {
  if (!pushSupported() || Notification.permission !== 'granted') return
  // لا تُظهر إشعاراً إن كان التبويب مرئياً ونشطاً
  if (document.visibilityState === 'visible' && document.hasFocus()) return
  try {
    const n = new Notification(title, { body, icon: '/icons/icon-192.png', tag: url ?? title })
    n.onclick = () => {
      window.focus()
      if (url) window.location.href = url
      n.close()
    }
  } catch { /* ignore */ }
}
