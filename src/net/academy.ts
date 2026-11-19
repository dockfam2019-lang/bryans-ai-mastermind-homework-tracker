// Talks to the Academy API (same site, /api). Nothing is sent unless the person has joined:
// the "joined" flag below is only set after they opt in, and cleared when they leave or sign out.
import { useEffect, useState } from 'react'
import { repo } from '../data'
import { academyWeek, weeklyScore, type WeeklyScore } from '../domain/academy'
import { addDays, toLocalDate, weekday } from '../domain/dates'
import { DEFAULT_GYM_PER_WEEK, gymHabit } from '../domain/health'
import { computeStreak } from '../domain/streaks'

export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: body !== undefined ? { 'content-type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError(0, 'Could not reach the Academy server. Check your connection.')
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) {
    if (res.status === 401) setJoined(false)
    throw new ApiError(res.status, data.error ?? `Request failed (${res.status}).`)
  }
  return data
}

export interface Me { signedIn: boolean; joined?: boolean; displayName?: string | null; grade?: number | null; friendCode?: string; week?: string }
export interface Config { googleClientId: string | null; devLogin: boolean }
export interface BoardRow { rank: number; name: string; grade: number | null; xp: number; focusMin: number; onTime: number; streak: number; me: boolean }
export interface Board { week: string; scope: string; rows: BoardRow[]; me: BoardRow | null }
export interface ClassInfo { id: string; name: string; code: string; members: number }
export interface Standing { rank: number; id: string; name: string; members: number; active: number; focusMin: number; perPerson: number; mine: boolean }
export interface Person { id: string; name: string }

// ---------- opt-in flag (this device only) ----------

const JOINED = 'studyboard-academy-joined'
const SENT = 'studyboard-academy-sent'
export function isJoined(): boolean { try { return localStorage.getItem(JOINED) === '1' } catch { return false } }
export function setJoined(on: boolean) {
  try {
    if (on) localStorage.setItem(JOINED, '1')
    else { localStorage.removeItem(JOINED); localStorage.removeItem(SENT) }
  } catch { /* storage unavailable */ }
}

// ---------- score upload ----------

/** This week's score (and last week's on Monday and Tuesday) from what is on this device. */
export async function localScores(now = new Date()): Promise<WeeklyScore[]> {
  const [assignments, focusSessions, logs, attendance, readingItems, hobbies, pauses, gym, sleep, settings] = await Promise.all([
    repo.assignments.all(), repo.focusSessions.all(), repo.logs.all(), repo.attendance.all(), repo.readingItems.all(),
    repo.hobbies.all(), repo.pauses.all(), repo.gym.all(), repo.sleep.all(), repo.settings.get('main'),
  ])
  const today = toLocalDate(now)
  const weekStart = settings?.weekStart ?? 0
  const streaks = hobbies.filter((h) => !h.archived).map((h) => computeStreak({ hobby: h, logs, pauses, today, weekStart }))
  const gymStreak = gymHabit(gym, pauses, today, weekStart, settings?.gymPerWeek ?? DEFAULT_GYM_PER_WEEK).streak
  const bestCurrentStreak = Math.max(0, gymStreak.current, ...streaks.map((s) => s.current))
  const bestStreak = Math.max(0, gymStreak.best, ...streaks.map((s) => s.best))
  const input = { assignments, focusSessions, logs, attendance, readingItems, gym, sleep, bestStreak, bestCurrentStreak, today, weekStart }
  const week = academyWeek(today)
  const out = [weeklyScore(input, week)]
  const wd = weekday(today)
  if (wd === 1 || wd === 2) out.push(weeklyScore(input, addDays(week, -7)))
  return out
}

let running: Promise<void> | null = null

/** Uploads this week's score if the person has joined and it changed since the last upload. Quiet on failure. */
export function syncScores(force = false): Promise<void> {
  if (!isJoined()) return Promise.resolve()
  running ??= (async () => {
    try {
      const scores = await localScores()
      let sent: Record<string, string> = {}
      try { sent = JSON.parse(localStorage.getItem(SENT) ?? '{}') } catch { /* ignore */ }
      for (const s of scores) {
        const key = JSON.stringify(s)
        if (!force && sent[s.week] === key) continue
        await api('PUT', '/scores', s)
        sent[s.week] = key
      }
      // keep only the last few weeks
      const keep = Object.fromEntries(Object.entries(sent).sort(([a], [b]) => b.localeCompare(a)).slice(0, 3))
      try { localStorage.setItem(SENT, JSON.stringify(keep)) } catch { /* ignore */ }
    } catch {
      // offline or signed out: the next sync tries again
    } finally {
      running = null
    }
  })()
  return running
}

// ---------- is the Academy switched on? ----------

const CONFIG_CACHE = 'studyboard-academy-config'
let configRequest: Promise<Config | null> | null = null

function cachedConfig(): Config | null {
  try { return JSON.parse(localStorage.getItem(CONFIG_CACHE) ?? 'null') } catch { return null }
}

/** The server's sign-in settings, fetched once per visit and remembered so the next visit knows at once. */
export function loadConfig(): Promise<Config | null> {
  configRequest ??= api<Config>('GET', '/config').then((c) => {
    try { localStorage.setItem(CONFIG_CACHE, JSON.stringify(c)) } catch { /* ignore */ }
    return c
  }).catch(() => cachedConfig())
  return configRequest
}

export const academyAvailable = (c: Config | null) => !!(c && (c.googleClientId || c.devLogin)) || isJoined()

/** True once sign-in is set up on the server (or this device already joined). Starts from the last known answer. */
export function useAcademyAvailable(): boolean {
  const [on, setOn] = useState(() => academyAvailable(cachedConfig()))
  useEffect(() => { let alive = true; void loadConfig().then((c) => { if (alive) setOn(academyAvailable(c)) }); return () => { alive = false } }, [])
  return on
}
