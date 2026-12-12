import { randomUUID } from 'node:crypto'

// Minimal Workers runtime types (no @cloudflare/workers-types dependency).
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}
interface WorkerCache {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
}
declare const caches: { default: WorkerCache }

export interface Env {
  R2_BUCKET: any
  R2_ACCOUNT_ID: string
  R2_PUBLIC_URL: string
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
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
    if (!isUpload && !isDelete) {
      return json({ error: 'Not found' }, 404, headers)
    }

    const caller = await authenticate(request, env)
    if (!caller) {
      return json({ success: false, error: 'Unauthorized' }, 401, headers)
    }

    if (isUpload) return handleImageUpload(request, env, ctx, headers, caller)
    return handleImageDelete(request, env, headers, caller)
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
    const prefix = ALLOWED_PREFIXES.includes(requested) ? requested : 'listings'
    const now = new Date()
    const key = `${prefix}/${caller.id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`

    await env.R2_BUCKET.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type, contentDisposition: 'inline' },
      customMetadata: { uploadedAt: now.toISOString(), uploadedBy: caller.id },
    })

    return json({ success: true, url: `${env.R2_PUBLIC_URL}/${key}`, key } as UploadResponse, 200, headers)
  } catch (error) {
    console.error('Upload error:', error)
    return json({ success: false, error: 'Upload failed' }, 500, headers)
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

    await env.R2_BUCKET.delete(key)
    return json({ success: true }, 200, headers)
  } catch (error) {
    console.error('Delete error:', error)
    return json({ success: false, error: 'Delete failed' }, 500, headers)
  }
}
