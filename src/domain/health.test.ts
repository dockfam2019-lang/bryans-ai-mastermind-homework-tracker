import { describe, expect, it } from 'vitest'
import { est1RM, gymHabit, hoursMinutes, MIN_NIGHTS_EACH, newRecords, nextSleepGoal, personalRecords, sleepGoal, sleepMinutes, sleepPattern, sleepSummary, splitLabel, typicalSleep } from './health'
import type { Course, FocusSession, GymSession, MoodCheckin, SleepLog } from './types'

const base = { createdAt: 0, updatedAt: 0 }
const night = (localDate: string, bedtime: string, wake: string, extra: Partial<SleepLog> = {}): SleepLog => ({ ...base, id: localDate + (extra.updatedAt ?? 0), localDate, bedtime, wake, minutes: sleepMinutes(bedtime, wake), ...extra })
const algebra: Course = { ...base, id: 'c', name: 'Algebra II', color: '#fff', schedule: { kind: 'weekly', meetings: [{ days: [1, 2, 3, 4, 5], start: '09:15', end: '10:15' }] } }

describe('sleep basics', () => {
  it('counts across midnight', () => {
    expect(sleepMinutes('22:30', '06:30')).toBe(480)
    expect(sleepMinutes('00:15', '07:00')).toBe(405)
  })
  it('formats hours and minutes', () => {
    expect(hoursMinutes(460)).toBe('7h 40m')
    expect(hoursMinutes(480)).toBe('8h')
    expect(hoursMinutes(45)).toBe('45m')
  })
})

describe('typicalSleep', () => {
  it('takes the median of recent nights, treating early-morning bedtimes as after midnight', () => {
    const logs = [night('2026-11-15', '23:30', '07:00'), night('2026-11-16', '00:30', '07:30'), night('2026-11-17', '00:00', '07:10'), night('2026-10-01', '20:00', '05:00')]
    expect(typicalSleep(logs, '2026-11-17', { bedtime: '22:00', wake: '06:00' })).toEqual({ bedtime: '00:00', wake: '07:10' })
  })
  it('falls back when nothing recent is logged', () => {
    expect(typicalSleep([], '2026-11-17', { bedtime: '22:00', wake: '06:00' })).toEqual({ bedtime: '22:00', wake: '06:00' })
  })
})

describe('sleepGoal', () => {
  it('works backward from the first class: wake = class - prep, bed = wake - sleep, wind down before', () => {
    // Wed Nov 18 2026, Algebra at 9:15
    const g = sleepGoal([algebra], '2026-11-18', {})
    expect(g).toMatchObject({ wake: '08:15', bedtime: '00:15', windDown: '23:45', reason: 'Algebra II at 09:15' })
    expect(g.bedAt.getDate()).toBe(18) // 00:15 on the 18th
    expect(g.windDownAt.getDate()).toBe(17)
  })
  it('uses settings and the usual wake time on days without class', () => {
    expect(sleepGoal([algebra], '2026-11-18', { sleepHours: 9, morningPrepMin: 45, windDownMin: 60 })).toMatchObject({ wake: '08:30', bedtime: '23:30', windDown: '22:30' })
    expect(sleepGoal([algebra], '2026-11-21', { sleepWake: '09:00' })).toMatchObject({ wake: '09:00', bedtime: '01:00', reason: 'no class, so your usual wake time' })
  })
  it('picks tonight in the evening, and this morning after midnight', () => {
    expect(nextSleepGoal(new Date(2026, 10, 17, 21, 0), '2026-11-17', [algebra], {}).wakeDate).toBe('2026-11-18')
    expect(nextSleepGoal(new Date(2026, 10, 18, 0, 40), '2026-11-18', [algebra], {}).wakeDate).toBe('2026-11-18')
  })
})

describe('sleepSummary', () => {
  it('averages the last 7 nights and the rested rating, newest entry per night', () => {
    const logs = [night('2026-11-17', '22:40', '06:30', { rested: 4 }), night('2026-11-16', '01:00', '07:00'), night('2026-11-16', '23:00', '07:00', { updatedAt: 5, rested: 3 }), night('2026-11-01', '22:30', '06:30')]
    const s = sleepSummary(logs, '2026-11-17')
    expect(s.nights).toHaveLength(7)
    expect(s.logged).toBe(2)
    expect(s.avgMinutes).toBe(475)
    expect(s.avgRested).toBe(3.5)
  })
})

