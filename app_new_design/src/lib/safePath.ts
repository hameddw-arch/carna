/**
 * An internal path to return to after sign-in, or '/' for anything else.
 * Browsers read «/\evil.com» and «/<tab>/evil.com» as another site, so backslashes
 * and control characters are refused, and the result must stay on this origin.
 */
export function safePath(raw: unknown): string {
  // eslint-disable-next-line no-control-regex
  if (typeof raw !== 'string' || !raw.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(raw)) return '/'
  const base = 'https://carna.invalid'
  try {
    const url = new URL(raw, base)
    if (url.origin !== base) return '/'
    const path = url.pathname + url.search + url.hash
    // «/x/..//evil.com» is normalised to «//evil.com»
    return path.startsWith('//') ? '/' : path
  } catch {
    return '/'
  }
}
