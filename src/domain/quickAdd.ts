// Natural-language quick add: "math ch5 problems due fri 9am ~45m".
// Pulls out an estimate, a due date and time, a course and a type; whatever is left is the title.
// Pure and offline. Anything it cannot read is left undefined so the form can ask for it.
import { addDays, fromLocalDate, toLocalDate, weekday } from './dates'
import type { AssignmentType, Course, LocalDate, TimeOfDay } from './types'

export interface QuickAddResult {
  title: string
  courseId?: string
  dueDate?: LocalDate
  dueTime?: TimeOfDay
  estimatedMinutes?: number
  type: AssignmentType
  priority: 1 | 2 | 3
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ALIASES: Record<string, string[]> = {
  math: ['math', 'algebra', 'geometry', 'calculus', 'trig', 'statistics'],
  alg: ['algebra'], calc: ['calculus'], geo: ['geometry'], stats: ['statistics'],
  chem: ['chem'], bio: ['bio'], phys: ['phys'],
  lit: ['lit', 'english'], eng: ['english', 'lit'], english: ['english', 'lit'],
  hist: ['hist'], span: ['span'], cs: ['computer', 'programming'],
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Words that make no sense as a title by themselves, so a course word in front of them is kept. */
const GENERIC = new Set(['worksheet', 'homework', 'hw', 'problems', 'questions', 'assignment', 'quiz', 'test', 'exam', 'essay', 'reading', 'lab', 'project', 'review', 'notes', 'packet', 'final', 'midterm', 'paper', 'report'])

function parseTime(s: string): TimeOfDay | undefined {
  const m = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
  if (m) {
    let h = Number(m[1]) % 12
    if (m[3].toLowerCase() === 'pm') h += 12
    return `${pad(h)}:${pad(Number(m[2] ?? 0))}`
  }
  const m24 = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)
  return m24 ? `${pad(Number(m24[1]))}:${m24[2]}` : undefined
}

const TIME_PART = String.raw`(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d))?`

export function parseQuickAdd(input: string, today: LocalDate, courses: Course[] = []): QuickAddResult {
  let text = ` ${input.trim()} `
  const result: QuickAddResult = { title: '', type: 'homework', priority: 2 }

  // estimate: ~45m, ~1.5h, "45 min"
  const est = text.match(/~\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)?\b/i) ?? text.match(/\b(\d+)\s*(minutes?|mins?)\b/i)
  if (est) {
    const unit = (est[2] ?? 'm').toLowerCase()
    result.estimatedMinutes = Math.round(Number(est[1]) * (unit.startsWith('h') ? 60 : 1))
    text = text.replace(est[0], ' ')
  }

