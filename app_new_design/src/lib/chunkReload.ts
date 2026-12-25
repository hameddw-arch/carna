const KEY = 'carna-chunk-reload'
const MIN_GAP_MS = 30_000

/**
 * A tab opened before a release may ask for a page file that no longer exists.
 * The address is already the new page, so one reload fetches the current
 * release (or offline.html without a connection). A second failure within
 * MIN_GAP_MS is left to ErrorBoundary, so this can never loop.
 */
export function reloadOnMissingChunk(reload: () => void = () => window.location.reload()) {
  window.addEventListener('vite:preloadError', () => {
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0)
      if (Date.now() - last < MIN_GAP_MS) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      return // No storage, so no loop protection: do not reload.
    }
    reload()
  })
}
