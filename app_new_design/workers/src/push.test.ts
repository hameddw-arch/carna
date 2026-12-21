import { describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import {
  b64urlDecode, b64urlEncode, dispatchPushes, encryptPayload, importVapidKeys, vapidAuthorization,
  type PushItem,
} from './push'

const subtle = webcrypto.subtle
const dec = new TextDecoder()

async function newVapidJwk(): Promise<string> {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return JSON.stringify(await subtle.exportKey('jwk', kp.privateKey))
}

/** A browser subscription: ECDH key pair + 16-byte auth secret. */
async function newBrowser() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey))
  const auth = webcrypto.getRandomValues(new Uint8Array(16))
  return { kp, p256dh: b64urlEncode(pub), auth: b64urlEncode(auth), pub, authBytes: auth }
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: string | Uint8Array, bytes: number) {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const infoBytes = typeof info === 'string' ? new TextEncoder().encode(info) : info
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: infoBytes }, key, bytes * 8))
}

/** RFC 8291 decryption, as the browser does it. */
async function browserDecrypt(body: Uint8Array, browser: Awaited<ReturnType<typeof newBrowser>>) {
  const salt = body.slice(0, 16)
  const idlen = body[20]
  const asPublic = body.slice(21, 21 + idlen)
  const ciphertext = body.slice(21 + idlen)
  const asKey = await subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, browser.kp.privateKey, 256))
  const info = new Uint8Array([...new TextEncoder().encode('WebPush: info\0'), ...browser.pub, ...asPublic])
  const ikm = await hkdf(browser.authBytes, ecdh, info, 32)
  const cek = await hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16)
  const nonce = await hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12)
  const aes = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const padded = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ciphertext))
  expect(padded[padded.length - 1]).toBe(2)
  return dec.decode(padded.slice(0, -1))
}

describe('web push crypto', () => {
  it('base64url round-trips', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255, 1])
    expect(b64urlDecode(b64urlEncode(bytes))).toEqual(bytes)
  })

  it('a browser can decrypt the payload (RFC 8291 aes128gcm)', async () => {
    const browser = await newBrowser()
    const body = await encryptPayload(new TextEncoder().encode('{"body":"سيارة جديدة"}'), browser.p256dh, browser.auth)
    expect(new DataView(body.buffer, body.byteOffset).getUint32(16)).toBe(4096)
    expect(body[20]).toBe(65)
    expect(await browserDecrypt(body, browser)).toBe('{"body":"سيارة جديدة"}')
  })

  it('signs a valid ES256 VAPID JWT for the push service origin', async () => {
    const jwk = await newVapidJwk()
    const keys = await importVapidKeys(jwk)
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys, 1_700_000_000_000)
    const m = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/)
    expect(m).not.toBeNull()
    const [, h, c, sig, k] = m!
    expect(k).toBe(keys.publicKey)
    expect(b64urlDecode(k).length).toBe(65)
    const claims = JSON.parse(dec.decode(b64urlDecode(c)))
    expect(claims).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'https://carna.online', exp: 1_700_000_000 + 43200 })
    const pub = await subtle.importKey('raw', b64urlDecode(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64urlDecode(sig), new TextEncoder().encode(`${h}.${c}`))
    expect(ok).toBe(true)
  })

  it('rejects a JWK that is not a P-256 private key', async () => {
    await expect(importVapidKeys('{"kty":"EC","crv":"P-256","x":"a","y":"b"}')).rejects.toThrow(/P-256 private/)
  })
})

describe('dispatchPushes', () => {
  it('does nothing without the secrets', async () => {
    const fetchFn = vi.fn()
    const r = await dispatchPushes({ SUPABASE_URL: 'https://sb', SUPABASE_ANON_KEY: 'anon' }, fetchFn as never)
    expect(r.skipped).toBe(true)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('claims, sends, and reports sent and gone subscriptions', async () => {
    const browser = await newBrowser()
    const item = (id: string, endpoint: string): PushItem => ({
      subscriptionId: id, endpoint, p256dh: browser.p256dh, auth: browser.auth,
      notificationId: 'n1', type: 'saved_search', body: 'سيارة جديدة', url: '/listing/1',
    })
    const items = [item('s-ok', 'https://push.example/ok'), item('s-gone', 'https://push.example/gone'), item('s-err', 'https://push.example/err')]
    const calls: { url: string; init: RequestInit }[] = []
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (url.endsWith('/rpc/push_claim_batch')) return new Response(JSON.stringify(items), { status: 200 })
      if (url.endsWith('/rpc/push_report')) return new Response(null, { status: 204 })
      if (url.endsWith('/ok')) return new Response(null, { status: 201 })
      if (url.endsWith('/gone')) return new Response(null, { status: 410 })
      return new Response(null, { status: 500 })
    })
    const env = { SUPABASE_URL: 'https://sb', SUPABASE_ANON_KEY: 'anon', VAPID_PRIVATE_JWK: await newVapidJwk(), PUSH_DISPATCH_KEY: 'dk' }
    const r = await dispatchPushes(env, fetchFn as never)
    expect(r).toEqual({ claimed: 3, sent: 1, gone: 1, failed: 1, skipped: false })

    const claim = calls.find(c => c.url.endsWith('/rpc/push_claim_batch'))!
    expect(JSON.parse(claim.init.body as string)).toEqual({ p_key: 'dk' })
    const report = calls.find(c => c.url.endsWith('/rpc/push_report'))!
    expect(JSON.parse(report.init.body as string)).toEqual({ p_key: 'dk', p_sent: ['s-ok'], p_gone: ['s-gone'] })

    const push = calls.find(c => c.url === 'https://push.example/ok')!
    const headers = push.init.headers as Record<string, string>
    expect(headers['Content-Encoding']).toBe('aes128gcm')
    expect(headers.TTL).toBe('86400')
    expect(headers.Authorization).toMatch(/^vapid t=.+, k=.+$/)
    const payload = JSON.parse(await browserDecrypt(push.init.body as Uint8Array, browser))
    expect(payload).toEqual({ title: 'كارنا', body: 'سيارة جديدة', url: '/listing/1', tag: 'saved_search:/listing/1' })
  })
})
