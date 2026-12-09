// Game layer (opt-in). XP, levels, badges and weekly quests are all derived from your records,
// so there is nothing to lose: a missed day takes nothing away and no copy ever scolds.
import { addDays, startOfWeek, toLocalDate } from './dates'
import { sessionMinutes } from './streaks'
import type { Assignment, Attendance, FocusSession, GymSession, LocalDate, Log, ReadingItem, SleepLog, FoodEntry, JournalEntry, Metric, MetricLog } from './types'
import { dayValue, goalMet } from './metrics'

// gym and sleep earn XP for logging, never for how hard you trained or how long you slept
export const XP = { early: 25, onDay: 15, late: 10, perFocus25: 10, checkIn: 8, workout: 12, sleepLog: 4 } as const

export interface GameInput {
  assignments: Assignment[]
  focusSessions: FocusSession[]
  logs: Log[]
  attendance: Attendance[]
  readingItems: ReadingItem[]
  gym?: GymSession[]
  sleep?: SleepLog[]
  /** Life tracker data: quests and badges for these appear once you use them. */
  journal?: JournalEntry[]
  food?: FoodEntry[]
  metrics?: Metric[]
  metricLogs?: MetricLog[]
  /** Longest run, in periods, across all hobbies. */
  bestStreak: number
  today: LocalDate
  weekStart: 0 | 1
}

const completedDate = (a: Assignment): LocalDate | undefined => (a.completedAt ? toLocalDate(new Date(a.completedAt)) : undefined)

export function xpForAssignment(a: Assignment): number {
  if (a.status !== 'done') return 0
  const done = completedDate(a)
  if (!done) return XP.late
  if (done < a.dueDate) return XP.early
  if (done === a.dueDate) return XP.onDay
  return XP.late
}

export function computeXp(input: GameInput): number {
  const fromWork = input.assignments.reduce((s, a) => s + xpForAssignment(a), 0)
  const fromFocus = input.focusSessions.reduce((s, f) => s + Math.max(2, Math.round((f.minutes / 25) * XP.perFocus25)), 0)
  const fromHobbies = input.logs.length * XP.checkIn
  const fromGym = (input.gym?.length ?? 0) * XP.workout
  // one night per date counts, so editing a night never adds XP twice
  const fromSleep = new Set((input.sleep ?? []).map((s) => s.localDate)).size * XP.sleepLog
  return fromWork + fromFocus + fromHobbies + fromGym + fromSleep
}

/** Level n starts at 50 * n * (n - 1) XP: 0, 100, 300, 600, 1000... */
export function levelFor(xp: number): { level: number; floor: number; next: number; progress: number } {
  let level = 1
  while (xp >= 50 * (level + 1) * level) level++
  const floor = 50 * level * (level - 1)
  const next = 50 * (level + 1) * level
  return { level, floor, next, progress: (xp - floor) / (next - floor) }
}

export interface Badge {
  id: string
  title: string
  description: string
  progress: number
  target: number
  earned: boolean
}

export function computeBadges(input: GameInput): Badge[] {
  const done = input.assignments.filter((a) => a.status === 'done')
  const early = done.filter((a) => { const d = completedDate(a); return d !== undefined && d < a.dueDate }).length
  const onTime = input.attendance.filter((r) => r.status === 'on-time').length
  const finishedReading = input.readingItems.filter((r) => r.pagesRead >= r.totalPages).length
  const defs: [string, string, string, number, number][] = [
    ['first-step', 'First step', 'Finish your first assignment', done.length, 1],
    ['early-bird', 'Early bird', 'Finish 5 assignments a day or more early', early, 5],
    ['focus-10', 'In the zone', 'Complete 10 focus sessions', input.focusSessions.length, 10],
    ['streak-7', 'Steady', 'Reach a 7 day or 7 week hobby streak', input.bestStreak, 7],
    ['on-time-10', 'Right on time', 'Log 10 on-time arrivals', onTime, 10],
    ['bookworm', 'Bookworm', 'Finish a reading', finishedReading, 1],
    ['gym-10', 'Regular', 'Log 10 workouts', input.gym?.length ?? 0, 10],
    ['sleep-14', 'Night log', 'Log 14 nights of sleep', new Set((input.sleep ?? []).map((s) => s.localDate)).size, 14],
  ]
  // life tracker badges, shown once that part of the app is in use
  const journalDays = new Set((input.journal ?? []).filter((e) => e.text.trim() || e.gratitude.length).map((e) => e.localDate)).size
  const foodDays = new Set((input.food ?? []).map((f) => f.localDate)).size
  const goalDays = trackerGoalDays(input)
  if (input.journal?.length) defs.push(['journal-7', 'Storyteller', 'Write in your journal on 7 days', journalDays, 7])
  if (input.food?.length) defs.push(['food-7', 'Fuel log', 'Log food on 7 days', foodDays, 7])
  if (input.metrics?.length) defs.push(['tracker-20', 'Dialed in', 'Meet a tracker goal 20 times', goalDays, 20])
  return defs.map(([id, title, description, progress, target]) => ({ id, title, description, progress: Math.min(progress, target), target, earned: progress >= target }))
}

export interface Quest {
  id: string
  title: string
  progress: number
  target: number
  done: boolean
}

export function weeklyQuests(input: GameInput): Quest[] {
  const start = startOfWeek(input.today, input.weekStart)
  const end = addDays(start, 6)
  const inWeek = (d: LocalDate) => d >= start && d <= end
  const earlyThisWeek = input.assignments.filter((a) => { const d = completedDate(a); return a.status === 'done' && d !== undefined && inWeek(d) && d < a.dueDate }).length
  const checkIns = input.logs.filter((l) => inWeek(l.localDate)).length
  const focus = input.focusSessions.filter((f) => inWeek(f.localDate)).length
  const mk = (id: string, title: string, progress: number, target: number): Quest => ({ id, title, progress: Math.min(progress, target), target, done: progress >= target })
  const quests = [
    mk('early-3', 'Finish 3 assignments a day early', earlyThisWeek, 3),
    mk('hobby-5', 'Check in on your hobbies 5 times', checkIns, 5),
    mk('focus-3', 'Complete 3 focus sessions', focus, 3),
  ]
  // life challenges, once that part of the app is in use
  if (input.journal?.length) quests.push(mk('journal-4', 'Write in your journal on 4 days', new Set(input.journal.filter((e) => inWeek(e.localDate) && (e.text.trim() || e.gratitude.length)).map((e) => e.localDate)).size, 4))
  if (input.food?.length) quests.push(mk('food-5', 'Log what you eat on 5 days', new Set(input.food.filter((f) => inWeek(f.localDate)).map((f) => f.localDate)).size, 5))
  if (input.metrics?.length) quests.push(mk('tracker-10', 'Meet a tracker goal 10 times', trackerGoalDays(input, inWeek), 10))
  return quests
}

/** Tracker goals met, counted per tracker per day, optionally only on some days. */
function trackerGoalDays(input: GameInput, keep: (d: LocalDate) => boolean = () => true): number {
  let n = 0
  for (const m of input.metrics ?? []) {
    if (m.archived) continue
    const days = new Set((input.metricLogs ?? []).filter((l) => l.metricId === m.id && keep(l.localDate)).map((l) => l.localDate))
    for (const d of days) if (goalMet(m, dayValue(m, input.metricLogs ?? [], d))) n++
  }
  return n
}

export { sessionMinutes }
