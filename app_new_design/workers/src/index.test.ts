// Worker tests (spec section 4): uploads without a valid session are refused
// with 401, deleting another user's key with 403. Supabase Auth/REST (fetch),
// R2 and the Cache API are replaced by in-memory fakes, so no network or
// secrets are needed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'

const SUPABASE_URL = 'https://supabase.test'
const ALICE = '11111111-1111-1111-1111-111111111111'
const BOB = '22222222-2222-2222-2222-222222222222'
const ADMIN = '33333333-3333-3333-3333-333333333333'

interface Profile { is_admin?: boolean; is_banned?: boolean; deactivated_at?: string | null }
/** token → user id and profile, as Supabase would answer for that session. */
let sessions: Record<string, { id: string; profile: Profile }>
let fetchMock: ReturnType<typeof vi.fn>

function fakeSupabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const auth = new Headers(init?.headers).get('Authorization') ?? ''
  const session = sessions[auth.replace(/^Bearer /, '')]
  if (url === `${SUPABASE_URL}/auth/v1/user`) {
    return Promise.resolve(session
      ? Response.json({ id: session.id })
      : Response.json({ msg: 'invalid JWT' }, { status: 401 }))
  }
  if (url.startsWith(`${SUPABASE_URL}/rest/v1/users?`)) {
    return Promise.resolve(Response.json(session ? [session.profile] : []))
  }
  return Promise.reject(new Error(`unexpected fetch ${url}`))
}

/** In-memory R2 bucket with the calls the Worker makes. */
function fakeBucket() {
  const objects = new Map<string, { size: number; contentType?: string }>()
  return {
    objects,
    put: vi.fn(async (key: string, bytes: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }) => {
      objects.set(key, { size: bytes.byteLength, contentType: opts?.httpMetadata?.contentType })
    }),
    list: vi.fn(async ({ prefix }: { prefix: string }) => ({
      objects: [...objects.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })),
    })),
    delete: vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) objects.delete(k)
    }),
  }
}

/** Cache API stand-in for the rate limiter. */
function fakeCache() {
  const store = new Map<string, string>()
  return {
    store,
    match: async (req: Request) => (store.has(req.url) ? new Response(store.get(req.url)) : undefined),
    put: async (req: Request, res: Response) => { store.set(req.url, await res.text()) },
  }
}

let bucket: ReturnType<typeof fakeBucket>
let cache: ReturnType<typeof fakeCache>
let env: Env
const pending: Promise<unknown>[] = []
const ctx = { waitUntil: (p: Promise<unknown>) => { pending.push(p) } }

beforeEach(() => {
  sessions = {
    'alice-token': { id: ALICE, profile: { is_admin: false } },
    'bob-token': { id: BOB, profile: { is_admin: false } },
    'admin-token': { id: ADMIN, profile: { is_admin: true } },
    'banned-token': { id: '44444444-4444-4444-4444-444444444444', profile: { is_banned: true } },
    'gone-token': { id: '55555555-5555-5555-5555-555555555555', profile: { deactivated_at: '2026-01-01T00:00:00Z' } },
  }
  fetchMock = vi.fn(fakeSupabaseFetch)
  vi.stubGlobal('fetch', fetchMock)
  cache = fakeCache()
  vi.stubGlobal('caches', { default: cache })
  bucket = fakeBucket()
  env = {
    R2_BUCKET: bucket,
    R2_ACCOUNT_ID: '',
    R2_PUBLIC_URL: 'https://images.test',
    SUPABASE_URL,
    SUPABASE_ANON_KEY: 'anon-key',
  }
})

afterEach(async () => {
  await Promise.all(pending.splice(0))
  vi.unstubAllGlobals()
})

function call(method: string, path: string, opts: { token?: string; body?: BodyInit; origin?: string } = {}) {
  const headers = new Headers()
  if (opts.token) headers.set('Authorization', `Bearer ${opts.token}`)
  if (opts.origin) headers.set('Origin', opts.origin)
  return worker.fetch(new Request(`https://api.test${path}`, { method, headers, body: opts.body }), env, ctx)
}

