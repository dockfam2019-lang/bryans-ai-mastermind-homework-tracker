// The Academy API. Runs as a Cloudflare Pages Function (functions/api/[[path]].ts) on D1.
// Kept free of Cloudflare-only imports so the same code is tested in Node against real SQLite.
import { academyWeek, capScore, displayNameProblem } from '../domain/academy'
import { addDays } from '../domain/dates'
import { fetchGoogleJwks, verifyGoogleIdToken, type JwksFetcher } from './google'
import { readSubscribe, saveSubscription, vapidKeys, type SubscribeBody } from './push'
import { defaultFetcher, sendPush, type Fetcher } from './webpush'

// ---------- the small slice of D1 this uses ----------

export interface D1Stmt {
  bind(...values: unknown[]): D1Stmt
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface D1Like {
  prepare(sql: string): D1Stmt
  batch(stmts: D1Stmt[]): Promise<unknown>
}

export interface Env {
  DB: D1Like
  /** OAuth client id from Google Cloud. Sign-in is off until it is set. */
  GOOGLE_CLIENT_ID?: string
  /** "1" allows a no-Google test sign-in, and only on localhost. Never set this in production. */
  DEV_LOGIN?: string
  /** Push notifications are off until both keys are set (see docs/PUSH.md). The private key is a secret. */
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
}

export interface Deps { jwks: JwksFetcher; now: () => number; pushFetch?: Fetcher }
const defaultDeps: Deps = { jwks: fetchGoogleJwks, now: () => Date.now() }

// ---------- helpers ----------

const COOKIE = 'sb_session'
const SESSION_DAYS = 30
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O or 1/I

class HttpError extends Error { constructor(public status: number, message: string) { super(message) } }

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })

function randomCode(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

function cookieOf(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie') ?? ''
  for (const part of raw.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

const sessionCookie = (token: string, maxAge: number) => `${COOKIE}=${token}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`

async function body<T>(req: Request): Promise<T> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) throw new HttpError(415, 'Send JSON.')
  try { return (await req.json()) as T } catch { throw new HttpError(400, 'That request could not be read.') }
}

const isLocal = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1'

/** Fixed-window rate limit stored in D1. */
async function limit(db: D1Like, bucket: string, max: number, windowMs: number, now: number) {
  const row = await db.prepare('SELECT count, window_start FROM rate_limits WHERE bucket = ?').bind(bucket).first<{ count: number; window_start: number }>()
  if (!row || now - row.window_start >= windowMs) {
    await db.prepare('INSERT INTO rate_limits (bucket, count, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET count = 1, window_start = excluded.window_start').bind(bucket, now).run()
    return
  }
  if (row.count >= max) throw new HttpError(429, 'Too many requests. Try again later.')
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE bucket = ?').bind(bucket).run()
}

interface UserRow { id: string; display_name: string | null; grade: number | null; joined_at: number | null; friend_code: string }

async function currentUser(req: Request, db: D1Like, now: number): Promise<UserRow | null> {
  const token = cookieOf(req, COOKIE)
  if (!token) return null
  return db.prepare('SELECT u.id, u.display_name, u.grade, u.joined_at, u.friend_code FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(token), now).first<UserRow>()
}

async function requireUser(req: Request, db: D1Like, now: number) {
  const u = await currentUser(req, db, now)
  if (!u) throw new HttpError(401, 'Sign in first.')
  return u
}
async function requireJoined(req: Request, db: D1Like, now: number) {
  const u = await requireUser(req, db, now)
  if (!u.joined_at) throw new HttpError(403, 'Join the leaderboard first.')
  return u
}

async function signIn(db: D1Like, sub: string, now: number): Promise<Response> {
  let user = await db.prepare('SELECT id FROM users WHERE google_sub = ?').bind(sub).first<{ id: string }>()
  if (!user) {
    user = { id: crypto.randomUUID() }
    await db.prepare('INSERT INTO users (id, google_sub, friend_code, created_at) VALUES (?, ?, ?, ?)').bind(user.id, sub, randomCode(8), now).run()
  }
  const token = randomCode(16) + crypto.randomUUID().replace(/-/g, '')
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?').bind(user.id, now),
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), user.id, now + SESSION_DAYS * 86400000),
  ])
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token, SESSION_DAYS * 86400) })
}

const todayUtc = (now: number) => new Date(now).toISOString().slice(0, 10)
/** The current week, plus last week for two days after it ends (so a Sunday-night check-in still counts). */
function weekAllowed(week: string, now: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || academyWeek(week) !== week) return false
  const t = todayUtc(now)
  return week >= academyWeek(addDays(t, -2)) && week <= academyWeek(addDays(t, 1))
}
const currentWeek = (now: number) => academyWeek(todayUtc(now))

