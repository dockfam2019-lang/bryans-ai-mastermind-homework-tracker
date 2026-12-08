import { beforeEach, describe, expect, it } from 'vitest'
import { handle, type D1Like, type Env } from './api'
import { runPushCron } from './push'
import { createTestDb } from './testDb'
import { b64url, deriveKeys, fromB64url, generateVapidKeys, type Fetcher } from './webpush'

const ORIGIN = 'http://localhost:8788'
// Tue Dec 8 2026, 8:05 pm in Denver (03:05 UTC on Dec 9)
const EVENING = Date.UTC(2026, 11, 9, 3, 5)

let db: D1Like
let env: Env
let clock = EVENING
let sent: { url: string; headers: Record<string, string>; body: Uint8Array }[] = []
let reply = 201
const fetcher: Fetcher = async (url, init) => { sent.push({ url, ...init }); return { status: reply } }

async function call(method: string, path: string, body?: unknown) {
  const res = await handle(new Request(ORIGIN + path, {
    method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), origin: ORIGIN }, body: body !== undefined ? JSON.stringify(body) : undefined,
  }), env, { jwks: async () => [], now: () => clock, pushFetch: fetcher })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> & { error?: string } }
}

/** A browser's subscription with real keys, so sent messages can be decrypted. */
async function device(endpoint = 'https://fcm.googleapis.com/fcm/send/device-1') {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const p256dh = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  const auth = b64url(crypto.getRandomValues(new Uint8Array(16)))
  const read = async (body: Uint8Array) => {
    const asPublic = body.slice(21, 86)
    const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, pair.privateKey, 256))
    const { cek, nonce } = await deriveKeys(fromB64url(auth), ecdh, fromB64url(p256dh), asPublic, body.slice(0, 16))
    const key = await crypto.subtle.importKey('raw', cek as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['decrypt'])
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce as Uint8Array<ArrayBuffer> }, key, body.slice(86)))
    return JSON.parse(new TextDecoder().decode(plain.slice(0, -1))) as { title: string; body: string; url: string }
  }
  return { subscription: { endpoint, keys: { p256dh, auth } }, read }
}

const subscribe = (d: Awaited<ReturnType<typeof device>>, over: Record<string, unknown> = {}) =>
  call('POST', '/api/push/subscribe', { subscription: d.subscription, timeZone: 'America/Denver', checkIn: { on: true, time: '20:00' }, windDown: { on: false, times: [] }, ...over })

beforeEach(async () => {
  db = await createTestDb()
  const k = await generateVapidKeys()
  env = { DB: db, VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey, VAPID_SUBJECT: 'mailto:test@example.com' }
  clock = EVENING
  sent = []
  reply = 201
})

describe('push API', () => {
  it('gives the public key, or null when not set up', async () => {
    expect((await call('GET', '/api/push/key')).body.publicKey).toBe(env.VAPID_PUBLIC_KEY)
    env = { DB: db }
    expect((await call('GET', '/api/push/key')).body.publicKey).toBeNull()
    expect((await subscribe(await device())).status).toBe(503)
  })

  it('refuses addresses that are not push services, and bad keys or zones', async () => {
    const d = await device()
    expect((await subscribe({ ...d, subscription: { ...d.subscription, endpoint: 'https://example.com/hook' } })).status).toBe(400)
    expect((await subscribe({ ...d, subscription: { ...d.subscription, keys: { p256dh: 'short', auth: 'x' } } })).status).toBe(400)
    expect((await subscribe(d, { timeZone: 'Mars/Olympus' })).status).toBe(400)
    expect((await subscribe(d, { checkIn: { on: true, time: '8pm' } })).status).toBe(400)
  })

  it('subscribes, updates in place and unsubscribes', async () => {
    const d = await device()
    expect((await subscribe(d)).status).toBe(200)
    expect((await subscribe(d, { checkIn: { on: true, time: '21:00' } })).status).toBe(200)
    const rows = await db.prepare('SELECT check_in_time FROM push_subs').all<{ check_in_time: string }>()
    expect(rows.results).toEqual([{ check_in_time: '21:00' }])
    expect((await call('POST', '/api/push/unsubscribe', { endpoint: d.subscription.endpoint })).status).toBe(200)
    expect((await db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>())!.n).toBe(0)
  })

  it('sends a test message the device can read', async () => {
    const d = await device()
    await subscribe(d)
    expect((await call('POST', '/api/push/test', { endpoint: d.subscription.endpoint })).status).toBe(200)
    expect(sent).toHaveLength(1)
    expect((await d.read(sent[0].body)).title).toBe('Studyboard')
    expect((await call('POST', '/api/push/test', { endpoint: 'https://fcm.googleapis.com/fcm/send/unknown' })).status).toBe(404)
  })

  it('drops an expired device when the test is refused with 410', async () => {
    const d = await device()
    await subscribe(d)
    reply = 410
    expect((await call('POST', '/api/push/test', { endpoint: d.subscription.endpoint })).status).toBe(410)
    expect((await db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>())!.n).toBe(0)
  })
})

describe('push cron', () => {
  it('sends the check-in once, at 8 pm local time', async () => {
    const d = await device()
    await subscribe(d)
    expect(await runPushCron(env, new Date(EVENING - 10 * 60000), fetcher)).toMatchObject({ checked: 1, sent: 0 })
    expect(await runPushCron(env, new Date(EVENING), fetcher)).toMatchObject({ sent: 1 })
    expect(await d.read(sent[0].body)).toMatchObject({ title: 'Daily check-in', url: '#/today' })
    expect(sent[0].headers.Topic).toBe('checkin')
    expect(await runPushCron(env, new Date(EVENING + 5 * 60000), fetcher)).toMatchObject({ sent: 0 })
  })

  it('skips the check-in on a day you already checked in', async () => {
    const d = await device()
    await subscribe(d)
    await call('POST', '/api/push/checked-in', { endpoint: d.subscription.endpoint, date: '2026-12-08' })
    expect(await runPushCron(env, new Date(EVENING), fetcher)).toMatchObject({ sent: 0 })
  })

  it('sends wind-down at the times the app sent', async () => {
    const d = await device()
    const at = EVENING + 60 * 60000
    await subscribe(d, { checkIn: { on: false, time: '20:00' }, windDown: { on: true, times: [{ at, bed: '21:35' }, { at: 1, bed: '21:00' }] } })
    expect(await runPushCron(env, new Date(at + 60000), fetcher)).toMatchObject({ sent: 1 })
    expect(await d.read(sent[0].body)).toMatchObject({ title: 'Time to wind down', body: 'Aim for bed around 9:35 pm.' })
    expect(await runPushCron(env, new Date(at + 6 * 60000), fetcher)).toMatchObject({ sent: 0 })
  })

  it('removes devices the push service says are gone, and retries other failures', async () => {
    const a = await device('https://fcm.googleapis.com/fcm/send/a')
    const b = await device('https://web.push.apple.com/b')
    await subscribe(a); await subscribe(b)
    reply = 500
    expect(await runPushCron(env, new Date(EVENING), fetcher)).toMatchObject({ sent: 0, failed: 2, removed: 0 })
    reply = 410
    expect(await runPushCron(env, new Date(EVENING + 5 * 60000), fetcher)).toMatchObject({ removed: 2 })
    expect((await db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>())!.n).toBe(0)
  })

  it('does nothing without keys', async () => {
    await subscribe(await device())
    expect(await runPushCron({ DB: db }, new Date(EVENING), fetcher)).toEqual({ checked: 0, sent: 0, removed: 0, failed: 0 })
  })
})
