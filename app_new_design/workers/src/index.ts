import { randomUUID } from 'node:crypto'
import { dispatchPushes } from './push'

// Minimal Workers runtime types (no @cloudflare/workers-types dependency).
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}
interface WorkerCache {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
}
declare const caches: { default: WorkerCache }
/** Cloudflare Images binding (P1-14); only the calls used here. */
interface ImagesBinding {
  input(stream: ReadableStream): {
    transform(o: { width: number; fit: 'scale-down' }): {
      output(o: { format: 'image/webp'; quality: number }): Promise<{ response(): Response }>
    }
  }
}

export interface Env {
  R2_BUCKET: any
  /**
   * P2-05: wallet top-up receipts. A bucket with NO public domain: receipts are
   * read only through GET /receipt (owner or admin). Without it, receipt
   * uploads are refused (503) rather than stored in the public bucket.
   */
  RECEIPTS_BUCKET?: any
  R2_ACCOUNT_ID: string
  R2_PUBLIC_URL: string
  /** Optional: without it uploads keep only the original file. */
  IMAGES?: ImagesBinding
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  /** P2-08 Web Push (migration 42): VAPID private key as JWK JSON. Secret. */
  VAPID_PRIVATE_JWK?: string
  /** P2-08 Web Push: key that unlocks push_claim_batch / push_report. Secret. */
  PUSH_DISPATCH_KEY?: string
  /** Optional comma-separated extra origins (e.g. http://localhost:5173 for dev). */
  ALLOWED_ORIGINS?: string
}

interface UploadResponse {
  success: boolean
  url?: string
  key?: string
  error?: string
}

interface Caller {
  id: string
  isAdmin: boolean
}

// Extension is derived from the MIME type, never from the file name. GIF is not allowed.
const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_SIZE = 10 * 1024 * 1024
const RATE_LIMIT_PER_HOUR = 60
const ALLOWED_PREFIXES = ['listings', 'services']
// P3-02: rental office licences share the private bucket and its owner-or-admin rule.
const PRIVATE_TYPES = ['receipts', 'licenses']
const RECEIPT_KEY = /^(?:receipts|licenses)\/([0-9a-f-]{36})\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp)$/

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const headers = corsHeaders(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers, status: 204 })
    }

    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ status: 'ok' }, 200, headers)
    }

    const isUpload = request.method === 'POST' && url.pathname === '/upload'
    const isDelete = request.method === 'DELETE' && url.pathname === '/delete'
    const isReceipt = request.method === 'GET' && url.pathname === '/receipt'
    if (!isUpload && !isDelete && !isReceipt) {
      return json({ error: 'Not found' }, 404, headers)
    }

    const caller = await authenticate(request, env)
    if (!caller) {
      return json({ success: false, error: 'Unauthorized' }, 401, headers)
    }

    if (isReceipt) return handleReceiptGet(url, env, headers, caller)
    if (isUpload) return handleImageUpload(request, env, ctx, headers, caller)
    return handleImageDelete(request, env, headers, caller)
  },

  // P2-08: every minute (cron in wrangler.toml) send queued Web Push notifications.
  async scheduled(_controller: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(dispatchPushes(env).then(r => {
      if (r.claimed) console.log(`push: ${r.claimed} claimed, ${r.sent} sent, ${r.gone} gone, ${r.failed} failed`)
    }))
  },
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const allowed = ['https://carna.online', 'https://www.carna.online',
    ...(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)]
  const origin = request.headers.get('Origin') || ''
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  }
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

/**
 * Verifies the Supabase access token with Supabase Auth, then reads the caller's
 * own row (RLS: users_select_own_or_admin) for admin / banned / deactivated state.
 */
async function authenticate(request: Request, env: Env): Promise<Caller | null> {
  const auth = request.headers.get('Authorization') || ''
  const match = auth.match(/^Bearer\s+(.+)$/i)
  if (!match || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null
  const token = match[1]

  const authHeaders = { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: authHeaders })
  if (!userRes.ok) return null
  const user = (await userRes.json()) as { id?: string }
  if (!user.id) return null

  const profileRes = await fetch(
    `${env.SUPABASE_URL}/rest/v1/users?id=eq.${encodeURIComponent(user.id)}&select=is_admin,is_banned,deactivated_at`,
    { headers: authHeaders }
  )
  if (!profileRes.ok) return null
  const rows = (await profileRes.json()) as { is_admin?: boolean; is_banned?: boolean; deactivated_at?: string | null }[]
  const profile = rows[0]
  if (!profile || profile.is_banned || profile.deactivated_at) return null

  return { id: user.id, isAdmin: profile.is_admin === true }
}

/**
 * 60 uploads / hour / user via the Cache API (no KV/Durable Object bound yet).
 * Limitation: the Cache API is per data-center, so this is a best-effort limit.
 * See DECISIONS.md.
 */
async function checkRateLimit(userId: string, ctx: ExecutionContext): Promise<boolean> {
  const cache = caches.default
  const bucket = Math.floor(Date.now() / 3_600_000)
  const cacheKey = new Request(`https://ratelimit.carna.internal/upload/${userId}/${bucket}`)
  const hit = await cache.match(cacheKey)
  const count = hit ? Number(await hit.text()) || 0 : 0
  if (count >= RATE_LIMIT_PER_HOUR) return false
  ctx.waitUntil(cache.put(cacheKey, new Response(String(count + 1), {
    headers: { 'Cache-Control': 'max-age=3600' },
  })))
  return true
}

