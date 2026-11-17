// The daily check-in: one short screen that logs the whole day at once (finished work, hobbies,
// attendance and mood), plus a repeating calendar event so the phone's own calendar sends the reminder
// even when the app is closed. Attendance starts at "on time" so only the exceptions need a tap.
import { minutesOfDay, toLocalDate, weekday } from './dates'
import { fold } from './ics'
import { classesOn } from './schedule'
import { bucketize } from './status'
import { isPaused } from './streaks'
import { latestFor, sleepGoal, typicalSleep } from './health'
import type { Assignment, Attendance, Course, GymSession, Hobby, LocalDate, Log, MoodCheckin, Pause, Settings, SleepLog, TimeOfDay } from './types'

export const DEFAULT_CHECKIN_TIME: TimeOfDay = '20:00'

export type AttendanceChoice = Attendance['status'] | null

export interface AttendanceRow {
  key: string
  label: string
  eventType: Attendance['eventType']
  courseId?: string
  /** What is already saved for today, if anything. */
  existing?: Attendance
  /** Starting choice: what is saved, otherwise "on time". */
  initial: AttendanceChoice
}

export interface HobbyRow {
  hobby: Hobby
  /** Already checked in today, so there is nothing to add. */
  loggedToday: boolean
}

export interface CheckInPlan {
  today: LocalDate
  assignments: Assignment[]
  hobbies: HobbyRow[]
  attendance: AttendanceRow[]
  mood?: MoodCheckin
  /** Workouts already logged today. */
  gymToday: GymSession[]
  /** Last night, if already logged (filed under today, the wake-up date). */
  sleepLastNight?: SleepLog
  /** Starting times for last night: what is logged, else your typical night, else this morning's goal. */
  sleepDefault: { bedtime: TimeOfDay; wake: TimeOfDay }
}

const isSchoolDay = (d: LocalDate) => { const w = weekday(d); return w !== 0 && w !== 6 }

function expectedToday(h: Hobby, today: LocalDate): boolean {
  return h.cadence.kind !== 'weekdays' || h.cadence.days.includes(weekday(today))
}

/** What to ask about today. Kept short on purpose: open work due by today, hobbies expected today, today's attendance and mood. */
export function buildCheckIn(args: {
  now: Date
  assignments: Assignment[]
  courses: Course[]
  hobbies: Hobby[]
  logs: Log[]
  pauses: Pause[]
  attendance: Attendance[]
  moods: MoodCheckin[]
  gym?: GymSession[]
  sleep?: SleepLog[]
  rotationStart?: LocalDate
  sleepSettings?: Pick<Settings, 'sleepHours' | 'morningPrepMin' | 'windDownMin' | 'sleepWake'>
}): CheckInPlan {
  const { now, courses, logs, pauses, attendance, moods, rotationStart } = args
  const gym = args.gym ?? []
  const sleep = args.sleep ?? []
  const today = toLocalDate(now)
  const { overdue, dueToday, upcoming } = bucketize(args.assignments, now)
  // anything already in progress counts too, so work finished early can be ticked off
  const inProgress = upcoming.filter((a) => a.status === 'doing')
  const assignments = [...overdue, ...dueToday, ...inProgress].slice(0, 10)

  const hobbies = args.hobbies
    .filter((h) => !h.archived && expectedToday(h, today) && !isPaused(today, h.id, pauses))
    .map((hobby) => ({ hobby, loggedToday: logs.some((l) => l.hobbyId === hobby.id && l.localDate === today) }))

  const rows: Omit<AttendanceRow, 'existing' | 'initial'>[] = []
  if (isSchoolDay(today)) {
    rows.push({ key: 'devotional', label: 'Devotional', eventType: 'devotional' })
    rows.push({ key: 'school', label: 'School', eventType: 'school' })
  }
  const seen = new Set<string>()
  for (const { course } of classesOn(courses, today, rotationStart)) {
    if (seen.has(course.id)) continue
    seen.add(course.id)
    rows.push({ key: `class:${course.id}`, label: course.name, eventType: 'class', courseId: course.id })
  }
  const attendanceRows = rows.map((r) => {
    const existing = attendance.find((a) => a.localDate === today && a.eventType === r.eventType && a.courseId === r.courseId)
    return { ...r, existing, initial: existing?.status ?? 'on-time' }
  })

  const sleepLastNight = latestFor(sleep, today)
  const goal = sleepGoal(courses, today, { ...args.sleepSettings, rotationStart })
  const sleepDefault = sleepLastNight ? { bedtime: sleepLastNight.bedtime, wake: sleepLastNight.wake } : typicalSleep(sleep, today, { bedtime: goal.bedtime, wake: goal.wake })
  return {
    today, assignments, hobbies, attendance: attendanceRows, mood: moods.find((m) => m.localDate === today),
    gymToday: gym.filter((g) => g.localDate === today),
    sleepLastNight,
    sleepDefault,
  }
}

/** True once the check-in time has passed today and it has not been done or skipped. */
export function checkInDue(now: Date, settings: Pick<Settings, 'checkInTime' | 'lastCheckIn' | 'checkInSkipped'>): boolean {
  const today = toLocalDate(now)
  if (settings.lastCheckIn === today || settings.checkInSkipped === today) return false
  const at = minutesOfDay(settings.checkInTime ?? DEFAULT_CHECKIN_TIME)
  return now.getHours() * 60 + now.getMinutes() >= at
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * A calendar file with one event that repeats every day at `time` and alerts when it starts.
 * The time is "floating" (no time zone), so it stays at 8 pm wherever the phone is.
 * The fixed UID means importing it again updates the same event in calendars that support it.
 */
export function checkInIcs(time: TimeOfDay, appUrl: string, now: Date = new Date()): string {
  const start = toLocalDate(now).replace(/-/g, '')
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
  const hhmm = time.replace(':', '')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studyboard//Check-in//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:daily-checkin@studyboard',
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}T${hhmm}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Studyboard check-in (30 seconds)',
    fold(`DESCRIPTION:Tick off what you finished\\, your hobbies\\, attendance and mood. Open: ${appUrl}`),
    fold(`URL:${appUrl}`),
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Studyboard check-in', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n') + '\r\n'
}