// ---------- leaderboard ----------

interface BoardRow { id: string; name: string; grade: number | null; xp: number; focusMin: number; onTime: number; streak: number }

async function board(db: D1Like, me: UserRow, scope: string, week: string) {
  let where = ''
  const params: unknown[] = [week]
  if (scope === 'grade') {
    if (!me.grade) throw new HttpError(400, 'Add your grade in your profile to see your grade.')
    where = 'AND u.grade = ?'; params.push(me.grade)
  } else if (scope.startsWith('class:')) {
    const classId = scope.slice(6)
    const member = await db.prepare('SELECT 1 AS ok FROM class_members WHERE class_id = ? AND user_id = ?').bind(classId, me.id).first()
    if (!member) throw new HttpError(403, 'You are not in that class.')
    where = 'AND u.id IN (SELECT user_id FROM class_members WHERE class_id = ?)'; params.push(classId)
  } else if (scope === 'friends') {
    where = 'AND (u.id = ? OR u.id IN (SELECT a.friend_id FROM friend_links a JOIN friend_links b ON b.user_id = a.friend_id AND b.friend_id = a.user_id WHERE a.user_id = ?))'
    params.push(me.id, me.id)
  } else if (scope !== 'school') throw new HttpError(400, 'Unknown leaderboard.')

  const { results } = await db.prepare(
    `SELECT u.id, u.display_name AS name, u.grade, s.xp, s.focus_min AS focusMin, s.on_time AS onTime, s.streak
     FROM weekly_scores s JOIN users u ON u.id = s.user_id
     WHERE s.week = ? AND u.joined_at IS NOT NULL ${where}
     ORDER BY s.xp DESC, s.focus_min DESC, u.display_name ASC LIMIT 100`).bind(...params).all<BoardRow>()
  const rows = results.map((r, i) => ({ rank: i + 1, name: r.name, grade: r.grade, xp: r.xp, focusMin: r.focusMin, onTime: r.onTime, streak: r.streak, me: r.id === me.id }))
  let mine = rows.find((r) => r.me) ?? null
  if (!mine) {
    const s = await db.prepare('SELECT xp, focus_min AS focusMin, on_time AS onTime, streak FROM weekly_scores WHERE user_id = ? AND week = ?').bind(me.id, week).first<{ xp: number; focusMin: number; onTime: number; streak: number }>()
    if (s) {
      const ahead = await db.prepare(
        `SELECT COUNT(*) AS n FROM weekly_scores s JOIN users u ON u.id = s.user_id
         WHERE s.week = ? AND u.joined_at IS NOT NULL ${where} AND (s.xp > ? OR (s.xp = ? AND s.focus_min > ?))`).bind(...params, s.xp, s.xp, s.focusMin).first<{ n: number }>()
      mine = { rank: (ahead?.n ?? 0) + 1, name: me.display_name ?? '', grade: me.grade, ...s, me: true }
    }
  }
  return { week, scope, rows, me: mine }
}

// ---------- router ----------

