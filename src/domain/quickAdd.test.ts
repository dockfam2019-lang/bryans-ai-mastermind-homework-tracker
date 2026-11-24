import { MY_CLASSES } from '../data/myClasses'
import { describe, expect, it } from 'vitest'
import { parseQuickAdd, quickAddWarnings } from './quickAdd'
import type { Course } from './types'

const course = (id: string, name: string): Course => ({ id, name, color: '#fff', createdAt: 0, updatedAt: 0, schedule: { kind: 'weekly', meetings: [] } })
const courses = [course('alg', 'Algebra II'), course('chem', 'Chemistry'), course('lit', 'AP Lit')]
const today = '2026-11-10' // Tuesday

describe('parseQuickAdd', () => {
  it('reads course, due day and time, and estimate from one sentence', () => {
    const r = parseQuickAdd('math ch5 problems due fri 9am ~45m', today, courses)
    expect(r).toMatchObject({ title: 'Ch5 problems', courseId: 'alg', dueDate: '2026-11-13', dueTime: '09:00', estimatedMinutes: 45, type: 'homework', priority: 2 })
  })

  it('handles tomorrow, today and the same weekday meaning next week', () => {
    expect(parseQuickAdd('read ch 7 due tomorrow', today, courses)).toMatchObject({ dueDate: '2026-11-11', type: 'reading' })
    expect(parseQuickAdd('lab outline due today 5pm', today, courses)).toMatchObject({ dueDate: '2026-11-10', dueTime: '17:00', type: 'project' })
    expect(parseQuickAdd('quiz due tue', today, courses).dueDate).toBe('2026-11-17')
  })

  it('reads hours and plain minutes for the estimate', () => {
    expect(parseQuickAdd('essay due fri ~1.5h', today, courses).estimatedMinutes).toBe(90)
    expect(parseQuickAdd('worksheet 30 min due thu', today, courses).estimatedMinutes).toBe(30)
  })

  it('reads numeric and month-name dates, rolling past dates into next year', () => {
    expect(parseQuickAdd('essay due 11/18', today, courses).dueDate).toBe('2026-11-18')
    expect(parseQuickAdd('essay due nov 20 3:30pm', today, courses)).toMatchObject({ dueDate: '2026-11-20', dueTime: '15:30' })
    expect(parseQuickAdd('essay due 1/5', today, courses).dueDate).toBe('2027-01-05')
    expect(parseQuickAdd('essay due 1/5/2028', today, courses).dueDate).toBe('2028-01-05')
  })

  it('detects quiz and exam types and raises priority', () => {
    expect(parseQuickAdd('chem quiz due fri', today, courses)).toMatchObject({ type: 'quiz', priority: 3, courseId: 'chem' })
    expect(parseQuickAdd('algebra final exam due nov 20', today, courses)).toMatchObject({ type: 'exam', priority: 3 })
  })

  it('matches courses by abbreviation and name prefix', () => {
    expect(parseQuickAdd('lit annotations due fri', today, courses).courseId).toBe('lit')
    expect(parseQuickAdd('chemistry homework', today, courses).courseId).toBe('chem')
  })

  it('leaves unknown fields undefined and keeps the whole text as the title', () => {
    const r = parseQuickAdd('call grandma', today, courses)
    expect(r.title).toBe('Call grandma')
    expect(r.dueDate).toBeUndefined()
    expect(r.courseId).toBeUndefined()
    expect(r.estimatedMinutes).toBeUndefined()
  })

  it('falls back to the input when nothing is left after parsing', () => {
    expect(parseQuickAdd('due fri', today, courses).title).toBe('Due fri')
  })
})