  // due date (+ optional time). "due"/"by"/"on" is optional for words that can only be dates:
  // today, tonight, tomorrow (tmrw, tmr, 2morrow…), "next mon", "in 3 days", 11/18, nov 18.
  // A bare weekday counts only with due/by/on or at the very end ("worksheet fri"), so "SAT prep" stays a title.
  const LEAD = String.raw`(?:\b(?:due|by|on)\s+)`
  const REL = String.raw`(today|tonight|tomorrow|tmrw|tmr|tmw|tomo|2morrow|2moro|2morow)\b`
  const WEEKDAY = String.raw`(sun|mon|tue|wed|thu|fri|sat)[a-z]*`
  const rel = text.match(new RegExp(LEAD + '?' + String.raw`\b` + REL + TIME_PART, 'i'))
  const nextDay = text.match(new RegExp(LEAD + '?' + String.raw`\bnext\s+` + WEEKDAY + String.raw`\b` + TIME_PART, 'i'))
  const inDays = text.match(new RegExp(LEAD + '?' + String.raw`\bin\s+(\d+|a|an|one|two|three|four|five|six|seven)\s+(days?|weeks?)\b` + TIME_PART, 'i'))
  const dueDay = text.match(new RegExp(LEAD + String.raw`(?:this\s+)?\b` + WEEKDAY + String.raw`\b` + TIME_PART, 'i'))
  const endDay = text.match(new RegExp(String.raw`\s` + WEEKDAY + TIME_PART + String.raw`\s*$`, 'i'))
  const slash = text.match(new RegExp(LEAD + '?' + String.raw`\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b` + TIME_PART, 'i'))
  const monthName = text.match(new RegExp(LEAD + '?' + String.raw`\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b` + TIME_PART, 'i'))
  const upcoming = (w: string) => { const diff = (DAYS.indexOf(w.slice(0, 3).toLowerCase()) - weekday(today) + 7) % 7; return addDays(today, diff === 0 ? 7 : diff) }
  const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }
  const take = (m: RegExpMatchArray, date: LocalDate, time?: string) => {
    result.dueDate = date
    if (time) result.dueTime = parseTime(time)
    text = text.replace(m[0], ' ')
  }

  if (rel) {
    const w = rel[1].toLowerCase()
    take(rel, w === 'today' || w === 'tonight' ? today : addDays(today, 1), rel[2])
  } else if (nextDay) {
    // "next fri" is the Friday of next week: this week's Friday plus 7 if it is still in this week (weeks start Monday)
    const soon = upcoming(nextDay[1])
    const daysToSunday = (7 - weekday(today)) % 7
    take(nextDay, fromLocalDate(soon) <= fromLocalDate(addDays(today, daysToSunday)) ? addDays(soon, 7) : soon, nextDay[2])
  } else if (inDays) {
    const n = Number(inDays[1]) || NUM[inDays[1].toLowerCase()] || 1
    take(inDays, addDays(today, n * (inDays[2].toLowerCase().startsWith('week') ? 7 : 1)), inDays[3])
  } else if (dueDay ?? endDay) {
    const m = (dueDay ?? endDay)!
    take(m, upcoming(m[1]), m[2])
  } else if (slash || monthName) {
    const m = (slash ?? monthName)!
    const month = slash ? Number(m[1]) : MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1
    const day = Number(m[2])
    const todayYear = fromLocalDate(today).getFullYear()
    let year = slash && m[3] ? Number(m[3]) : todayYear
    if (year < 100) year += 2000
    let candidate = toLocalDate(new Date(year, month - 1, day))
    if (!(slash && m[3]) && candidate < today) candidate = toLocalDate(new Date(year + 1, month - 1, day))
    take(m, candidate, slash ? m[4] : m[3])
  }
  // a stray "due" or "by" left over at the end is not part of the title
  text = text.replace(/\s(?:due|by|on)\s*$/i, ' ')

  // course: first word that names or abbreviates a known course
  const words = text.trim().split(/\s+/).filter(Boolean)
  const courseWord = words.findIndex((w) => {
    const lw = w.toLowerCase().replace(/[^a-z]/g, '')
    // short words count only when they are a whole word of a course name ("ai" for AI Mastermind)
    return (lw.length >= 3 || courses.some((c) => c.name.toLowerCase().split(/\s+/).includes(lw))) && courses.some((c) => matchesCourse(lw, c))
  })
  if (courseWord >= 0) {
    const lw = words[courseWord].toLowerCase().replace(/[^a-z]/g, '')
    result.courseId = courses.find((c) => matchesCourse(lw, c))?.id
    // drop a leading course word, unless what is left would mean nothing on its own ("chem worksheet" stays)
    const rest = words.slice(1)
    if (courseWord === 0 && !(rest.length === 0 || (rest.length === 1 && GENERIC.has(rest[0].toLowerCase())))) words.splice(0, 1)
  }

  const body = words.join(' ')
  // "test review", "quiz corrections" and "practice test" are homework, not the test itself
  const NOT_THE_TEST = String.raw`(?!\s+(?:review|prep|corrections?|practice|study|guide|retake\s+form))`
  const isTest = (w: string) => new RegExp(String.raw`(?<!(?:practice|study|review|prep)\s)\b(?:${w})\b` + NOT_THE_TEST, 'i').test(body)
  if (isTest('quiz')) result.type = 'quiz'
  else if (isTest('exam|final|midterm|test')) result.type = 'exam'
  else if (/^\s*read\b|\breading\b/i.test(body)) result.type = 'reading'
  else if (/\b(project|essay|report|paper|lab)\b/i.test(body)) result.type = 'project'
  if (result.type === 'quiz' || result.type === 'exam') result.priority = 3

  const title = body.replace(/\s+/g, ' ').trim() || input.trim()
  result.title = title.charAt(0).toUpperCase() + title.slice(1)
  return result
}

function matchesCourse(word: string, course: Course): boolean {
  const name = course.name.toLowerCase()
  if (name.split(/\s+/).some((p) => (p.length >= 3 && p.startsWith(word)) || p === word)) return true
  return (ALIASES[word] ?? []).some((a) => name.includes(a))
}

/** Plain-language notes about parts of the sentence that could not be read, shown under the quick-add box. */
export function quickAddWarnings(input: string, r: QuickAddResult, courses: Course[]): string[] {
  const out: string[] = []
  if (/\b(due|by)\b/i.test(input) && !r.dueDate) out.push('Could not read the date after “due”. Try “due fri”, “due tomorrow 9am” or “due 11/18”.')
  if (/~/.test(input) && !r.estimatedMinutes) out.push('Could not read the time after “~”. Try “~45m” or “~1.5h”.')
  if (courses.length > 0 && !r.courseId) out.push('No course matched, so you will pick one. Start with a course name or nickname, like “math” or “chem”.')
  return out
}