function imageForm(type = 'image/jpeg', size = 16) {
  const fd = new FormData()
  fd.append('file', new File([new Uint8Array(size)], 'car.jpg', { type }))
  return fd
}

describe('routing and CORS', () => {
  it('answers /health without a session', async () => {
    const res = await call('GET', '/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
  })
  it('returns 404 for unknown routes', async () => {
    expect((await call('GET', '/upload')).status).toBe(404)
    expect((await call('POST', '/other', { token: 'alice-token' })).status).toBe(404)
  })
  it('echoes only allowed origins', async () => {
    const ok = await call('OPTIONS', '/upload', { origin: 'https://www.carna.online' })
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://www.carna.online')
    const other = await call('OPTIONS', '/upload', { origin: 'https://evil.example' })
    expect(other.headers.get('Access-Control-Allow-Origin')).toBe('https://carna.online')
  })
})

describe('upload: 401 without a valid session', () => {
  it('refuses an upload with no token, without calling Supabase or R2', async () => {
    const res = await call('POST', '/upload', { body: imageForm() })
    expect(res.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('refuses a malformed Authorization header', async () => {
    const res = await worker.fetch(
      new Request('https://api.test/upload', { method: 'POST', headers: { Authorization: 'alice-token' }, body: imageForm() }),
      env, ctx,
    )
    expect(res.status).toBe(401)
  })
  it('refuses a token Supabase rejects', async () => {
    expect((await call('POST', '/upload', { token: 'forged', body: imageForm() })).status).toBe(401)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('refuses banned and deactivated users', async () => {
    expect((await call('POST', '/upload', { token: 'banned-token', body: imageForm() })).status).toBe(401)
    expect((await call('POST', '/upload', { token: 'gone-token', body: imageForm() })).status).toBe(401)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('refuses everything when the Worker has no anon key configured', async () => {
    env.SUPABASE_ANON_KEY = ''
    expect((await call('POST', '/upload', { token: 'alice-token', body: imageForm() })).status).toBe(401)
  })
})

describe('upload with a valid session', () => {
  it('stores the file under listings/<caller id>/ with an extension from the MIME type', async () => {
    const res = await call('POST', '/upload', { token: 'alice-token', body: imageForm('image/png') })
    expect(res.status).toBe(200)
    const body = await res.json() as { success: boolean; key: string; url: string }
    expect(body.success).toBe(true)
    expect(body.key).toMatch(new RegExp(`^listings/${ALICE}/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.png$`))
    expect(body.url).toBe(`https://images.test/${body.key}`)
    expect(bucket.objects.get(body.key)?.contentType).toBe('image/png')
  })
  it('uses an allowed prefix from ?type and ignores others', async () => {
    const services = await (await call('POST', '/upload?type=services', { token: 'alice-token', body: imageForm() })).json() as { key: string }
    expect(services.key.startsWith(`services/${ALICE}/`)).toBe(true)
    const other = await (await call('POST', '/upload?type=../users', { token: 'alice-token', body: imageForm() })).json() as { key: string }
    expect(other.key.startsWith(`listings/${ALICE}/`)).toBe(true)
  })
  it('stores WebP copies and returns the 1200 one when the Images binding works', async () => {
    env.IMAGES = {
      input: () => ({
        transform: () => ({
          output: async () => ({ response: () => new Response(new Uint8Array(4)) }),
        }),
      }),
    }
    const body = await (await call('POST', '/upload', { token: 'alice-token', body: imageForm() })).json() as { key: string; url: string }
    const base = body.key.replace(/\.jpg$/, '')
    expect(body.url).toBe(`https://images.test/${base}-w1200.webp`)
    for (const w of [1200, 600, 300]) expect(bucket.objects.has(`${base}-w${w}.webp`)).toBe(true)
  })
  it('keeps only the original when the Images binding fails', async () => {
    env.IMAGES = { input: () => { throw new Error('quota') } }
    const body = await (await call('POST', '/upload', { token: 'alice-token', body: imageForm() })).json() as { key: string; url: string }
    expect(body.url).toBe(`https://images.test/${body.key}`)
    expect(bucket.objects.size).toBe(1)
  })
  it('rejects GIFs, other types and missing files', async () => {
    expect((await call('POST', '/upload', { token: 'alice-token', body: imageForm('image/gif') })).status).toBe(400)
    expect((await call('POST', '/upload', { token: 'alice-token', body: imageForm('text/plain') })).status).toBe(400)
    expect((await call('POST', '/upload', { token: 'alice-token', body: new FormData() })).status).toBe(400)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('rejects files over 10 MB', async () => {
    const res = await call('POST', '/upload', { token: 'alice-token', body: imageForm('image/jpeg', 10 * 1024 * 1024 + 1) })
    expect(res.status).toBe(400)
  })
  it('returns 429 after 60 uploads in the hour', async () => {
    const hour = Math.floor(Date.now() / 3_600_000)
    cache.store.set(`https://ratelimit.carna.internal/upload/${ALICE}/${hour}`, '60')
    expect((await call('POST', '/upload', { token: 'alice-token', body: imageForm() })).status).toBe(429)
    expect((await call('POST', '/upload', { token: 'bob-token', body: imageForm() })).status).toBe(200)
  })
})

describe('delete: 403 for another user\'s key', () => {
  const aliceKey = `listings/${ALICE}/2026/12/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg`
  const aliceBase = aliceKey.replace(/\.jpg$/, '')

  beforeEach(() => {
    for (const k of [aliceKey, `${aliceBase}-w1200.webp`, `${aliceBase}-w600.webp`, `${aliceBase}-w300.webp`]) {
      bucket.objects.set(k, { size: 1 })
    }
    bucket.objects.set(`listings/${ALICE}/2026/12/other.jpg`, { size: 1 })
  })

  it('refuses a delete with no token', async () => {
    expect((await call('DELETE', `/delete?key=${encodeURIComponent(aliceKey)}`)).status).toBe(401)
    expect(bucket.delete).not.toHaveBeenCalled()
  })
  it('returns 403 when another user deletes the key, and deletes nothing', async () => {
    const res = await call('DELETE', `/delete?key=${encodeURIComponent(aliceKey)}`, { token: 'bob-token' })
    expect(res.status).toBe(403)
    expect(bucket.delete).not.toHaveBeenCalled()
    expect(bucket.objects.has(aliceKey)).toBe(true)
  })
  it('returns 403 for keys outside the allowed prefixes', async () => {
    const res = await call('DELETE', `/delete?key=${encodeURIComponent(`avatars/${BOB}/x.jpg`)}`, { token: 'bob-token' })
    expect(res.status).toBe(403)
  })
  it('returns 400 for a missing key or one with ..', async () => {
    expect((await call('DELETE', '/delete', { token: 'alice-token' })).status).toBe(400)
    const traversal = `listings/${ALICE}/../${BOB}/x.jpg`
    expect((await call('DELETE', `/delete?key=${encodeURIComponent(traversal)}`, { token: 'alice-token' })).status).toBe(400)
  })
  it('lets the owner delete the original with its WebP copies only', async () => {
    const res = await call('DELETE', `/delete?key=${encodeURIComponent(aliceKey)}`, { token: 'alice-token' })
    expect(res.status).toBe(200)
    expect([...bucket.objects.keys()]).toEqual([`listings/${ALICE}/2026/12/other.jpg`])
  })
  it('deletes the same set when given the 1200 copy\'s key', async () => {
    const res = await call('DELETE', `/delete?key=${encodeURIComponent(`${aliceBase}-w1200.webp`)}`, { token: 'alice-token' })
    expect(res.status).toBe(200)
    expect(bucket.objects.has(aliceKey)).toBe(false)
    expect(bucket.objects.size).toBe(1)
  })
  it('lets an admin delete another user\'s key', async () => {
    const res = await call('DELETE', `/delete?key=${encodeURIComponent(aliceKey)}`, { token: 'admin-token' })
    expect(res.status).toBe(200)
    expect(bucket.objects.has(aliceKey)).toBe(false)
  })
})

describe('receipts (P2-05): private bucket, owner or admin only', () => {
  let receipts: ReturnType<typeof fakeBucket> & { get: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    const b = fakeBucket()
    receipts = Object.assign(b, {
      get: vi.fn(async (key: string) => {
        const o = b.objects.get(key)
        return o ? { body: new Uint8Array(o.size), httpMetadata: { contentType: o.contentType } } : null
      }),
    })
    env.RECEIPTS_BUCKET = receipts
  })

  async function uploadReceipt(token = 'alice-token') {
    const res = await call('POST', '/upload?type=receipts', { token, body: imageForm('image/png') })
    return { res, body: await res.json() as { success: boolean; key: string; url?: string } }
  }

  it('stores a receipt in the receipts bucket only, under receipts/<caller id>/, with no public URL', async () => {
    const { res, body } = await uploadReceipt()
    expect(res.status).toBe(200)
    expect(body.key).toMatch(new RegExp(`^receipts/${ALICE}/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.png$`))
    expect(body.url).toBeUndefined()
    expect(receipts.objects.has(body.key)).toBe(true)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('refuses receipt uploads (503) when no private bucket is bound, instead of using the public one', async () => {
    env.RECEIPTS_BUCKET = undefined
    const { res } = await uploadReceipt()
    expect(res.status).toBe(503)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('still needs a session and an image', async () => {
    expect((await call('POST', '/upload?type=receipts', { body: imageForm() })).status).toBe(401)
    expect((await call('POST', '/upload?type=receipts', { token: 'alice-token', body: imageForm('application/pdf') })).status).toBe(400)
    expect(receipts.put).not.toHaveBeenCalled()
  })
  it('serves a receipt to its owner and to an admin, never cached', async () => {
    const { body } = await uploadReceipt()
    const own = await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'alice-token' })
    expect(own.status).toBe(200)
    expect(own.headers.get('Content-Type')).toBe('image/png')
    expect(own.headers.get('Cache-Control')).toBe('private, no-store')
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'admin-token' })).status).toBe(200)
  })
  it('refuses another user (403), no session (401) and malformed keys (400)', async () => {
    const { body } = await uploadReceipt()
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'bob-token' })).status).toBe(403)
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`)).status).toBe(401)
    expect((await call('GET', `/receipt?key=${encodeURIComponent(`listings/${ALICE}/2026/12/x.jpg`)}`, { token: 'alice-token' })).status).toBe(400)
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key + '/../x')}`, { token: 'alice-token' })).status).toBe(400)
    expect(receipts.get).not.toHaveBeenCalled()
  })
  it('returns 404 for a well-formed key that does not exist', async () => {
    const key = `receipts/${ALICE}/2026/12/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png`
    expect((await call('GET', `/receipt?key=${encodeURIComponent(key)}`, { token: 'alice-token' })).status).toBe(404)
  })
  it('P3-02: stores a rental office licence privately under licenses/<caller id>/, served to owner or admin only', async () => {
    const res = await call('POST', '/upload?type=licenses', { token: 'alice-token', body: imageForm('image/jpeg') })
    const body = await res.json() as { key: string; url?: string }
    expect(res.status).toBe(200)
    expect(body.key).toMatch(new RegExp(`^licenses/${ALICE}/\\d{4}/\\d{2}/[0-9a-f-]{36}\\.jpg$`))
    expect(body.url).toBeUndefined()
    expect(receipts.objects.has(body.key)).toBe(true)
    expect(bucket.put).not.toHaveBeenCalled()
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'alice-token' })).status).toBe(200)
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'admin-token' })).status).toBe(200)
    expect((await call('GET', `/receipt?key=${encodeURIComponent(body.key)}`, { token: 'bob-token' })).status).toBe(403)
    expect((await call('DELETE', `/delete?key=${encodeURIComponent(body.key)}`, { token: 'alice-token' })).status).toBe(403)
  })
  it('cannot delete receipts through /delete, even the owner', async () => {
    const { body } = await uploadReceipt()
    expect((await call('DELETE', `/delete?key=${encodeURIComponent(body.key)}`, { token: 'alice-token' })).status).toBe(403)
    expect(receipts.objects.has(body.key)).toBe(true)
  })
})
