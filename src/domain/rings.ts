// Today's three rings: Focus (school focus time), Life (a hobby or a workout) and Rest (last night's sleep).
// They fill up; they never empty or turn red. A day without a ring closed is just a day.
import { DEFAULT_SLEEP_HOURS, hoursMinutes, latestFor } from './health'
import { DEFAULT_STUDY_MINUTES } from './scheduler'
import type { FocusSession, GymSession, LocalDate, Log, Settings, SleepLog } from './types'

export interface Ring {
  id: 'focus' | 'life' | 'rest'
  label: string
  /** 0 to 1, capped. */
  progress: number
  /** Short status, such as "45m of 2h". */
  text: string
  closed: boolean
}

export function dailyRings(args: {
  today: LocalDate
  focusSessions: FocusSession[]
  logs: Log[]
  gym: GymSession[]
  sleep: SleepLog[]
  settings: Pick<Settings, 'studyMinutesPerDay' | 'sleepHours'>
}): Ring[] {
  const { today } = args
  const focusGoal = args.settings.studyMinutesPerDay ?? DEFAULT_STUDY_MINUTES
  const focusMin = args.focusSessions.filter((f) => f.localDate === today && f.targetType !== 'hobby').reduce((s, f) => s + f.minutes, 0)
  const lifeCount = args.logs.filter((l) => l.localDate === today).length + args.gym.filter((g) => g.localDate === today).length
  const night = latestFor(args.sleep, today)
  const sleepGoal = Math.round((args.settings.sleepHours ?? DEFAULT_SLEEP_HOURS) * 60)
  const cap = (x: number) => Math.max(0, Math.min(1, x))
  return [
    { id: 'focus', label: 'Focus', progress: cap(focusMin / focusGoal), text: `${hoursMinutes(focusMin)} of ${hoursMinutes(focusGoal)}`, closed: focusMin >= focusGoal },
    { id: 'life', label: 'Life', progress: cap(lifeCount), text: lifeCount === 0 ? 'a hobby or a workout' : lifeCount === 1 ? '1 thing for you' : `${lifeCount} things for you`, closed: lifeCount >= 1 },
    { id: 'rest', label: 'Rest', progress: night ? cap(night.minutes / sleepGoal) : 0, text: night ? `${hoursMinutes(night.minutes)} of ${hoursMinutes(sleepGoal)}` : 'log last night', closed: !!night && night.minutes >= sleepGoal },
  ]
}
