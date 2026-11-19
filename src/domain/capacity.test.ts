import { describe, expect, it } from 'vitest'
import { capacityCheck, freeTimeOn, habitMinutesOn, LIFE_ALLOWANCE_MIN, windowLabel } from './capacity'
import type { Assignment, Course, Hobby } from './types'

const z = { createdAt: 0, updatedAt: 0 }
const TODAY = '2026-11-17' // Tuesday
const morning = new Date(2026, 10, 17, 7, 0) // 7 am, before anything
const a = (id: string, dueDate: string, minutes: number, extra: Partial<Assignment> = {}): Assignment => ({ ...z, id, courseId: 'c', title: id, dueDate, type: 'homework', priority: 2, status: 'todo', estimatedMinutes: minutes, subtasks: [], tags: [], attachmentIds: [], ...extra })
const school: Course = { ...z, id: 'c', name: 'Algebra II', color: '#fff', schedule: { kind: 'weekly', meetings: [{ days: [1, 2, 3, 4, 5], start: '08:00', end: '15:00' }] } }
const base = { now: morning, today: TODAY, courses: [school], hobbies: [] as Hobby[], logs: [], gym: [], settings: {} }

describe('free time', () => {
  it('is waking hours minus getting ready, the life allowance, classes and habits', () => {
    // 8h sleep → 16h awake = 960; minus 60 prep, 120 allowance, 420 of class = 360
    const wed = freeTimeOn({ ...base, date: '2026-11-18' })
    expect(wed).toEqual({ date: '2026-11-18', free: 960 - 60 - LIFE_ALLOWANCE_MIN - 420, classes: 420, habits: 0 })
    // Saturday: no class
    expect(freeTimeOn({ ...base, date: '2026-11-21' }).free).toBe(960 - 60 - LIFE_ALLOWANCE_MIN)
  })

  it('counts only what is left of today, and only classes still ahead', () => {
    const evening = freeTimeOn({ ...base, now: new Date(2026, 10, 17, 20, 0), date: TODAY })
    // tomorrow's class at 8:00, minus 60 prep, 8 hours of sleep: bed at 23:00, so 3 hours left, less a share of the allowance
    expect(evening.classes).toBe(0)
    expect(evening.free).toBeGreaterThan(120)
    expect(evening.free).toBeLessThan(180)
  })

  it('spreads hobby and gym goals across the week', () => {
    const guitar: Hobby = { ...z, id: 'h', name: 'Guitar', icon: '', color: '', cadence: { kind: 'perWeek', times: 7 } }
    expect(habitMinutesOn('2026-11-18', [guitar], [{ ...z, id: 'l', hobbyId: 'h', localDate: '2026-11-16', at: 0, durationMin: 30 }], [], {})).toBe(30)
    expect(habitMinutesOn('2026-11-18', [], [], [], { gymPerWeek: 7 })).toBe(60)
  })
})

describe('capacityCheck', () => {
  it('says green when the work fits with room to spare', () => {
    const r = capacityCheck({ ...base, assignments: [a('Essay', '2026-11-20', 120)] })
    expect(r.firstProblem).toBeUndefined()
    expect(r.cushions).toEqual([expect.objectContaining({ dueDate: '2026-11-20', needed: 120, status: 'green', titles: ['Essay'] })])
  })

  it('names the deadline and the days when it does not fit', () => {
    // Wednesday free is 360; a 9 am Thursday deadline means only today and Wednesday count
    const r = capacityCheck({ ...base, assignments: [a('Lab report', '2026-11-19', 1000, { dueTime: '09:00' })] })
    const p = r.firstProblem!
    expect(p.titles).toEqual(['Lab report'])
    expect(p.to).toBe('2026-11-18')
    expect(p.cushion).toBeLessThan(0)
    expect(r.days.find((d) => d.date === '2026-11-18')!.status).toBe('red')
  })

  it('counts everything due by a date, earliest deadline first', () => {
    const r = capacityCheck({ ...base, assignments: [a('A', '2026-11-18', 200), a('B', '2026-11-20', 300)] })
    const b = r.cushions.find((c) => c.dueDate === '2026-11-20')!
    expect(b.needed).toBe(500)
    // today has 420 free minutes: all of A (200), then the first 220 of B; the last 80 of B land on Wednesday
    expect(r.days[0].planned).toBe(420)
    expect(r.days[1].planned).toBe(80)
  })

  it('warns yellow when the cushion is thin', () => {
    const r = capacityCheck({ ...base, now: new Date(2026, 10, 17, 21, 0), assignments: [a('Quiz prep', TODAY, 100)] })
    expect(r.cushions[0].status).not.toBe('green')
  })

  it('treats overdue work as due today, and ignores finished work and work beyond the horizon', () => {
    const r = capacityCheck({ ...base, assignments: [a('Late', '2026-11-10', 30), a('Done', '2026-11-18', 999, { status: 'done' }), a('Far', '2027-01-20', 99)] })
    expect(r.cushions.map((c) => c.dueDate)).toEqual([TODAY])
  })

  it('a big deadline tomorrow does not turn a small one today red', () => {
    const r = capacityCheck({ ...base, assignments: [a('Quiz', TODAY, 10), a('Poster', '2026-11-18', 5000, { dueTime: '09:00' })] })
    expect(r.cushions.find((c) => c.dueDate === TODAY)!.status).toBe('green')
    expect(r.firstProblem!.titles).toEqual(['Poster'])
  })

  it('labels the window', () => {
    expect(windowLabel(TODAY, '2026-11-19', TODAY)).toBe('today to Thu')
    expect(windowLabel(TODAY, TODAY, TODAY)).toBe('today')
  })
})