export async function handle(req: Request, env: Env, deps: Deps = defaultDeps): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, '')
  const method = req.method
  const now = deps.now()
  const db = env.DB
  const devLogin = env.DEV_LOGIN === '1' && isLocal(url)
  try {
    // cross-site requests may not change anything
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = req.headers.get('origin')
      if (origin && origin !== url.origin) throw new HttpError(403, 'Cross-site request blocked.')
    }

    if (path === '/api/config' && method === 'GET') return json({ googleClientId: env.GOOGLE_CLIENT_ID || null, devLogin })

    if (path === '/api/auth/google' && method === 'POST') {
      if (!env.GOOGLE_CLIENT_ID) throw new HttpError(503, 'Google sign-in is not set up yet.')
      await limit(db, `auth:${req.headers.get('cf-connecting-ip') ?? 'local'}`, 30, 3600000, now)
      const { credential } = await body<{ credential?: string }>(req)
      if (!credential) throw new HttpError(400, 'Missing sign-in token.')
      let sub: string
      try { sub = (await verifyGoogleIdToken(credential, env.GOOGLE_CLIENT_ID, deps.jwks, Math.floor(now / 1000))).sub } catch { throw new HttpError(401, 'That sign-in could not be verified. Try again.') }
      return signIn(db, `google:${sub}`, now)
    }

    if (path === '/api/auth/dev' && method === 'POST') {
      if (!devLogin) throw new HttpError(404, 'Not found.')
      const { who } = await body<{ who?: string }>(req)
      return signIn(db, `dev:${(who ?? 'tester').slice(0, 40)}`, now)
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const token = cookieOf(req, COOKIE)
      if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run()
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) })
    }

    if (path === '/api/me' && method === 'GET') {
      const u = await currentUser(req, db, now)
      if (!u) return json({ signedIn: false })
      return json({ signedIn: true, joined: !!u.joined_at, displayName: u.display_name, grade: u.grade, friendCode: u.friend_code, week: currentWeek(now) })
    }

    if (path === '/api/me/join' && method === 'POST') {
      const u = await requireUser(req, db, now)
      const b = await body<{ displayName?: string; grade?: number | null; consent?: boolean }>(req)
      if (b.consent !== true) throw new HttpError(400, 'Please confirm the age and sharing question.')
      const name = (b.displayName ?? '').trim()
      const problem = displayNameProblem(name)
      if (problem) throw new HttpError(400, problem)
      const grade = b.grade == null ? null : Number(b.grade)
      if (grade !== null && !(Number.isInteger(grade) && grade >= 1 && grade <= 12)) throw new HttpError(400, 'Grade must be 1 to 12.')
      await db.prepare('UPDATE users SET display_name = ?, grade = ?, joined_at = COALESCE(joined_at, ?) WHERE id = ?').bind(name, grade, now, u.id).run()
      return json({ ok: true })
    }

    if (path === '/api/me' && method === 'PATCH') {
      const u = await requireJoined(req, db, now)
      const b = await body<{ displayName?: string; grade?: number | null }>(req)
      const name = b.displayName === undefined ? u.display_name : b.displayName.trim()
      const problem = displayNameProblem(name ?? '')
      if (problem) throw new HttpError(400, problem)
      const grade = b.grade === undefined ? u.grade : b.grade === null ? null : Number(b.grade)
      if (grade !== null && !(Number.isInteger(grade) && grade >= 1 && grade <= 12)) throw new HttpError(400, 'Grade must be 1 to 12.')
      await db.prepare('UPDATE users SET display_name = ?, grade = ? WHERE id = ?').bind(name, grade, u.id).run()
      return json({ ok: true })
    }

    if (path === '/api/me' && method === 'DELETE') {
      const u = await requireUser(req, db, now)
      // everything about this person goes, in one transaction
      await db.batch([
        db.prepare('DELETE FROM weekly_scores WHERE user_id = ?').bind(u.id),
        db.prepare('DELETE FROM class_members WHERE user_id = ?').bind(u.id),
        db.prepare('DELETE FROM friend_links WHERE user_id = ? OR friend_id = ?').bind(u.id, u.id),
        db.prepare('UPDATE classes SET created_by = NULL WHERE created_by = ?').bind(u.id),
        db.prepare('DELETE FROM classes WHERE id NOT IN (SELECT class_id FROM class_members)'),
        db.prepare('DELETE FROM rate_limits WHERE bucket = ?').bind(`scores:${u.id}`),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
        db.prepare('DELETE FROM users WHERE id = ?').bind(u.id),
      ])
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) })
    }

    if (path === '/api/scores' && method === 'PUT') {
      const u = await requireJoined(req, db, now)
      await limit(db, `scores:${u.id}`, 120, 86400000, now)
      const b = await body<{ week?: string; xp?: number; focusMin?: number; onTime?: number; streak?: number }>(req)
      if (!b.week || !weekAllowed(b.week, now)) throw new HttpError(400, 'Only this week (and last week, until Tuesday) can be updated.')
      const s = capScore({ xp: b.xp ?? 0, focusMin: b.focusMin ?? 0, onTime: b.onTime ?? 0, streak: b.streak ?? 0 })
      await db.prepare(`INSERT INTO weekly_scores (user_id, week, xp, focus_min, on_time, streak, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, week) DO UPDATE SET xp = excluded.xp, focus_min = excluded.focus_min, on_time = excluded.on_time, streak = excluded.streak, updated_at = excluded.updated_at`)
        .bind(u.id, b.week, s.xp, s.focusMin, s.onTime, s.streak, now).run()
      return json({ ok: true, saved: { week: b.week, ...s } })
    }

    if (path === '/api/leaderboard' && method === 'GET') {
      const u = await requireJoined(req, db, now)
      const week = url.searchParams.get('week') || currentWeek(now)
      if (academyWeek(week) !== week) throw new HttpError(400, 'Not a week.')
      return json(await board(db, u, url.searchParams.get('scope') || 'school', week))
    }

    if (path === '/api/standings' && method === 'GET') {
      const u = await requireJoined(req, db, now)
      const week = url.searchParams.get('week') || currentWeek(now)
      const { results } = await db.prepare(
        `SELECT c.id, c.name, COUNT(*) AS members, COUNT(s.user_id) AS active, COALESCE(SUM(s.focus_min), 0) AS focus,
                MAX(CASE WHEN cm.user_id = ? THEN 1 ELSE 0 END) AS mine
         FROM classes c JOIN class_members cm ON cm.class_id = c.id JOIN users u ON u.id = cm.user_id AND u.joined_at IS NOT NULL
         LEFT JOIN weekly_scores s ON s.user_id = cm.user_id AND s.week = ?
         GROUP BY c.id HAVING members >= 2
         ORDER BY (COALESCE(SUM(s.focus_min), 0) * 1.0 / MAX(COUNT(s.user_id), 1)) DESC, c.name LIMIT 20`).bind(u.id, week).all<{ id: string; name: string; members: number; active: number; focus: number; mine: number }>()
      return json({ week, classes: results.map((c, i) => ({ rank: i + 1, id: c.id, name: c.name, members: c.members, active: c.active, focusMin: c.focus, perPerson: Math.round(c.focus / Math.max(c.active, 1)), mine: c.mine === 1 })) })
    }

    if (path === '/api/classes' && method === 'GET') {
      const u = await requireJoined(req, db, now)
      const { results } = await db.prepare(
        `SELECT c.id, c.name, c.join_code AS code, (SELECT COUNT(*) FROM class_members x WHERE x.class_id = c.id) AS members
         FROM classes c JOIN class_members m ON m.class_id = c.id WHERE m.user_id = ? ORDER BY c.name`).bind(u.id).all()
      return json({ classes: results })
    }

    if (path === '/api/classes' && method === 'POST') {
      const u = await requireJoined(req, db, now)
      await limit(db, `classes:${u.id}`, 10, 86400000, now)
      const { name } = await body<{ name?: string }>(req)
      const n = (name ?? '').trim()
      const problem = displayNameProblem(n)
      if (problem) throw new HttpError(400, problem.replace('name', 'class name'))
      const id = crypto.randomUUID()
      const code = randomCode(6)
      await db.batch([
        db.prepare('INSERT INTO classes (id, name, join_code, created_by, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, n, code, u.id, now),
        db.prepare('INSERT INTO class_members (class_id, user_id) VALUES (?, ?)').bind(id, u.id),
      ])
      return json({ id, name: n, code })
    }

    if (path === '/api/classes/join' && method === 'POST') {
      const u = await requireJoined(req, db, now)
      await limit(db, `join:${u.id}`, 30, 3600000, now)
      const { code } = await body<{ code?: string }>(req)
      const c = await db.prepare('SELECT id, name FROM classes WHERE join_code = ?').bind((code ?? '').trim().toUpperCase()).first<{ id: string; name: string }>()
      if (!c) throw new HttpError(404, 'No class has that code.')
      await db.prepare('INSERT OR IGNORE INTO class_members (class_id, user_id) VALUES (?, ?)').bind(c.id, u.id).run()
      return json({ id: c.id, name: c.name })
    }

    const leave = path.match(/^\/api\/classes\/([\w-]+)\/leave$/)
    if (leave && method === 'POST') {
      const u = await requireJoined(req, db, now)
      await db.batch([
        db.prepare('DELETE FROM class_members WHERE class_id = ? AND user_id = ?').bind(leave[1], u.id),
        db.prepare('DELETE FROM classes WHERE id = ? AND id NOT IN (SELECT class_id FROM class_members)').bind(leave[1]),
      ])
      return json({ ok: true })
    }

    if (path === '/api/friends' && method === 'GET') {
      const u = await requireJoined(req, db, now)
      const q = (sql: string, ...params: unknown[]) => db.prepare(sql).bind(...params).all<{ id: string; name: string }>().then((r) => r.results)
      const [friends, incoming, outgoing] = await Promise.all([
        q(`SELECT x.id, x.display_name AS name FROM friend_links a JOIN friend_links b ON b.user_id = a.friend_id AND b.friend_id = a.user_id JOIN users x ON x.id = a.friend_id WHERE a.user_id = ? ORDER BY name`, u.id),
        q(`SELECT x.id, x.display_name AS name FROM friend_links a JOIN users x ON x.id = a.user_id WHERE a.friend_id = ? AND NOT EXISTS (SELECT 1 FROM friend_links b WHERE b.user_id = ? AND b.friend_id = a.user_id) AND x.joined_at IS NOT NULL ORDER BY name`, u.id, u.id),
        q(`SELECT x.id, x.display_name AS name FROM friend_links a JOIN users x ON x.id = a.friend_id WHERE a.user_id = ? AND NOT EXISTS (SELECT 1 FROM friend_links b WHERE b.user_id = a.friend_id AND b.friend_id = ?) ORDER BY name`, u.id, u.id),
      ])
      return json({ friends, incoming, outgoing })
    }

    if (path === '/api/friends' && method === 'POST') {
      const u = await requireJoined(req, db, now)
      await limit(db, `friends:${u.id}`, 30, 3600000, now)
      const b = await body<{ code?: string; id?: string }>(req)
      const other = b.id
        ? await db.prepare('SELECT id, display_name AS name FROM users WHERE id = ? AND joined_at IS NOT NULL').bind(b.id).first<{ id: string; name: string }>()
        : await db.prepare('SELECT id, display_name AS name FROM users WHERE friend_code = ? AND joined_at IS NOT NULL').bind((b.code ?? '').trim().toUpperCase()).first<{ id: string; name: string }>()
      if (!other) throw new HttpError(404, 'No one has that friend code.')
      if (other.id === u.id) throw new HttpError(400, 'That is your own code.')
      await db.prepare('INSERT OR IGNORE INTO friend_links (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(u.id, other.id, now).run()
      const mutual = await db.prepare('SELECT 1 AS ok FROM friend_links WHERE user_id = ? AND friend_id = ?').bind(other.id, u.id).first()
      return json({ name: other.name, mutual: !!mutual })
    }

    const unfriend = path.match(/^\/api\/friends\/([\w-]+)$/)
    if (unfriend && method === 'DELETE') {
      const u = await requireJoined(req, db, now)
      await db.prepare('DELETE FROM friend_links WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').bind(u.id, unfriend[1], unfriend[1], u.id).run()
      return json({ ok: true })
    }

    // ---------- push notifications (no sign-in: the device's push endpoint identifies it) ----------

    if (path === '/api/push/key' && method === 'GET') {
      const keys = vapidKeys(env)
      return json({ publicKey: keys ? keys.publicKey : null })
    }

    if (path === '/api/push/subscribe' && method === 'POST') {
      if (!vapidKeys(env)) throw new HttpError(503, 'Notifications are not set up on the server yet.')
      await limit(db, `push:${req.headers.get('cf-connecting-ip') ?? 'local'}`, 60, 3600000, now)
      const read = readSubscribe(await body<SubscribeBody>(req), now)
      if ('error' in read) throw new HttpError(400, read.error)
      await saveSubscription(db, read.row, now)
      return json({ ok: true })
    }

    if (path === '/api/push/checked-in' && method === 'POST') {
      const b = await body<{ endpoint?: string; date?: string }>(req)
      if (!b.endpoint || !/^\d{4}-\d{2}-\d{2}$/.test(b.date ?? '')) throw new HttpError(400, 'Missing endpoint or date.')
      await db.prepare('UPDATE push_subs SET last_check_in = ?, updated_at = ? WHERE endpoint = ?').bind(b.date, now, b.endpoint).run()
      return json({ ok: true })
    }

    if (path === '/api/push/unsubscribe' && method === 'POST') {
      const b = await body<{ endpoint?: string }>(req)
      if (!b.endpoint) throw new HttpError(400, 'Missing endpoint.')
      await db.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(b.endpoint).run()
      return json({ ok: true })
    }

    if (path === '/api/push/test' && method === 'POST') {
      const keys = vapidKeys(env)
      if (!keys) throw new HttpError(503, 'Notifications are not set up on the server yet.')
      const b = await body<{ endpoint?: string }>(req)
      const row = b.endpoint ? await db.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE endpoint = ?').bind(b.endpoint).first<{ endpoint: string; p256dh: string; auth: string }>() : null
      if (!row) throw new HttpError(404, 'This device is not signed up for notifications. Turn them on again.')
      await limit(db, `pushtest:${await sha256(row.endpoint)}`, 5, 3600000, now)
      const status = await sendPush(row, { title: 'Studyboard', body: 'Notifications are working. You will get your check-in and wind-down reminders here.', url: '#/settings', tag: 'test' }, keys, Math.floor(now / 1000), deps.pushFetch ?? defaultFetcher, { ttlSec: 600, urgency: 'high' })
      if (status === 404 || status === 410) {
        await db.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(row.endpoint).run()
        throw new HttpError(410, 'This device’s notification sign-up has expired. Turn notifications on again.')
      }
      if (status < 200 || status >= 300) throw new HttpError(502, `The push service said no (${status}). Try again in a minute.`)
      return json({ ok: true })
    }

    throw new HttpError(404, 'Not found.')
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Something went wrong on our side.' }, 500)
  }
}