describe('sleepPattern', () => {
  const days = (n: number, start: number) => Array.from({ length: n }, (_, i) => `2026-11-${String(start + i).padStart(2, '0')}`)
  const focus = (localDate: string, minutes: number): FocusSession => ({ ...base, id: localDate, targetType: 'assignment', targetId: 'a', localDate, startedAt: 0, minutes })
  const mood = (localDate: string, m: MoodCheckin['mood']): MoodCheckin => ({ ...base, id: localDate, localDate, mood: m })

  it('stays quiet until there are enough nights on both sides', () => {
    const logs = days(MIN_NIGHTS_EACH, 1).map((d) => night(d, '22:00', '07:00'))
    expect(sleepPattern(logs, [], []).focusPct).toBeNull()
  })

  it('compares focus and mood after 7h+ with after less', () => {
    const long = days(4, 1), short = days(4, 11)
    const logs = [...long.map((d) => night(d, '22:00', '07:00')), ...short.map((d) => night(d, '01:00', '07:00'))]
    const f = [...long.map((d) => focus(d, 60)), ...short.map((d) => focus(d, 40))]
    const m = [...long.map((d) => mood(d, 4)), ...short.map((d) => mood(d, 3))]
    expect(sleepPattern(logs, m, f)).toMatchObject({ focusPct: 50, focusLong: 60, focusShort: 40, moodLong: 4, moodShort: 3 })
  })
})

const session = (id: string, localDate: string, exercises: GymSession['exercises'], extra: Partial<GymSession> = {}): GymSession => ({ ...base, id, localDate, split: 'push', exercises, ...extra })

describe('personal records', () => {
  it('keeps the best set per exercise by estimated one-rep max, matching names loosely', () => {
    const prs = personalRecords([
      session('a', '2026-11-01', [{ name: 'Bench press', sets: [{ reps: 5, weight: 135 }, { reps: 3, weight: 155 }] }]),
      session('b', '2026-11-05', [{ name: 'bench  PRESS', sets: [{ reps: 8, weight: 140 }] }, { name: 'Dips', sets: [{ reps: 10, weight: 0 }] }]),
    ])
    expect(prs.get('bench press')).toMatchObject({ set: { reps: 8, weight: 140 }, date: '2026-11-05' })
    expect(prs.has('dips')).toBe(false) // bodyweight sets have nothing to compare
    expect(est1RM({ reps: 1, weight: 200 })).toBe(200)
  })

  it('reports beaten records, but not first-ever logs or equal sets', () => {
    const prev = [session('a', '2026-11-01', [{ name: 'Squat', sets: [{ reps: 5, weight: 185 }] }])]
    expect(newRecords(prev, session('b', '2026-11-08', [{ name: 'Squat', sets: [{ reps: 5, weight: 195 }] }, { name: 'Lunge', sets: [{ reps: 8, weight: 50 }] }])).map((r) => r.name)).toEqual(['Squat'])
    expect(newRecords(prev, session('c', '2026-11-08', [{ name: 'Squat', sets: [{ reps: 5, weight: 185 }] }]))).toEqual([])
  })
})

describe('gymHabit', () => {
  it('uses the forgiving weekly streak from hobbies', () => {
    // weeks start Sunday; Nov 17 2026 is a Tuesday
    const s = (id: string, d: string) => session(id, d, [], { minutes: 45 })
    const all = [s('1', '2026-11-02'), s('2', '2026-11-04'), s('3', '2026-11-06'), s('4', '2026-11-09'), s('5', '2026-11-11'), s('6', '2026-11-13'), s('7', '2026-11-16')]
    const h = gymHabit(all, [], '2026-11-17', 0, 3)
    expect(h.week).toEqual({ value: 1, target: 3 })
    expect(h.streak.unit).toBe('week')
    expect(h.streak.current).toBe(2)
    expect(h.minutes).toBe(135) // Nov 11, 13 and 16
  })
  it('names custom splits', () => {
    expect(splitLabel({ split: 'custom', label: 'Arms' })).toBe('Arms')
    expect(splitLabel({ split: 'legs' })).toBe('Legs')
  })
})
