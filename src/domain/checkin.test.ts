import { describe, expect, it } from 'vitest'
import { buildCheckIn, checkInDue, checkInIcs } from './checkin'
import type { Assignment, Attendance, Course, Hobby, Log, Pause } from './types'

const base = { createdAt: 0, updatedAt: 0 }
const asg = (over: Partial<Assignment>): Assignment => ({ ...base, id: 'a', courseId: 'c', title: 'Work', dueDate: '2026-11-13', type: 'homework', priority: 2, status: 'todo', subtasks: [], tags: [], attachmentIds: [], ...over })
const hobby = (over: Partial<Hobby>): Hobby => ({ ...base, id: 'h', name: 'Guitar', icon: '🎸', color: '#fff', cadence: { kind: 'daily' }, ...over })
const course: Course = { ...base, id: 'c', name: 'Algebra II', color: '#fff', schedule: { kind: 'weekly', meetings: [{ days: [5], start: '09:00', end: '10:00' }, { days: [5], start: '13:00', end: '14:00' }] } }
// Friday Nov 13 2026, 8:30 pm local
const fri = new Date(2026, 10, 13, 20, 30)
const empty = { assignments: [] as Assignment[], courses: [] as Course[], hobbies: [] as Hobby[], logs: [] as Log[], pauses: [] as Pause[], attendance: [] as Attendance[], moods: [] }

describe('buildCheckIn', () => {
  it('asks about overdue, due today and in-progress work, not later or finished work', () => {
    const plan = buildCheckIn({ ...empty, now: fri, assignments: [
      asg({ id: 'late', dueDate: '2026-11-10' }),
      asg({ id: 'today', dueDate: '2026-11-13', dueTime: '23:00' }),
      asg({ id: 'doing', dueDate: '2026-11-20', status: 'doing' }),
      asg({ id: 'later', dueDate: '2026-11-20' }),
      asg({ id: 'done', dueDate: '2026-11-13', status: 'done' }),
    ] })
    expect(plan.assignments.map((a) => a.id)).toEqual(['late', 'today', 'doing'])
  })

  it('lists hobbies expected today, skipping paused, archived and off-day ones, and notes ones already logged', () => {
    const plan = buildCheckIn({ ...empty, now: fri,
      hobbies: [hobby({ id: 'daily' }), hobby({ id: 'mon', cadence: { kind: 'weekdays', days: [1] } }), hobby({ id: 'paused' }), hobby({ id: 'old', archived: true }), hobby({ id: 'weekly', cadence: { kind: 'perWeek', times: 3 } })],
      pauses: [{ ...base, id: 'p', hobbyId: 'paused', kind: 'pause', start: '2026-11-01' }],
      logs: [{ ...base, id: 'l', hobbyId: 'weekly', localDate: '2026-11-13', at: 0 }],
    })
    expect(plan.hobbies.map((r) => [r.hobby.id, r.loggedToday])).toEqual([['daily', false], ['weekly', true]])
  })

  it('starts attendance at on time, keeps what is saved, and lists each class once', () => {
    const plan = buildCheckIn({ ...empty, now: fri, courses: [course],
      attendance: [{ ...base, id: 'x', eventType: 'devotional', localDate: '2026-11-13', status: 'late' }],
    })
    expect(plan.attendance.map((r) => [r.key, r.initial])).toEqual([['devotional', 'late'], ['school', 'on-time'], ['class:c', 'on-time']])
  })

  it('fills last night from what is logged, else the typical night, else the goal for this morning', () => {
    const night = (localDate: string, bedtime: string, wake: string) => ({ ...base, id: localDate, localDate, bedtime, wake, minutes: 0 })
    // no class on file: usual wake 07:00, 8 hours
    expect(buildCheckIn({ ...empty, now: fri }).sleepDefault).toEqual({ bedtime: '23:00', wake: '07:00' })
    // Algebra II meets Friday at 09:00: wake 08:00, bed 00:00
    expect(buildCheckIn({ ...empty, now: fri, courses: [course] }).sleepDefault).toEqual({ bedtime: '00:00', wake: '08:00' })
    expect(buildCheckIn({ ...empty, now: fri, sleep: [night('2026-11-10', '00:30', '07:15')] }).sleepDefault).toEqual({ bedtime: '00:30', wake: '07:15' })
    const plan = buildCheckIn({ ...empty, now: fri, sleep: [night('2026-11-10', '00:30', '07:15'), night('2026-11-13', '22:00', '06:00')] })
    expect(plan.sleepLastNight?.id).toBe('2026-11-13')
    expect(plan.sleepDefault).toEqual({ bedtime: '22:00', wake: '06:00' })
  })

  it('skips devotional and school on weekends', () => {
    const plan = buildCheckIn({ ...empty, now: new Date(2026, 10, 14, 20, 0) })
    expect(plan.attendance).toEqual([])
  })
})

describe('checkInDue', () => {
  it('is due after the check-in time until it is done or skipped for the day', () => {
    expect(checkInDue(new Date(2026, 10, 13, 19, 59), {})).toBe(false)
    expect(checkInDue(new Date(2026, 10, 13, 20, 0), {})).toBe(true)
    expect(checkInDue(fri, { lastCheckIn: '2026-11-13' })).toBe(false)
    expect(checkInDue(fri, { checkInSkipped: '2026-11-13' })).toBe(false)
    expect(checkInDue(fri, { lastCheckIn: '2026-11-12' })).toBe(true)
    expect(checkInDue(new Date(2026, 10, 13, 18, 0), { checkInTime: '17:30' })).toBe(true)
  })
})

describe('checkInIcs', () => {
  it('writes one daily repeating event with an alarm at the chosen local time', () => {
    const ics = checkInIcs('21:15', 'https://example.test/#/checkin', fri)
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('DTSTART:20261113T211500')
    expect(ics).toContain('RRULE:FREQ=DAILY')
    expect(ics).toContain('BEGIN:VALARM')
    expect(ics).toContain('TRIGGER:PT0M')
    expect(ics).toContain('UID:daily-checkin@studyboard')
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true)
  })
})
