// Push notifications on this device: turning them on and off, and keeping the server's copy of the
// reminder times current. Only the push address, the time zone, the check-in time and the next two
// weeks of wind-down times are sent; nothing about assignments, food, money or anything else.
import { addDays, toLocalDate } from '../domain/dates'
import { sleepGoal } from '../domain/health'
import { DEFAULT_CHECKIN_TIME } from '../domain/checkin'
import type { Course, Settings } from '../domain/types'

const KEY = 'studyboard-push'
interface Local { endpoint: string; sent: string; at: number }

function readLocal(): Local | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Local | null } catch { return null }
}
function writeLocal(v: Local | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY) } catch { /* storage unavailable */ }
}

/** True when this device has push turned on (as far as this browser knows). */
export const pushActive = () => readLocal() !== null

export type PushSupport = 'ok' | 'unsupported' | 'ios-install' | 'denied'

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  // iPhone and iPad only allow web push for apps added to the Home Screen (iOS 16.4+)
  if (ios && !standalone) return 'ios-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return 'ok'
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/push/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  let data: unknown = null
  try { data = await res.json() } catch { /* not JSON */ }
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? `The server answered ${res.status}.`)
  return data as T
}

/** The service worker, or null if there is none (for example in development) within a few seconds. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))])
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

/** What the server needs: when to send the check-in, and the next two weeks of wind-down times. */
export function pushPayload(settings: Settings, courses: Course[], now: Date) {
  const today = toLocalDate(now)
  const times = Array.from({ length: 15 }, (_, i) => sleepGoal(courses, addDays(today, i), settings))
    .filter((g) => g.windDownAt.getTime() > now.getTime() - 3 * 3600000)
    .slice(0, 14)
    .map((g) => ({ at: g.windDownAt.getTime(), bed: g.bedtime }))
  return {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    checkIn: { on: settings.pushCheckIn !== false, time: settings.checkInTime ?? DEFAULT_CHECKIN_TIME },
    windDown: { on: settings.pushWindDown !== false && settings.windDownReminder !== false, times },
  }
}

async function send(sub: PushSubscription, settings: Settings, courses: Course[]) {
  const json = sub.toJSON()
  const payload = pushPayload(settings, courses, new Date())
  await api('subscribe', { subscription: { endpoint: json.endpoint, keys: json.keys }, ...payload })
  // remember what was sent, minus the wind-down list (which shifts every day), to know when to resend
  writeLocal({ endpoint: sub.endpoint, sent: JSON.stringify({ ...payload, windDown: { ...payload.windDown, times: payload.windDown.times.length } }), at: Date.now() })
}

/** Turns push on. Call from a button press: browsers only ask for permission after a tap. */
export async function enablePush(settings: Settings, courses: Course[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const support = pushSupport()
  if (support === 'ios-install') return { ok: false, error: 'On iPhone, add Studyboard to your Home Screen first (Share, then Add to Home Screen), open it from there, and try again.' }
  if (support === 'unsupported') return { ok: false, error: 'This browser cannot get notifications when the app is closed.' }
  if (support === 'denied') return { ok: false, error: 'Notifications are blocked for this site. Allow them in your browser settings, then try again.' }
  try {
    const { publicKey } = await api<{ publicKey: string | null }>('key').catch(() => { throw new Error('Could not reach the Studyboard server. Check your connection and try again.') })
    if (!publicKey) return { ok: false, error: 'Notifications are not set up on the server yet.' }
    if ((await Notification.requestPermission()) !== 'granted') return { ok: false, error: 'Notifications were not allowed, so nothing changed.' }
    const reg = await registration()
    if (!reg) return { ok: false, error: 'The app’s offline helper is not running yet. Reload the page and try again.' }
    let sub = await reg.pushManager.getSubscription()
    const key = keyBytes(publicKey)
    // a subscription made with an older server key cannot be used: replace it
    const sameKey = sub?.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).every((b, i) => b === key[i])
    if (sub && !sameKey) { await sub.unsubscribe(); sub = null }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    await send(sub, settings, courses)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not turn on notifications.' }
  }
}

export async function disablePush(): Promise<void> {
  const local = readLocal()
  writeLocal(null)
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  const endpoint = sub?.endpoint ?? local?.endpoint
  await sub?.unsubscribe().catch(() => undefined)
  if (endpoint) await api('unsubscribe', { endpoint }).catch(() => undefined)
}

export async function sendTestPush(): Promise<void> {
  const local = readLocal()
  if (!local) throw new Error('Turn notifications on first.')
  await api('test', { endpoint: local.endpoint })
}

/**
 * Runs when the app opens and when settings or classes change: resends the reminder times if they
 * changed or are more than a day old (so the two-week wind-down list keeps rolling forward).
 */
export async function syncPush(settings: Settings, courses: Course[]): Promise<void> {
  const local = readLocal()
  if (!local) return
  const reg = await registration()
  if (!reg) return
  const sub = await reg.pushManager.getSubscription()
  if (!sub || Notification.permission !== 'granted') {
    // permission was taken back or the browser dropped the subscription
    writeLocal(null)
    await api('unsubscribe', { endpoint: local.endpoint }).catch(() => undefined)
    return
  }
  if (sub.endpoint !== local.endpoint) await api('unsubscribe', { endpoint: local.endpoint }).catch(() => undefined)
  const payload = pushPayload(settings, courses, new Date())
  const summary = JSON.stringify({ ...payload, windDown: { ...payload.windDown, times: payload.windDown.times.length } })
  const stale = Date.now() - local.at > 20 * 3600000
  if (sub.endpoint === local.endpoint && summary === local.sent && !stale) return
  await send(sub, settings, courses).catch(() => undefined)
}

/** After the check-in is saved: tells the server, so tonight's check-in reminder is not sent. */
export function markCheckedIn(date: string): void {
  const local = readLocal()
  if (!local) return
  void api('checked-in', { endpoint: local.endpoint, date }).catch(() => undefined)
}
