// Which push reminders are due right now for one device. Pure, so the cron Worker's decisions are tested.
//
// Check-in: a fixed local time every day, so it is stored as a time plus the device's time zone and
// keeps working even if the app is not opened for weeks.
// Wind-down: depends on tomorrow's first class (and A/B rotation), so the app sends the exact times
// for the next two weeks whenever it opens. If it is not opened for two weeks, wind-down pushes stop.
import type { LocalDate, TimeOfDay } from './types'

/** Reminders arriving later than this after their time are skipped: no 3 am "time to wind down". */
export const LATE_LIMIT_MIN = 180

export interface WindDownTime { at: number; bed: TimeOfDay }

export interface PushRow {
  time_zone: string
  check_in_on: number
  check_in_time: TimeOfDay | null
  /** last local date a check-in push was sent, or the person checked in */
  last_check_in: LocalDate | null
  wind_down_on: number
  /** JSON list of WindDownTime */
  wind_downs: string | null
  last_wind_down_at: number | null
}

export interface DuePush {
  kind: 'checkin' | 'winddown'
  message: { title: string; body: string; url: string; tag: string }
  /** what to store once sent */
  update: { last_check_in?: LocalDate; last_wind_down_at?: number }
}

/** The local date and minute of the day in a time zone. Falls back to UTC for an unknown zone. */
export function localClock(now: Date, timeZone: string): { date: LocalDate; minutes: number } {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  } catch {
    return localClock(now, 'UTC')
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

const minutesOf = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const fmt12 = (t: TimeOfDay) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }

export function parseWindDowns(raw: string | null): WindDownTime[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw) as unknown
    if (!Array.isArray(list)) return []
    return list.filter((x): x is WindDownTime => !!x && typeof x.at === 'number' && typeof x.bed === 'string' && /^\d{2}:\d{2}$/.test(x.bed))
  } catch { return [] }
}

export function duePushes(row: PushRow, now: Date): DuePush[] {
  const out: DuePush[] = []
  if (row.check_in_on && row.check_in_time && /^\d{2}:\d{2}$/.test(row.check_in_time)) {
    const { date, minutes } = localClock(now, row.time_zone)
    const at = minutesOf(row.check_in_time)
    if (row.last_check_in !== date && minutes >= at && minutes < at + LATE_LIMIT_MIN) {
      out.push({ kind: 'checkin', message: { title: 'Daily check-in', body: 'How did today go? About 30 seconds.', url: '#/today', tag: 'checkin' }, update: { last_check_in: date } })
    }
  }
  if (row.wind_down_on) {
    const t = now.getTime()
    const due = parseWindDowns(row.wind_downs)
      .filter((w) => t >= w.at && t < w.at + LATE_LIMIT_MIN * 60000 && w.at !== row.last_wind_down_at)
      .sort((a, b) => b.at - a.at)[0]
    if (due) out.push({ kind: 'winddown', message: { title: 'Time to wind down', body: `Aim for bed around ${fmt12(due.bed)}.`, url: '#/life/sleep', tag: 'winddown' }, update: { last_wind_down_at: due.at } })
  }
  return out
}
