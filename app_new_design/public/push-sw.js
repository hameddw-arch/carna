// P2-08: Web Push in the service worker (imported by the Workbox-generated sw.js).
// The carna-api Worker sends {title, body, url, tag}, encrypted for this browser.
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { body: event.data && event.data.text() } }
  const title = data.title || 'كارنا'
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'لديك إشعار جديد من كارنا',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: data.tag || undefined,
    data: { url: data.url || '/dashboard' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data && event.notification.data.url) || '/'
  const target = new URL(path, self.location.origin)
  // Only open pages of this site.
  if (target.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && 'focus' in w) {
        await w.focus()
        if ('navigate' in w) await w.navigate(target.href)
        return
      }
    }
    await self.clients.openWindow(target.href)
  })())
})
