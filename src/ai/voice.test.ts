import { describe, expect, it } from 'vitest'
import { voiceToAssignment } from '../domain/voice'
import type { Course } from '../domain/types'
import { cleanVoice } from './claude'
import { offlineVoice, tidySpeech } from './offlineVoice'

const course = (id: string, name: string): Course => ({ id, name, color: '#fff', createdAt: 0, updatedAt: 0, schedule: { kind: 'weekly', meetings: [] } })
const courses = [course('c1', 'Chemistry'), course('c2', 'AP Lit'), course('c3', 'Algebra II')]
const TODAY = '2026-11-17' // a Tuesday

describe('tidySpeech', () => {
  it('turns spoken numbers, estimates and weekdays into quick-add style', () => {
    const t = tidySpeech('it should take about two hours and it is due next Friday')
    expect(t).toContain('~2h')
    expect(t).toContain('due fri')
    expect(tidySpeech('maybe forty-five minutes')).toContain('~45m')
    expect(tidySpeech('about an hour and a half')).toContain('~90m')
  })
})

describe('offlineVoice', () => {
  it('reads a rambling note: title, course, due date, estimate and requirements', () => {
    const v = offlineVoice({
      transcript: 'So I have a chemistry lab report due next Friday. It needs to be at least five pages and include a graph of the data. It should take about two hours',
      today: TODAY, courseNames: courses.map((c) => c.name),
    })
    expect(v.course).toBe('Chemistry')
    expect(v.dueDate).toBe('2026-11-20')
    expect(v.estimatedMinutes).toBe(120)
    expect(v.title).toBe('Lab report')
    expect(v.requirements).toEqual(['It needs to be at least five pages and include a graph of the data', 'It should take about two hours'])
  })

  it('makes a short title without the course name or filler', () => {
    const names = courses.map((c) => c.name)
    expect(offlineVoice({ transcript: 'For chemistry I have a lab report due Friday at 9am', today: TODAY, courseNames: names }).title).toBe('Lab report')
    expect(offlineVoice({ transcript: 'okay so I need to do a poster for my history class', today: TODAY, courseNames: names }).title).toBe('Poster for my history class')
    expect(offlineVoice({ transcript: 'In AP Lit, essay draft two due tomorrow', today: TODAY, courseNames: names }).title).toBe('Essay draft 2')
  })

  it('leaves the due date empty when none was said', () => {
    expect(offlineVoice({ transcript: 'read chapter seven for AP Lit', today: TODAY, courseNames: ['AP Lit'] }).dueDate).toBeUndefined()
  })
})

describe('cleanVoice', () => {
  it('keeps good fields, drops bad ones', () => {
    const v = cleanVoice({ title: '  Lab report ', course: 'Chemistry', dueDate: 'next friday', dueTime: '9am', type: 'essay', estimatedMinutes: 99999, requirements: ['5 pages', '', 3], steps: [{ title: 'Outline', minutes: 20 }, { title: '' }] })
    expect(v).toEqual({ title: 'Lab report', course: 'Chemistry', dueDate: undefined, dueTime: undefined, type: 'homework', estimatedMinutes: undefined, requirements: ['5 pages'], steps: [{ title: 'Outline', minutes: 20 }] })
    expect(cleanVoice(null).title).toBe('Voice note')
  })
})

describe('voiceToAssignment', () => {
  it('matches the course loosely, keeps requirements and the transcript in notes, and turns steps into subtasks', () => {
    let n = 0
    const d = voiceToAssignment({ title: 'Lab report', course: 'chem', dueDate: '2026-11-20', dueTime: '09:00', type: 'project', requirements: ['5 pages', 'Include a graph'], steps: [{ title: 'Outline', minutes: 20 }, { title: 'Draft', minutes: 60 }] }, 'my chem lab report', courses, TODAY, () => `s${n++}`)
    expect(d.guessedDate).toBe(false)
    expect(d.unknownCourse).toBeUndefined()
    expect(d.item).toMatchObject({ courseId: 'c1', title: 'Lab report', dueDate: '2026-11-20', dueTime: '09:00', type: 'project', estimatedMinutes: 80, status: 'todo', tags: ['voice'] })
    expect(d.item.notes).toBe('Requirements:\n- 5 pages\n- Include a graph\n\nFrom your voice note:\nmy chem lab report')
    expect(d.item.subtasks).toEqual([{ id: 's0', title: 'Outline (~20 min)', done: false }, { id: 's1', title: 'Draft (~60 min)', done: false }])
  })

  it('sets a week out when no date was heard, and flags a course it does not know', () => {
    const d = voiceToAssignment({ title: 'Poster', course: 'Art', type: 'project', requirements: [], steps: [] }, 'art poster', courses, TODAY)
    expect(d.item.dueDate).toBe('2026-11-24')
    expect(d.guessedDate).toBe(true)
    expect(d.unknownCourse).toBe('Art')
    expect(d.item.courseId).toBe('')
  })
})
