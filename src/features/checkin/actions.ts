import { markCheckedIn } from '../../net/push'
import { repo } from '../../data'
import { makeLog } from '../../domain/hobbies'
import type { AttendanceChoice, CheckInPlan } from '../../domain/checkin'
import { sleepMinutes } from '../../domain/health'
import type { Assignment, Attendance, GymSplit, Log, MoodCheckin, Settings, SleepLog, TimeOfDay } from '../../domain/types'
import { showToast } from '../../ui/toast'
import { SCORES_CHANGED } from '../../net/useScoreSync'

export const OPEN_CHECKIN_EVENT = 'studyboard:checkin'
export const openCheckIn = () => window.dispatchEvent(new CustomEvent(OPEN_CHECKIN_EVENT))

export interface CheckInAnswers {
  doneIds: Set<string>
  hobbyIds: Set<string>
  attendance: Record<string, AttendanceChoice>
  mood: MoodCheckin['mood'] | null
  /** A workout to add today, or null for none. */
  gym: { split: GymSplit; minutes: number } | null
  /** Last night's sleep, or null to leave it unlogged. */
  sleep: { bedtime: TimeOfDay; wake: TimeOfDay; rested?: SleepLog['rested'] } | null
}

/** Saves the whole check-in, marks today as done, and offers one Undo that puts everything back. */
export async function saveCheckIn(plan: CheckInPlan, answers: CheckInAnswers, settings: Settings, now = new Date()) {
  const undo: (() => Promise<unknown>)[] = []
  let count = 0

  for (const a of plan.assignments) {
    if (!answers.doneIds.has(a.id)) continue
    const before: Assignment = a
    await repo.assignments.put({ ...a, status: 'done', progress: 1, completedAt: now.getTime() })
    undo.push(() => repo.assignments.put(before))
    count++
  }

  for (const { hobby, loggedToday } of plan.hobbies) {
    if (loggedToday || !answers.hobbyIds.has(hobby.id)) continue
    const log: Log = await repo.logs.put(makeLog(hobby.id, now))
    undo.push(() => repo.logs.remove(log.id))
    count++
  }

  for (const row of plan.attendance) {
    const choice = answers.attendance[row.key] ?? null
    const prev: Attendance | undefined = row.existing
    if (choice === (prev?.status ?? null)) continue
    if (choice === null) {
      if (prev) { await repo.attendance.remove(prev.id); undo.push(() => repo.attendance.put(prev)) }
      continue
    }
    const saved = await repo.attendance.put({ ...(prev ?? {}), eventType: row.eventType, courseId: row.courseId, localDate: plan.today, status: choice })
    undo.push(() => (prev ? repo.attendance.put(prev) : repo.attendance.remove(saved.id)))
    count++
  }

  if (answers.mood !== null && answers.mood !== plan.mood?.mood) {
    const prev = plan.mood
    const saved = await repo.moods.put({ ...(prev ?? {}), localDate: plan.today, mood: answers.mood })
    undo.push(() => (prev ? repo.moods.put(prev) : repo.moods.remove(saved.id)))
    count++
  }

  if (answers.gym) {
    const g = await repo.gym.put({ localDate: plan.today, split: answers.gym.split, minutes: answers.gym.minutes, exercises: [] })
    undo.push(() => repo.gym.remove(g.id))
    count++
  }

  const prevSleep = plan.sleepLastNight
  if (answers.sleep && (answers.sleep.bedtime !== prevSleep?.bedtime || answers.sleep.wake !== prevSleep?.wake || (answers.sleep.rested ?? prevSleep?.rested) !== prevSleep?.rested)) {
    const { bedtime, wake } = answers.sleep
    const rested = answers.sleep.rested ?? prevSleep?.rested
    const saved = await repo.sleep.put({ ...(prevSleep ?? {}), localDate: plan.today, bedtime, wake, minutes: sleepMinutes(bedtime, wake), rested })
    undo.push(() => (prevSleep ? repo.sleep.put(prevSleep) : repo.sleep.remove(saved.id)))
    count++
  }

  const prevSettings = settings
  await repo.settings.put({ ...settings, lastCheckIn: plan.today, checkInSkipped: undefined })
  markCheckedIn(plan.today)
  undo.push(() => repo.settings.put(prevSettings))

  window.dispatchEvent(new CustomEvent(SCORES_CHANGED))
  showToast(count === 0 ? 'Checked in. Nothing to change today.' : `Checked in. ${count} ${count === 1 ? 'thing' : 'things'} logged.`, {
    actionLabel: 'Undo',
    onAction: () => { void (async () => { for (const fn of undo.reverse()) await fn() })() },
  })
}

export async function skipCheckIn(settings: Settings, today: string) {
  await repo.settings.put({ ...settings, checkInSkipped: today })
}
