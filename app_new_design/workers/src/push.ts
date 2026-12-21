// Web Push (P2-08 completion, migration 42): VAPID signing (RFC 8292) and payload
// encryption (RFC 8291, aes128gcm), with WebCrypto only — no npm dependency.
//
// Every minute the scheduled handler claims queued notifications from Supabase
// (push_claim_batch, gated by PUSH_DISPATCH_KEY), sends each to its browser's push
// service, then reports which subscriptions accepted and which are gone (404/410).

import type { webcrypto } from 'node:crypto'

// The Worker tsconfig has no DOM lib; WebCrypto types come from Node's (same API).
type CryptoKey = webcrypto.CryptoKey
type CryptoKeyPair = webcrypto.CryptoKeyPair
type JsonWebKey = webcrypto.JsonWebKey

const subtle = crypto.subtle as unknown as webcrypto.SubtleCrypto
const enc = new TextEncoder()

export interface PushEnv {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  /** ECDSA P-256 private key as JWK JSON (kty, crv, x, y, d). Worker secret. */
  VAPID_PRIVATE_JWK?: string
  /** Random key whose SHA-256 is in public.private_push_dispatch. Worker secret. */
  PUSH_DISPATCH_KEY?: string
}

export interface PushItem {
  subscriptionId: string
  endpoint: string
  p256dh: string
  auth: string
  notificationId: string
  type: string
  body: string
  url: string
}

export interface VapidKeys {
  privateKey: CryptoKey
  /** Uncompressed P-256 point, base64url: what browsers get as applicationServerKey. */
  publicKey: string
}

// RFC 8292 asks for a contact; contact data is still a placeholder, so the site URL.
const VAPID_SUBJECT = 'https://carna.online'
const TTL_SECONDS = 24 * 60 * 60

export function b64urlEncode(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

export async function importVapidKeys(jwkJson: string): Promise<VapidKeys> {
  const jwk = JSON.parse(jwkJson) as JsonWebKey
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || !jwk.x || !jwk.y) {
    throw new Error('VAPID_PRIVATE_JWK is not a P-256 private JWK')
  }
  const privateKey = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const publicKey = b64urlEncode(concat(new Uint8Array([4]), b64urlDecode(jwk.x), b64urlDecode(jwk.y)))
  return { privateKey, publicKey }
}

/** `Authorization: vapid t=<JWT>, k=<public key>` for one push service origin. */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64urlEncode(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 60 * 60,
    sub: VAPID_SUBJECT,
  })))
  const signingInput = `${header}.${claims}`
  // WebCrypto ECDSA returns r||s (64 bytes), which is the JWS ES256 format.
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, enc.encode(signingInput)))
  return `vapid t=${signingInput}.${b64urlEncode(sig)}, k=${keys.publicKey}`
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/**
 * RFC 8291 single-record aes128gcm body for the browser with keys p256dh/auth.
 * salt and the server key pair are random per message unless given (tests).
 */
export async function encryptPayload(
  plaintext: Uint8Array, p256dh: string, auth: string,
  opts: { salt?: Uint8Array; serverKeys?: CryptoKeyPair } = {},
): Promise<Uint8Array> {
  const uaPublic = b64urlDecode(p256dh)
  const authSecret = b64urlDecode(auth)
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const server = opts.serverKeys
    ?? await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const asPublic = new Uint8Array(await subtle.exportKey('raw', server.publicKey) as ArrayBuffer)
  const uaKey = await subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, server.privateKey, 256))

  const ikm = await hkdf(authSecret, ecdhSecret, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)

  const aes = await subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const padded = concat(plaintext, new Uint8Array([2])) // 0x02: last (and only) record
  const ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, padded))

  const rs = 4096
  const header = new Uint8Array(16 + 4 + 1)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, rs)
  header[20] = asPublic.length
  return concat(header, asPublic, ciphertext)
}

export type SendResult = 'sent' | 'gone' | 'failed'

export async function sendPush(item: PushItem, keys: VapidKeys, fetchFn: typeof fetch = fetch): Promise<SendResult> {
  const payload = enc.encode(JSON.stringify({
    title: 'كارنا',
    body: item.body,
    url: item.url,
    tag: `${item.type}:${item.url}`,
  }))
  const body = await encryptPayload(payload, item.p256dh, item.auth)
  const res = await fetchFn(item.endpoint, {
    method: 'POST',
    headers: {
      'Authorization': await vapidAuthorization(item.endpoint, keys),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': String(TTL_SECONDS),
      'Urgency': item.type === 'message' ? 'high' : 'normal',
    },
    body,
  })
  if (res.status === 404 || res.status === 410) return 'gone'
  if (res.ok) return 'sent'
  console.warn(`push to ${new URL(item.endpoint).origin} failed: ${res.status}`)
  return 'failed'
}

async function rpc(env: PushEnv, fn: string, args: unknown, fetchFn: typeof fetch): Promise<Response> {
  return fetchFn(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'apikey': env.SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${env.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
}

/** One dispatch round. Returns counts for logs and tests. */
export async function dispatchPushes(env: PushEnv, fetchFn: typeof fetch = fetch) {
  if (!env.VAPID_PRIVATE_JWK || !env.PUSH_DISPATCH_KEY) return { claimed: 0, sent: 0, gone: 0, failed: 0, skipped: true }
  const claim = await rpc(env, 'push_claim_batch', { p_key: env.PUSH_DISPATCH_KEY }, fetchFn)
  if (!claim.ok) throw new Error(`push_claim_batch ${claim.status}`)
  const items = await claim.json() as PushItem[]
  if (!items.length) return { claimed: 0, sent: 0, gone: 0, failed: 0, skipped: false }

  const keys = await importVapidKeys(env.VAPID_PRIVATE_JWK)
  const results = await Promise.all(items.map(item =>
    sendPush(item, keys, fetchFn).catch(() => 'failed' as const)))
  const sent = new Set<string>()
  const gone = new Set<string>()
  results.forEach((r, i) => {
    if (r === 'sent') sent.add(items[i].subscriptionId)
    if (r === 'gone') gone.add(items[i].subscriptionId)
  })
  const report = await rpc(env, 'push_report',
    { p_key: env.PUSH_DISPATCH_KEY, p_sent: [...sent], p_gone: [...gone] }, fetchFn)
  if (!report.ok) console.warn(`push_report ${report.status}`)
  return {
    claimed: items.length,
    sent: results.filter(r => r === 'sent').length,
    gone: results.filter(r => r === 'gone').length,
    failed: results.filter(r => r === 'failed').length,
    skipped: false,
  }
}
