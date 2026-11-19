// "Can I get it all done?" For each upcoming deadline, compares the open work due by then with the
// free time before it, and finds the exact day where it stops fitting.
//
// Free time for a day = waking hours (from the sleep goal) minus getting ready, minus a fixed
// allowance for meals, travel and downtime, minus classes, minus the usual gym and hobby time.
// Work is placed earliest deadline first into that free time. Anything that does not fit before its
// last study day is a shortfall on that deadline. Nothing here scolds: it says what does not fit.
import { addDays, diffDays, dueAt, fromLocalDate, minutesOfDay, weekday } from './dates'
import { DEFAULT_GYM_PER_WEEK, DEFAULT_PREP_MIN, DEFAULT_SLEEP_HOURS, gymMinutes, sleepGoal } from './health'
import { remainingMinutes } from './load'
import { classesOn } from './schedule'
import { lastStudyDay } from './scheduler'
import { sessionMinutes } from './streaks'
import type { Assignment, Course, GymSession, Hobby, LocalDate, Log, Settings } from './types'

/** Minutes a day kept for meals, travel, chores and rest, so free time is believable. */
export const LIFE_ALLOWANCE_MIN = 120
const DEFAULT_GYM_SESSION = 60

export type Status = 'green' | 'yellow' | 'red'

export interface DayCapacity {
  date: LocalDate
  /** Minutes free for schoolwork that day (for today, only what is left of it). */
  free: number
  classes: number
  habits: number
  /** Work placed on this day, earliest deadline first. */
  planned: number
  status: Status
}

export interface Cushion {
  dueDate: LocalDate
  titles: string[]
  /** Open work due by this date, in minutes (everything earlier included). */
  needed: number
  /** Free minutes from now through the last study day for this date. */
  available: number
  cushion: number
  status: Status
  /** First and last day counted as available, for "free Tue to Thu". */
  from: LocalDate
  to: LocalDate
}

export interface CapacityResult { days: DayCapacity[]; cushions: Cushion[]; firstProblem?: Cushion }

type CapacitySettings = Pick<Settings, 'sleepHours' | 'morningPrepMin' | 'windDownMin' | 'sleepWake' | 'rotationStart' | 'gymPerWeek'>

/** Usual minutes a day for each hobby and the gym, from their goals and your typical session length. */
export function habitMinutesOn(date: LocalDate, hobbies: Hobby[], logs: Log[], gym: GymSession[], s: CapacitySettings): number {
  let total = 0
  for (const h of hobbies.filter((x) => !x.archived)) {
    const mine = logs.filter((l) => l.hobbyId === h.id).slice(-20)
    const typical = mine.length ? mine.reduce((t, l) => t + sessionMinutes(l), 0) / mine.length : sessionMinutes({} as Log)
    const c = h.cadence
    if (c.kind === 'daily') total += typical
    else if (c.kind === 'weekdays') total += c.days.includes(weekday(date)) ? typical : 0
    else if (c.kind === 'perWeek') total += (c.times * typical) / 7
    else total += c.minutes / 7
  }
  const recent = gym.slice(-10)
  const gymSession = recent.length ? recent.reduce((t, g) => t + gymMinutes(g), 0) / recent.length : DEFAULT_GYM_SESSION
  if (gym.length > 0 || s.gymPerWeek) total += ((s.gymPerWeek ?? DEFAULT_GYM_PER_WEEK) * gymSession) / 7
  return Math.round(total)
}

function classMinutes(courses: Course[], date: LocalDate, rotationStart: LocalDate | undefined, afterMin = 0): number {
  return classesOn(courses, date, rotationStart).reduce((t, { meeting }) => {
    const start = Math.max(minutesOfDay(meeting.start), afterMin)
    return t + Math.max(0, minutesOfDay(meeting.end) - start)
  }, 0)
}

