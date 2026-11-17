import { describe, expect, it } from 'vitest'
import { academyWeek, capScore, displayNameProblem, weeklyScore, WEEK_CAPS } from './academy'
import { XP, type GameInput } from './game'
import type { Assignment } from './types'

const z = { createdAt: 0, updatedAt: 0 }
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
const a = (over: Partial<Assignment>): Assignment => ({ ...z, id: Math.random().toString(), courseId: 'c', title: 't', dueDate: '2026-11-18', type: 'homework', priority: 2, status: 'done', subtasks: [], tags: [], attachmentIds: [], ...over })
const base: GameInput & { bestCurrentStreak: number } = { assignments: [], focusSessions: [], logs: [], attendance: [], readingItems: [], bestStreak: 0, bestCurrentStreak: 3, today: '2026-11-18', weekStart: 0 }

describe('academy weeks', () => {
  it('always run Monday to Sunday', () => {
    expect(academyWeek('2026-11-16')).toBe('2026-11-16')
    expect(academyWeek('2026-11-22')).toBe('2026-11-16') // Sunday belongs to the week before
  })
})

describe('weeklyScore', () => {
  it('counts only this week: XP, focus, on-time finishes and the current streak', () => {
    const s = weeklyScore({
      ...base,
      assignments: [
        a({ completedAt: at(2026, 11, 17), dueDate: '2026-11-18' }), // early, this week
        a({ completedAt: at(2026, 11, 19), dueDate: '2026-11-18' }), // late, this week
        a({ completedAt: at(2026, 11, 13), dueDate: '2026-11-14' }), // last week
        a({ status: 'todo', dueDate: '2026-11-18' }),
      ],
      focusSessions: [{ ...z, id: 'f1', targetType: 'assignment', targetId: 'x', localDate: '2026-11-16', startedAt: 0, minutes: 25 }, { ...z, id: 'f2', targetType: 'assignment', targetId: 'x', localDate: '2026-11-15', startedAt: 0, minutes: 50 }],
      gym: [{ ...z, id: 'g', localDate: '2026-11-18', split: 'push', exercises: [] }],
      sleep: [{ ...z, id: 's', localDate: '2026-11-18', bedtime: '23:00', wake: '07:00', minutes: 480 }],
    }, '2026-11-16')
    expect(s).toEqual({ week: '2026-11-16', xp: XP.early + XP.late + XP.perFocus25 + XP.workout + XP.sleepLog, focusMin: 25, onTime: 1, streak: 3 })
  })

  it('caps every number', () => {
    expect(capScore({ xp: 1e9, focusMin: -5, onTime: 2.6, streak: NaN })).toEqual({ xp: WEEK_CAPS.xp, focusMin: 0, onTime: 3, streak: 0 })
  })
})

describe('displayNameProblem', () => {
  it('accepts ordinary names, including ones that happen to contain a rude word inside them', () => {
    for (const ok of ['Ana', 'Ishita R', 'Emily Dickinson', 'José_12', 'Sam-K.']) expect(displayNameProblem(ok), ok).toBeNull()
  })
  it('rejects bad lengths, odd characters and slurs, including spaced or leet versions', () => {
    expect(displayNameProblem('A')).toMatch(/2 to 24/)
    expect(displayNameProblem('x'.repeat(25))).toMatch(/2 to 24/)
    expect(displayNameProblem('<script>')).toMatch(/letters/)
    for (const bad of ['fuck', 'f.u.c.k', 'sh1t head', 'n1gga', 'Hitler']) expect(displayNameProblem(bad), bad).toMatch(/different/)
  })
})
