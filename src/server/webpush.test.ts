import { describe, expect, it } from 'vitest'
import { allowedEndpoint, b64url, deriveKeys, encryptPayload, fromB64url, generateVapidKeys, sendPush, vapidToken } from './webpush'

/** A browser's side of a subscription: its key pair and auth secret. */
async function fakeBrowser() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const auth = crypto.getRandomValues(new Uint8Array(16))
  return { pair, sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', p256dh: b64url(pub), auth: b64url(auth) } }
}

/** Decrypts the way a browser does (RFC 8291), independently of encryptPayload's internals. */
async function decrypt(body: Uint8Array, browser: Awaited<ReturnType<typeof fakeBrowser>>): Promise<string> {
  const salt = body.slice(0, 16)
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16)
  const idlen = body[20]
  const asPublic = body.slice(21, 21 + idlen)
  const cipher = body.slice(21 + idlen)
  expect(rs).toBe(4096)
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, browser.pair.privateKey, 256))
  const { cek, nonce } = await deriveKeys(fromB64url(browser.sub.auth), ecdh, fromB64url(browser.sub.p256dh), asPublic, salt)
  const key = await crypto.subtle.importKey('raw', cek as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce as Uint8Array<ArrayBuffer> }, key, cipher))
  expect(plain[plain.length - 1]).toBe(2)
  return new TextDecoder().decode(plain.slice(0, -1))
}

describe('web push', () => {
  it('round-trips base64url', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(65))
    expect(fromB64url(b64url(bytes))).toEqual(bytes)
    expect(b64url(new Uint8Array([251, 255]))).toBe('-_8')
  })

  it('encrypts a message the browser can read', async () => {
    const browser = await fakeBrowser()
    const msg = JSON.stringify({ title: 'Daily check-in', body: 'How did today go? About 30 seconds.' })
    const body = await encryptPayload(browser.sub, msg)
    expect(await decrypt(body, browser)).toBe(msg)
    // a fresh key and salt every time
    expect(b64url(await encryptPayload(browser.sub, msg))).not.toBe(b64url(body))
  })

  it('matches the RFC 8291 worked example', async () => {
    // Appendix A of RFC 8291: fixed keys, salt and message, with the expected request body
    const uaPublic = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
    const asPrivate = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'
    const asPublic = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
    const jwk = (d: string, pub: string): JsonWebKey => { const p = fromB64url(pub); return { kty: 'EC', crv: 'P-256', d, x: b64url(p.slice(1, 33)), y: b64url(p.slice(33)), ext: true } }
    const serverKeys = {
      privateKey: await crypto.subtle.importKey('jwk', jwk(asPrivate, asPublic), { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
      publicKey: await crypto.subtle.importKey('raw', fromB64url(asPublic) as Uint8Array<ArrayBuffer>, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
    } as CryptoKeyPair
    const body = await encryptPayload({ p256dh: uaPublic, auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, 'When I grow up, I want to be a watermelon', { salt: fromB64url('DGv6ra1nlYgDCS1FRnbzlw'), serverKeys })
    expect(b64url(body)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  })

  it('signs a VAPID token push services can verify', async () => {
    const keys = { ...(await generateVapidKeys()), subject: 'mailto:test@example.com' }
    const jwt = await vapidToken('https://fcm.googleapis.com', keys, 1_800_000_000)
    const [h, p, s] = jwt.split('.')
    expect(JSON.parse(new TextDecoder().decode(fromB64url(h)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    expect(JSON.parse(new TextDecoder().decode(fromB64url(p)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 43200, sub: 'mailto:test@example.com' })
    const pub = await crypto.subtle.importKey('raw', fromB64url(keys.publicKey) as Uint8Array<ArrayBuffer>, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(s) as Uint8Array<ArrayBuffer>, new TextEncoder().encode(`${h}.${p}`))
    expect(ok).toBe(true)
  })

  it('only sends to real push services', () => {
    expect(allowedEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true)
    expect(allowedEndpoint('https://web.push.apple.com/QGx')).toBe(true)
    expect(allowedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true)
    expect(allowedEndpoint('https://wns2-by3p.notify.windows.com/w/?token=x')).toBe(true)
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'nonsense']) expect(allowedEndpoint(bad)).toBe(false)
  })

  it('sends with the right headers and an encrypted body', async () => {
    const browser = await fakeBrowser()
    const keys = { ...(await generateVapidKeys()), subject: 'mailto:test@example.com' }
    const calls: { url: string; headers: Record<string, string>; body: Uint8Array }[] = []
    const status = await sendPush(browser.sub, { title: 'Hi' }, keys, 1_800_000_000, async (url, init) => { calls.push({ url, ...init }); return { status: 201 } }, { topic: 'checkin', ttlSec: 600 })
    expect(status).toBe(201)
    expect(calls[0].url).toBe(browser.sub.endpoint)
    expect(calls[0].headers).toMatchObject({ TTL: '600', Topic: 'checkin', 'Content-Encoding': 'aes128gcm', Urgency: 'normal' })
    expect(calls[0].headers.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`))
    expect(await decrypt(calls[0].body, browser)).toBe('{"title":"Hi"}')
    expect(await sendPush({ ...browser.sub, endpoint: 'https://evil.com/x' }, {}, keys, 0, async () => ({ status: 201 }))).toBe(410)
  })
})
