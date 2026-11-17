// Sleep and gym. Pure functions. Times are local HH:mm; a night is filed under the date you woke up.
// Language stays neutral: nothing here scores a night as good or bad.
import { addDays, dueAt, minutesOfDay } from './dates'
import { classesOn } from './schedule'
import { computeStreak, weekProgress, type StreakResult } from './streaks'
import type { Course, FocusSession, GymSession, GymSet, GymSplit, Hobby, LocalDate, Log, MoodCheckin, Pause, Settings, SleepLog, TimeOfDay } from './types'

// ---------- shared helpers ----------

export const pad2 = (n: number) => String(n).padStart(2, '0')
const toHM = (min: number): TimeOfDay => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}` }

/** Minutes asleep from bedtime to wake, crossing midnight when needed. */
export function sleepMinutes(bedtime: TimeOfDay, wake: TimeOfDay): number {
  return (minutesOfDay(wake) - minutesOfDay(bedtime) + 1440) % 1440
}

/** "7h 40m" */
export function hoursMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** The most recently saved row for a date. */
export function latestFor<T extends { localDate: LocalDate; updatedAt: number }>(rows: T[], date: LocalDate): T | undefined {
  let best: T | undefined
  for (const r of rows) if (r.localDate === date && (!best || r.updatedAt > best.updatedAt)) best = r
  return best
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

// ---------- sleep ----------

export const DEFAULT_SLEEP_HOURS = 8
export const DEFAULT_PREP_MIN = 60
export const DEFAULT_WIND_DOWN_MIN = 30
export const DEFAULT_WAKE: TimeOfDay = '07:00'
export const RESTED: [1 | 2 | 3 | 4 | 5, string][] = [[1, 'Very tired'], [2, 'Tired'], [3, 'Okay'], [4, 'Rested'], [5, 'Very rested']]

/**
 * Typical bedtime and wake from the last 14 logged nights (median, so one late night does not move it).
 * Bedtimes before noon count as after midnight, so 23:30 and 00:30 average to midnight, not noon.
 */
export function typicalSleep(logs: SleepLog[], today: LocalDate, fallback: { bedtime: TimeOfDay; wake: TimeOfDay }): { bedtime: TimeOfDay; wake: TimeOfDay } {
  const from = addDays(today, -14)
  const recent = logs.filter((l) => l.localDate > from && l.localDate <= today)
  if (recent.length === 0) return fallback
  const beds = recent.map((l) => { const m = minutesOfDay(l.bedtime); return m < 720 ? m + 1440 : m })
  return { bedtime: toHM(median(beds)), wake: toHM(median(recent.map((l) => minutesOfDay(l.wake)))) }
}

export interface SleepGoal {
  /** The morning this goal is for. */
  wakeDate: LocalDate
  wake: TimeOfDay
  bedtime: TimeOfDay
  windDown: TimeOfDay
  wakeAt: Date
  bedAt: Date
  windDownAt: Date
  /** Why this wake time: the first class, or the usual wake time on a day without class. */
  reason: string
  sleepMin: number
}

type SleepSettings = Pick<Settings, 'sleepHours' | 'morningPrepMin' | 'windDownMin' | 'sleepWake' | 'rotationStart'>

/** Works backward from the first class on `wakeDate`: wake = class minus prep, bed = wake minus sleep, wind down before that. */
export function sleepGoal(courses: Course[], wakeDate: LocalDate, s: SleepSettings): SleepGoal {
  const first = classesOn(courses, wakeDate, s.rotationStart)[0]
  const prep = s.morningPrepMin ?? DEFAULT_PREP_MIN
  const sleepMin = Math.round((s.sleepHours ?? DEFAULT_SLEEP_HOURS) * 60)
  const windMin = s.windDownMin ?? DEFAULT_WIND_DOWN_MIN
  const wake = first ? toHM(minutesOfDay(first.meeting.start) - prep) : (s.sleepWake ?? DEFAULT_WAKE)
  const wakeAt = dueAt(wakeDate, wake)
  const bedAt = new Date(wakeAt.getTime() - sleepMin * 60000)
  const windDownAt = new Date(bedAt.getTime() - windMin * 60000)
  const hm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  return {
    wakeDate, wake, bedtime: hm(bedAt), windDown: hm(windDownAt), wakeAt, bedAt, windDownAt, sleepMin,
    reason: first ? `${first.course.name} at ${first.meeting.start}` : 'no class, so your usual wake time',
  }
}

/** The next goal whose wake-up is still ahead (tonight's, or this morning's when it is after midnight). */
export function nextSleepGoal(now: Date, today: LocalDate, courses: Course[], s: SleepSettings): SleepGoal {
  const morning = sleepGoal(courses, today, s)
  return morning.wakeAt > now ? morning : sleepGoal(courses, addDays(today, 1), s)
}

export interface SleepNight { date: LocalDate; log?: SleepLog }
export interface SleepSummary { nights: SleepNight[]; logged: number; avgMinutes: number | null; avgRested: number | null }

/** The last `days` nights ending today, oldest first. */
export function sleepSummary(logs: SleepLog[], today: LocalDate, days = 7): SleepSummary {
  const nights = Array.from({ length: days }, (_, i) => { const date = addDays(today, i - days + 1); return { date, log: latestFor(logs, date) } })
  const logged = nights.filter((n) => n.log).map((n) => n.log!)
  const rated = logged.filter((l) => l.rested)
  return {
    nights,
    logged: logged.length,
    avgMinutes: logged.length ? Math.round(logged.reduce((s, l) => s + l.minutes, 0) / logged.length) : null,
    avgRested: rated.length ? Math.round((rated.reduce((s, l) => s + l.rested!, 0) / rated.length) * 10) / 10 : null,
  }
}

export const LONG_NIGHT_MIN = 7 * 60
/** Nights needed on each side (7h+ and under 7h) before a pattern is shown. */
export const MIN_NIGHTS_EACH = 4

export interface SleepPattern {
  nights: number
  /** Percent more (or less, if negative) focus on days after 7h+; null when there is not enough data. */
  focusPct: number | null
  focusLong: number
  focusShort: number
  moodLong: number | null
  moodShort: number | null
}

/** Compares the day after 7+ hours with the day after less. A pattern in your own data, not a rule. */
export function sleepPattern(sleep: SleepLog[], moods: MoodCheckin[], focus: FocusSession[]): SleepPattern {
  const dates = [...new Set(sleep.map((l) => l.localDate))]
  const nights = dates.map((d) => latestFor(sleep, d)!)
  const focusOn = new Map<LocalDate, number>()
  for (const f of focus) focusOn.set(f.localDate, (focusOn.get(f.localDate) ?? 0) + f.minutes)
  const moodOn = new Map(moods.map((m) => [m.localDate, m.mood]))
  const long = nights.filter((n) => n.minutes >= LONG_NIGHT_MIN)
  const short = nights.filter((n) => n.minutes < LONG_NIGHT_MIN)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const focusLong = avg(long.map((n) => focusOn.get(n.localDate) ?? 0))
  const focusShort = avg(short.map((n) => focusOn.get(n.localDate) ?? 0))
  const enough = long.length >= MIN_NIGHTS_EACH && short.length >= MIN_NIGHTS_EACH
  const moodsFor = (xs: SleepLog[]) => xs.map((n) => moodOn.get(n.localDate)).filter((m): m is NonNullable<typeof m> => m !== undefined)
  const ml = moodsFor(long)
  const ms = moodsFor(short)
  const moodEnough = ml.length >= MIN_NIGHTS_EACH && ms.length >= MIN_NIGHTS_EACH
  return {
    nights: nights.length,
    focusPct: enough && focusShort > 0 ? Math.round(((focusLong - focusShort) / focusShort) * 100) : enough && focusLong > 0 ? 100 : enough ? 0 : null,
    focusLong: Math.round(focusLong), focusShort: Math.round(focusShort),
    moodLong: moodEnough ? Math.round(avg(ml) * 10) / 10 : null,
    moodShort: moodEnough ? Math.round(avg(ms) * 10) / 10 : null,
  }
}

// ---------- gym ----------

export const DEFAULT_GYM_PER_WEEK = 3
export const SPLITS: { id: GymSplit; label: string; suggest: string[] }[] = [
  { id: 'push', label: 'Push', suggest: ['Bench press', 'Overhead press', 'Incline dumbbell press', 'Dips', 'Tricep pushdown', 'Lateral raise'] },
  { id: 'pull', label: 'Pull', suggest: ['Deadlift', 'Pull-up', 'Barbell row', 'Lat pulldown', 'Face pull', 'Bicep curl'] },
  { id: 'legs', label: 'Legs', suggest: ['Squat', 'Romanian deadlift', 'Leg press', 'Lunge', 'Leg curl', 'Calf raise'] },
  { id: 'upper', label: 'Upper', suggest: ['Bench press', 'Barbell row', 'Overhead press', 'Pull-up', 'Bicep curl', 'Tricep pushdown'] },
  { id: 'lower', label: 'Lower', suggest: ['Squat', 'Romanian deadlift', 'Leg press', 'Leg curl', 'Calf raise'] },
  { id: 'full', label: 'Full body', suggest: ['Squat', 'Bench press', 'Deadlift', 'Overhead press', 'Pull-up'] },
  { id: 'custom', label: 'Custom', suggest: [] },
]
export const splitLabel = (s: Pick<GymSession, 'split' | 'label'>) => (s.split === 'custom' && s.label?.trim()) || SPLITS.find((x) => x.id === s.split)?.label || 'Workout'

/** Exercise names match regardless of case and spacing ("bench press" = "Bench  Press"). */
export const exerciseKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** Estimated one-rep max (Epley). Used to compare sets with different reps. */
export const est1RM = (s: GymSet) => (s.reps <= 1 ? s.weight : s.weight * (1 + s.reps / 30))

export interface PersonalRecord { key: string; name: string; set: GymSet; date: LocalDate; sessionId: string }

/** Best set per exercise, by estimated one-rep max; ties go to the earlier one (the first time you hit it). */
export function personalRecords(sessions: GymSession[]): Map<string, PersonalRecord> {
  const out = new Map<string, PersonalRecord>()
  const ordered = [...sessions].sort((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt - b.createdAt)
  for (const s of ordered) {
    for (const ex of s.exercises) {
      const key = exerciseKey(ex.name)
      if (!key) continue
      for (const set of ex.sets) {
        if (set.reps <= 0 || set.weight <= 0) continue
        const cur = out.get(key)
        if (!cur || est1RM(set) > est1RM(cur.set)) out.set(key, { key, name: ex.name.trim(), set, date: s.localDate, sessionId: s.id })
      }
    }
  }
  return out
}

/** Exercises in `next` that beat an earlier best. A first-ever log is not counted as a record to beat. */
export function newRecords(previous: GymSession[], next: GymSession): PersonalRecord[] {
  const before = personalRecords(previous)
  const after = personalRecords([...previous.filter((s) => s.id !== next.id), next])
  const out: PersonalRecord[] = []
  for (const [key, rec] of after) {
    const old = before.get(key)
    if (rec.sessionId === next.id && old && old.sessionId !== next.id && est1RM(rec.set) > est1RM(old.set)) out.push(rec)
  }
  return out
}

/** Gym as a habit: the same forgiving weekly streak and progress the hobbies use. */
export function gymHabit(sessions: GymSession[], pauses: Pause[], today: LocalDate, weekStart: 0 | 1, perWeek = DEFAULT_GYM_PER_WEEK): { streak: StreakResult; week: { value: number; target: number }; minutes: number } {
  const hobby: Hobby = { id: '__gym', name: 'Gym', icon: '', color: '', cadence: { kind: 'perWeek', times: perWeek }, createdAt: 0, updatedAt: 0 }
  const logs: Log[] = sessions.map((s) => ({ id: s.id, hobbyId: hobby.id, localDate: s.localDate, at: s.createdAt, durationMin: s.minutes, createdAt: s.createdAt, updatedAt: s.updatedAt }))
  const vacation = pauses.filter((p) => p.hobbyId === '*')
  const p = weekProgress(hobby, logs, today, weekStart)
  const from = addDays(today, -6)
  return {
    streak: computeStreak({ hobby, logs, pauses: vacation, today, weekStart }),
    week: { value: p.value, target: p.target },
    minutes: sessions.filter((s) => s.localDate >= from).reduce((t, s) => t + (s.minutes ?? 0), 0),
  }
}

/** Minutes for the balance chart: what was entered, or about 4 minutes a set when no time was given. */
export const gymMinutes = (s: GymSession) => s.minutes ?? Math.max(20, s.exercises.reduce((t, e) => t + e.sets.length, 0) * 4)