async function handleImageUpload(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  headers: Record<string, string>,
  caller: Caller
): Promise<Response> {
  try {
    if (!(await checkRateLimit(caller.id, ctx))) {
      return json({ success: false, error: 'Rate limit exceeded: 60 images per hour' }, 429, headers)
    }

    const url = new URL(request.url)
    const formData = await request.formData()
    let file: File | null = null
    for (const [, value] of formData) {
      if (value instanceof File) {
        file = value
        break
      }
    }

    if (!file) {
      return json({ success: false, error: 'No file provided' }, 400, headers)
    }

    const ext = MIME_EXT[file.type]
    if (!ext) {
      return json({ success: false, error: 'Invalid file type. Allowed: JPEG, PNG, WebP' }, 400, headers)
    }

    if (file.size > MAX_SIZE) {
      return json({ success: false, error: 'File too large. Max 10MB' }, 400, headers)
    }

    const requested = url.searchParams.get('type') || 'listings'
    const now = new Date()
    if (PRIVATE_TYPES.includes(requested)) {
      if (!env.RECEIPTS_BUCKET) {
        return json({ success: false, error: 'Receipt storage is not configured' }, 503, headers)
      }
      // Private: no public URL, no resized copies. The site keeps the key only.
      const key = `${requested}/${caller.id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`
      await env.RECEIPTS_BUCKET.put(key, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type },
        customMetadata: { uploadedAt: now.toISOString(), uploadedBy: caller.id },
      })
      return json({ success: true, key } as UploadResponse, 200, headers)
    }
    const prefix = ALLOWED_PREFIXES.includes(requested) ? requested : 'listings'
    const key = `${prefix}/${caller.id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`

    const bytes = await file.arrayBuffer()
    const customMetadata = { uploadedAt: now.toISOString(), uploadedBy: caller.id }
    await env.R2_BUCKET.put(key, bytes, {
      httpMetadata: { contentType: file.type, contentDisposition: 'inline' },
      customMetadata,
    })

    // P1-14: WebP copies at 1200/600/300 next to the original. The returned
    // URL is the 1200 copy; the site derives the smaller ones from its name.
    const base = key.slice(0, key.lastIndexOf('.'))
    const variants = await storeWebpVariants(env, bytes, base, customMetadata)
    const publicKey = variants ? `${base}-w1200.webp` : key

    return json({ success: true, url: `${env.R2_PUBLIC_URL}/${publicKey}`, key } as UploadResponse, 200, headers)
  } catch (error) {
    console.error('Upload error:', error)
    return json({ success: false, error: 'Upload failed' }, 500, headers)
  }
}

/** A receipt, for the user who uploaded it or an admin only; never cached. */
async function handleReceiptGet(
  url: URL,
  env: Env,
  headers: Record<string, string>,
  caller: Caller
): Promise<Response> {
  const key = url.searchParams.get('key') || ''
  const match = key.match(RECEIPT_KEY)
  if (!match) return json({ success: false, error: 'Invalid key' }, 400, headers)
  if (match[1] !== caller.id && !caller.isAdmin) {
    return json({ success: false, error: 'Forbidden' }, 403, headers)
  }
  if (!env.RECEIPTS_BUCKET) return json({ success: false, error: 'Not found' }, 404, headers)
  const object = await env.RECEIPTS_BUCKET.get(key)
  if (!object) return json({ success: false, error: 'Not found' }, 404, headers)
  return new Response(object.body, {
    status: 200,
    headers: {
      ...headers,
      'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

const VARIANT_WIDTHS = [1200, 600, 300] as const

/** Returns false (and keeps only the original) when the binding is missing or fails, e.g. over quota. */
async function storeWebpVariants(
  env: Env,
  bytes: ArrayBuffer,
  base: string,
  customMetadata: Record<string, string>
): Promise<boolean> {
  if (!env.IMAGES) return false
  try {
    for (const width of VARIANT_WIDTHS) {
      const result = await env.IMAGES
        .input(new Blob([bytes]).stream())
        .transform({ width, fit: 'scale-down' })
        .output({ format: 'image/webp', quality: 80 })
      await env.R2_BUCKET.put(`${base}-w${width}.webp`, await result.response().arrayBuffer(), {
        httpMetadata: {
          contentType: 'image/webp',
          contentDisposition: 'inline',
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata,
      })
    }
    return true
  } catch (error) {
    console.error('WebP variants failed, keeping the original only:', error)
    return false
  }
}

async function handleImageDelete(
  request: Request,
  env: Env,
  headers: Record<string, string>,
  caller: Caller
): Promise<Response> {
  try {
    const key = new URL(request.url).searchParams.get('key')
    if (!key || key.includes('..')) {
      return json({ success: false, error: 'No key provided' }, 400, headers)
    }

    // Only keys under <prefix>/<caller id>/ may be deleted, unless the caller is an admin.
    const [prefix, owner] = key.split('/')
    const ownsKey = ALLOWED_PREFIXES.includes(prefix) && owner === caller.id
    if (!ownsKey && !caller.isAdmin) {
      return json({ success: false, error: 'Forbidden' }, 403, headers)
    }

    // Delete the original together with its WebP copies (same name, different suffix).
    const base = key.replace(/(-w\d+\.webp|\.[a-z0-9]+)$/i, '')
    const listed = (await env.R2_BUCKET.list({ prefix: base })) as { objects: { key: string }[] }
    const keys = listed.objects
      .map(o => o.key)
      .filter(k => k === key || k.startsWith(`${base}-w`) || k.startsWith(`${base}.`))
    await env.R2_BUCKET.delete(keys.length ? keys : [key])
    return json({ success: true }, 200, headers)
  } catch (error) {
    console.error('Delete error:', error)
    return json({ success: false, error: 'Delete failed' }, 500, headers)
  }
}
