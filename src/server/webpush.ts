// Web Push with nothing but Web Crypto, so it runs the same on Cloudflare Workers and in Node tests.
// Message encryption: RFC 8291 (aes128gcm content coding, RFC 8188). Sender identity: VAPID, RFC 8292.
// No npm library: the common `web-push` package needs Node's crypto module, which Workers do not have.

export interface PushSubscriptionKeys { endpoint: string; p256dh: string; auth: string }
export interface VapidKeys {
  /** base64url of the 65-byte uncompressed P-256 public key */
  publicKey: string
  /** base64url of the 32-byte private scalar */
  privateKey: string
  /** mailto: or https: contact for push services, required by VAPID */
  subject: string
}

const enc = new TextEncoder()

export function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}
export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of parts) { out.set(p, i); i += p.length }
  return out
}
const buf = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, buf(data)))
}
/** HKDF-SHA256 with output of at most 32 bytes (one expand round), as RFC 8291 uses it. */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const prk = await hmac(salt, ikm)
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length)
}

/** The content-encryption key and nonce both sides derive. Exported for tests, which decrypt with it. */
export async function deriveKeys(authSecret: Uint8Array, ecdhSecret: Uint8Array, uaPublic: Uint8Array, asPublic: Uint8Array, salt: Uint8Array) {
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  return { cek, nonce }
}

const RECORD_SIZE = 4096

/** Encrypts one message for one subscription. Returns the request body (header + one record). */
export async function encryptPayload(sub: Pick<PushSubscriptionKeys, 'p256dh' | 'auth'>, payload: string, fixed?: { salt: Uint8Array; serverKeys: CryptoKeyPair }): Promise<Uint8Array> {
  const uaPublic = fromB64url(sub.p256dh)
  const authSecret = fromB64url(sub.auth)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Bad p256dh key')
  if (authSecret.length !== 16) throw new Error('Bad auth secret')
  const serverKeys = fixed?.serverKeys ?? (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair)
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', buf(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverKeys.privateKey, 256))
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const { cek, nonce } = await deriveKeys(authSecret, ecdhSecret, uaPublic, asPublic, salt)
  const plain = concat(enc.encode(payload), new Uint8Array([2])) // 0x02: last (and only) record, no padding
  if (plain.length + 16 > RECORD_SIZE) throw new Error('Push message too long')
  const key = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(plain)))
  const header = new Uint8Array(16 + 4 + 1)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = asPublic.length
  return concat(header, asPublic, cipher)
}

/** A signed VAPID token for one push service origin, valid for 12 hours. */
export async function vapidToken(audience: string, keys: VapidKeys, nowSec: number): Promise<string> {
  const pub = fromB64url(keys.publicKey)
  if (pub.length !== 65) throw new Error('Bad VAPID public key')
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = (o: unknown) => b64url(enc.encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: audience, exp: nowSec + 12 * 3600, sub: keys.subject })}`
  // Web Crypto returns the raw r||s signature, which is exactly the JWS ES256 form
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(enc.encode(unsigned))))
  return `${unsigned}.${b64url(sig)}`
}

/**
 * Push services this server will send to. Subscriptions for any other host are refused, so the
 * API can never be used to make the server POST to an arbitrary address.
 */
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']
export function allowedEndpoint(endpoint: string): boolean {
  let u: URL
  try { u = new URL(endpoint) } catch { return false }
  if (u.protocol !== 'https:' || endpoint.length > 1000 || u.username || u.password || u.port) return false
  return PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))
}

export interface SendOptions { ttlSec?: number; topic?: string; urgency?: 'low' | 'normal' | 'high' }
export type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body: Uint8Array }) => Promise<{ status: number }>
export const defaultFetcher: Fetcher = (url, init) => fetch(url, { ...init, body: buf(init.body) })

/** Sends one message. Returns the push service's status: 201 sent, 404 or 410 the subscription is gone. */
export async function sendPush(sub: PushSubscriptionKeys, message: unknown, keys: VapidKeys, nowSec: number, fetcher: Fetcher, opts: SendOptions = {}): Promise<number> {
  if (!allowedEndpoint(sub.endpoint)) return 410
  const body = await encryptPayload(sub, JSON.stringify(message))
  const jwt = await vapidToken(new URL(sub.endpoint).origin, keys, nowSec)
  const headers: Record<string, string> = {
    TTL: String(opts.ttlSec ?? 3 * 3600),
    Urgency: opts.urgency ?? 'normal',
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
  }
  // a newer message with the same topic replaces an undelivered older one (phone off overnight)
  if (opts.topic && /^[A-Za-z0-9_-]{1,32}$/.test(opts.topic)) headers.Topic = opts.topic
  const res = await fetcher(sub.endpoint, { method: 'POST', headers, body })
  return res.status
}

/** Makes a VAPID key pair: run `node scripts/vapid-keys.mjs`, which does the same thing. */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return { publicKey: b64url(pub), privateKey: jwk.d! }
}
