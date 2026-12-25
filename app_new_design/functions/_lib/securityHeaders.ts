// public/_headers is not applied to responses made by Pages Functions, so the
// car, workshop and rental pages get the same headers here. Keep both in step.
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=15552000',
}

export async function withSecurityHeaders(context: { next: () => Promise<Response> }): Promise<Response> {
  const res = await context.next()
  const out = new Response(res.body, res)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value)
  return out
}