export function freeTimeOn(args: { date: LocalDate; today: LocalDate; now: Date; courses: Course[]; hobbies: Hobby[]; logs: Log[]; gym: GymSession[]; settings: CapacitySettings }): Omit<DayCapacity, 'planned' | 'status'> {
  const { date, today, now, courses, settings: s } = args
  const sleepMin = Math.round((s.sleepHours ?? DEFAULT_SLEEP_HOURS) * 60)
  const awake = 1440 - sleepMin
  const habits = habitMinutesOn(date, args.hobbies, args.logs, args.gym, s)
  const prep = s.morningPrepMin ?? DEFAULT_PREP_MIN
  if (date !== today) {
    const classes = classMinutes(courses, date, s.rotationStart)
    return { date, free: Math.max(0, Math.round(awake - prep - LIFE_ALLOWANCE_MIN - classes - habits)), classes, habits }
  }
  // today: only what is left between now and tonight's bedtime goal, with allowances scaled to the part of the day left
  const bedAt = sleepGoal(courses, addDays(today, 1), s).bedAt
  const left = Math.max(0, (bedAt.getTime() - now.getTime()) / 60000)
  const share = Math.min(1, left / awake)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const classes = classMinutes(courses, date, s.rotationStart, nowMin)
  const free = left - classes - LIFE_ALLOWANCE_MIN * share - habits * share
  return { date, free: Math.max(0, Math.round(free)), classes, habits: Math.round(habits * share) }
}

export function capacityCheck(args: {
  now: Date; today: LocalDate; assignments: Assignment[]; courses: Course[]; hobbies: Hobby[]; logs: Log[]; gym: GymSession[]
  settings: CapacitySettings; horizonDays?: number
}): CapacityResult {
  const { today, now } = args
  const horizon = args.horizonDays ?? 14
  const days: DayCapacity[] = Array.from({ length: horizon }, (_, i) => ({ ...freeTimeOn({ ...args, date: addDays(today, i) }), planned: 0, status: 'green' as Status }))
  const index = (d: LocalDate) => diffDays(today, d)

  // open work inside the horizon; past-due work counts as due today
  const open = args.assignments
    .filter((a) => a.status !== 'done' && remainingMinutes(a) > 0)
    .map((a) => {
      const studyBy = dueAt(a.dueDate, a.dueTime) < now ? today : lastStudyDay(a) < today ? today : lastStudyDay(a)
      return { a, studyBy, due: a.dueDate < today ? today : a.dueDate, minutes: remainingMinutes(a) }
    })
    .filter((x) => index(x.due) < horizon)
    .sort((x, y) => x.studyBy.localeCompare(y.studyBy) || dueAt(x.a.dueDate, x.a.dueTime).getTime() - dueAt(y.a.dueDate, y.a.dueTime).getTime())

  // earliest deadline first, filling each day's free time
  const room = days.map((d) => d.free)
  const short = new Map<LocalDate, number>() // by last study day, for the day dots
  const shortById = new Set<string>() // by assignment, for the deadline lines
  for (const x of open) {
    let need = x.minutes
    for (let i = 0; i <= index(x.studyBy) && need > 0; i++) {
      const take = Math.min(room[i], need)
      room[i] -= take; need -= take; days[i].planned += take
    }
    if (need > 0) { short.set(x.studyBy, (short.get(x.studyBy) ?? 0) + need); shortById.add(x.a.id) }
  }
  for (const d of days) d.status = short.has(d.date) ? 'red' : d.free > 0 && d.planned > d.free * 0.75 ? 'yellow' : d.planned > 0 && d.free === 0 ? 'red' : 'green'

  // one cushion per due date: everything due by then against the free time before it
  const dates = [...new Set(open.map((x) => x.due))].sort()
  const cushions: Cushion[] = dates.map((due) => {
    const upTo = open.filter((x) => x.due <= due)
    const studyBy = upTo.reduce((m, x) => (x.studyBy > m ? x.studyBy : m), today)
    const needed = upTo.reduce((t, x) => t + x.minutes, 0)
    const available = days.slice(0, index(studyBy) + 1).reduce((t, d) => t + d.free, 0)
    const cushion = available - needed
    const status: Status = cushion < 0 || upTo.some((x) => shortById.has(x.a.id)) ? 'red' : cushion < Math.max(60, needed * 0.25) ? 'yellow' : 'green'
    return { dueDate: due, titles: open.filter((x) => x.due === due).map((x) => x.a.title), needed, available, cushion, status, from: today, to: studyBy }
  })
  return { days, cushions, firstProblem: cushions.find((c) => c.status === 'red') }
}

/** "Tue to Thu", or "today" when the window is a single day. */
export function windowLabel(from: LocalDate, to: LocalDate, today: LocalDate): string {
  const name = (d: LocalDate) => (d === today ? 'today' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][fromLocalDate(d).getDay()])
  return from === to ? name(from) : `${name(from)} to ${name(to)}`
}