describe('parseQuickAdd: casual dates and titles', () => {
  // today is Tuesday 2026-11-10
  it('reads tomorrow in all its spellings, with or without "due", and drops it from the title', () => {
    for (const w of ['tmrw', 'tmr', 'tmw', '2morrow', 'tomorrow', 'due tmrw', 'by tomorrow']) {
      const r = parseQuickAdd(`chem worksheet ${w}`, today, courses)
      expect(r, w).toMatchObject({ title: 'Chem worksheet', courseId: 'chem', dueDate: '2026-11-11' })
    }
  })

  it('reads today and tonight', () => {
    expect(parseQuickAdd('lit annotations tonight', today, courses)).toMatchObject({ dueDate: '2026-11-10', title: 'Annotations' })
    expect(parseQuickAdd('finish lab today 5pm', today, courses)).toMatchObject({ dueDate: '2026-11-10', dueTime: '17:00', title: 'Finish lab' })
  })

  it('reads "next mon" as the Monday of next week and "next fri" as the Friday after this one', () => {
    expect(parseQuickAdd('essay next mon', today, courses).dueDate).toBe('2026-11-16')
    expect(parseQuickAdd('essay due next friday', today, courses).dueDate).toBe('2026-11-20')
    expect(parseQuickAdd('essay next fri', today, courses).title).toBe('Essay')
  })

  it('reads "in 3 days" and "in a week"', () => {
    expect(parseQuickAdd('poster in 3 days', today, courses)).toMatchObject({ dueDate: '2026-11-13', title: 'Poster' })
    expect(parseQuickAdd('poster due in a week', today, courses).dueDate).toBe('2026-11-17')
    expect(parseQuickAdd('poster in two weeks', today, courses).dueDate).toBe('2026-11-24')
  })

  it('reads a bare weekday only at the end, so "SAT prep" stays a title', () => {
    expect(parseQuickAdd('math worksheet fri', today, courses)).toMatchObject({ dueDate: '2026-11-13', title: 'Math worksheet' })
    const sat = parseQuickAdd('SAT prep book', today, courses)
    expect(sat.title).toBe('SAT prep book')
    expect(sat.dueDate).toBeUndefined()
  })

  it('reads dates without "due"', () => {
    expect(parseQuickAdd('essay 11/18', today, courses).dueDate).toBe('2026-11-18')
    expect(parseQuickAdd('read ch 8 nov 20', today, courses)).toMatchObject({ dueDate: '2026-11-20', title: 'Read ch 8' })
  })

  it('keeps the course word when the rest would mean nothing alone', () => {
    expect(parseQuickAdd('chem quiz due fri', today, courses).title).toBe('Chem quiz')
    expect(parseQuickAdd('chem lab report due fri', today, courses).title).toBe('Lab report')
    expect(parseQuickAdd('chemistry', today, courses).title).toBe('Chemistry')
  })

  it('treats test review, quiz corrections and practice tests as homework, not the test', () => {
    expect(parseQuickAdd('chem test review due thu', today, courses)).toMatchObject({ type: 'homework', priority: 2 })
    expect(parseQuickAdd('quiz corrections', today, courses).type).toBe('homework')
    expect(parseQuickAdd('practice test', today, courses).type).toBe('homework')
    expect(parseQuickAdd('unit 5 test due fri', today, courses)).toMatchObject({ type: 'exam', priority: 3 })
    expect(parseQuickAdd('chem quiz due fri', today, courses).type).toBe('quiz')
    expect(parseQuickAdd('contest entry', today, courses).type).toBe('homework') // "test" inside a word
  })
})

describe('quickAddWarnings', () => {
  const warn = (t: string) => quickAddWarnings(t, parseQuickAdd(t, today, courses), courses)
  it('says nothing when everything was understood', () => {
    expect(warn('math ch5 problems due fri 9am ~45m')).toEqual([])
  })
  it('explains an unreadable date, estimate or course', () => {
    expect(warn('math worksheet due whenever')[0]).toContain('date after “due”')
    expect(warn('math worksheet ~a while')[0]).toContain('time after “~”')
    expect(warn('worksheet due fri')[0]).toContain('No course matched')
  })
})


describe('real Centennial class names', () => {
  const real = MY_CLASSES.map((c, i) => ({ ...c, id: 'r' + i, createdAt: 0, updatedAt: 0 }))
  const nameFor = (line: string) => real.find((c) => c.id === parseQuickAdd(line, '2026-11-24', real).courseId)?.name
  it('matches short nicknames, including a two-letter whole word', () => {
    expect(nameFor('history ch 9 due mon')).toBe('American History')
    expect(nameFor('church history reading due thu')).toBe('Church History')
    expect(nameFor('lit milton essay due thu')).toBe('Senior Literature')
    expect(nameFor('ai project due tue')).toBe('AI Mastermind')
    expect(nameFor('finance worksheet due wed')).toBe('Senior Finance')
  })
})
