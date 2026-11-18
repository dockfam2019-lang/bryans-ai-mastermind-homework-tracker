// Turns what was heard in a voice note into an assignment ready to save.
import { addDays } from './dates'
import type { Assignment, Course, LocalDate } from './types'

export interface HeardAssignment {
  title: string
  course?: string
  dueDate?: LocalDate
  dueTime?: string
  type: Assignment['type']
  estimatedMinutes?: number
  requirements: string[]
  steps: { title: string; minutes?: number }[]
}

export interface VoiceDraft {
  item: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>
  /** No due date was heard, so it was set a week out. Shown so the student can fix it. */
  guessedDate: boolean
  /** A course was named but did not match one of theirs. */
  unknownCourse?: string
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function voiceToAssignment(h: HeardAssignment, transcript: string, courses: Course[], today: LocalDate, makeId: () => string = () => crypto.randomUUID()): VoiceDraft {
  const wanted = h.course ? key(h.course) : ''
  const course = wanted ? courses.find((c) => key(c.name) === wanted) ?? courses.find((c) => key(c.name).includes(wanted) || wanted.includes(key(c.name))) : undefined
  const notes = [
    h.requirements.length ? `Requirements:\n${h.requirements.map((r) => `- ${r}`).join('\n')}` : '',
    `From your voice note:\n${transcript.trim().slice(0, 4000)}`,
  ].filter(Boolean).join('\n\n')
  const stepMinutes = h.steps.reduce((s, x) => s + (x.minutes ?? 0), 0)
  return {
    item: {
      courseId: course?.id ?? '',
      title: h.title,
      dueDate: h.dueDate ?? addDays(today, 7),
      dueTime: h.dueTime,
      type: h.type,
      priority: 2,
      estimatedMinutes: h.estimatedMinutes ?? (stepMinutes > 0 ? stepMinutes : undefined),
      status: 'todo',
      notes,
      subtasks: h.steps.map((s) => ({ id: makeId(), title: s.minutes ? `${s.title} (~${s.minutes} min)` : s.title, done: false })),
      tags: ['voice'],
      attachmentIds: [],
    },
    guessedDate: !h.dueDate,
    unknownCourse: h.course && !course ? h.course : undefined,
  }
}
