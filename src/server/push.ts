// Push notifications: saving a device's settings, and the cron run that sends what is due.
// The API routes live in api.ts; the cron entry point is workers/push-cron/index.ts.
import { duePushes, type PushRow, type WindDownTime } from '../domain/pushSchedule'
import { allowedEndpoint, defaultFetcher, sendPush, type Fetcher, type VapidKeys } from './webpush'
import type { D1Like } from './api'

export interface PushEnv {
  DB: D1Like
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  /** mailto: or https: contact that push services can reach about abuse */
  VAPID_SUBJECT?: string
}

export function vapidKeys(env: PushEnv): VapidKeys | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'https://studyboard-e7t.pages.dev' }
}

export interface SubscribeBody {
  subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  timeZone?: string
  checkIn?: { on?: boolean; time?: string }
  windDown?: { on?: boolean; times?: WindDownTime[] }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const B64URL = /^[A-Za-z0-9_-]+$/

/** Checks a subscribe request. Returns the row to store, or a reason it was refused. */
export type NewSub = Omit<PushRow, 'last_check_in' | 'last_wind_down_at'> & { endpoint: string; p256dh: string; auth: string }

export function readSubscribe(b: SubscribeBody, now: number): { row: NewSub } | { error: string } {
  const s = b.subscription
  const endpoint = s?.endpoint ?? ''
  const p256dh = s?.keys?.p256dh ?? ''
  const auth = s?.keys?.auth ?? ''
  if (!allowedEndpoint(endpoint)) return { error: 'That push address is not from a known push service.' }
  if (!B64URL.test(p256dh) || p256dh.length !== 87 || !B64URL.test(auth) || auth.length !== 22) return { error: 'The push keys look wrong. Try turning notifications off and on.' }
  const timeZone = (b.timeZone ?? '').slice(0, 64)
  try { new Intl.DateTimeFormat('en-US', { timeZone }) } catch { return { error: 'Unknown time zone.' } }
  if (!timeZone) return { error: 'Unknown time zone.' }
  const checkTime = b.checkIn?.time ?? '20:00'
  if (!TIME.test(checkTime)) return { error: 'Check-in time should look like 20:00.' }
  // keep the next two weeks only, in order
  const times = (b.windDown?.times ?? [])
    .filter((w) => w && typeof w.at === 'number' && Number.isFinite(w.at) && typeof w.bed === 'string' && TIME.test(w.bed) && w.at > now - 86400000 && w.at < now + 16 * 86400000)
    .sort((x, y) => x.at - y.at)
    .slice(0, 16)
    .map((w) => ({ at: Math.round(w.at), bed: w.bed }))
  return {
    row: {
      endpoint, p256dh, auth, time_zone: timeZone,
      check_in_on: b.checkIn?.on ? 1 : 0, check_in_time: checkTime,
      wind_down_on: b.windDown?.on ? 1 : 0, wind_downs: JSON.stringify(times),
    },
  }
}

export async function saveSubscription(db: D1Like, r: NewSub, now: number) {
  await db.prepare(`INSERT INTO push_subs (endpoint, p256dh, auth, time_zone, check_in_on, check_in_time, wind_down_on, wind_downs, fails, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone,
      check_in_on = excluded.check_in_on, check_in_time = excluded.check_in_time, wind_down_on = excluded.wind_down_on,
      wind_downs = excluded.wind_downs, fails = 0, updated_at = excluded.updated_at`)
    .bind(r.endpoint, r.p256dh, r.auth, r.time_zone, r.check_in_on, r.check_in_time, r.wind_down_on, r.wind_downs, now, now).run()
}

type StoredRow = PushRow & { endpoint: string; p256dh: string; auth: string; fails: number }

export interface CronResult { checked: number; sent: number; removed: number; failed: number }

const MAX_FAILS = 10

/** One cron run: sends every reminder that is due, records it, and drops dead subscriptions. */
export async function runPushCron(env: PushEnv, now: Date, fetcher: Fetcher = defaultFetcher): Promise<CronResult> {
  const keys = vapidKeys(env)
  const result: CronResult = { checked: 0, sent: 0, removed: 0, failed: 0 }
  if (!keys) return result
  const { results } = await env.DB.prepare('SELECT * FROM push_subs WHERE check_in_on = 1 OR wind_down_on = 1').all<StoredRow>()
  for (const row of results) {
    result.checked++
    for (const due of duePushes(row, now)) {
      let status: number
      try {
        status = await sendPush(row, due.message, keys, Math.floor(now.getTime() / 1000), fetcher, { topic: due.kind, ttlSec: 2 * 3600 })
      } catch {
        status = 0
      }
      if (status === 404 || status === 410) {
        await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(row.endpoint).run()
        result.removed++
        break
      }
      if (status >= 200 && status < 300) {
        result.sent++
        if (due.update.last_check_in) await env.DB.prepare('UPDATE push_subs SET last_check_in = ?, fails = 0 WHERE endpoint = ?').bind(due.update.last_check_in, row.endpoint).run()
        if (due.update.last_wind_down_at) await env.DB.prepare('UPDATE push_subs SET last_wind_down_at = ?, fails = 0 WHERE endpoint = ?').bind(due.update.last_wind_down_at, row.endpoint).run()
      } else {
        // try again on the next run; give up on a device that keeps failing
        result.failed++
        if (row.fails + 1 >= MAX_FAILS) { await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(row.endpoint).run(); result.removed++; break }
        await env.DB.prepare('UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?').bind(row.endpoint).run()
        row.fails++
      }
    }
  }
  return result
}
