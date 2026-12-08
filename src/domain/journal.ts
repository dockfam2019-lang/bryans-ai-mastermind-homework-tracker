// Journal: one page a day, a rotating prompt, three good things, and memories from past entries.
import { addDays, diffDays } from './dates'
import type { JournalEntry, LocalDate, MoodCheckin } from './types'

export const PROMPTS = [
  'What made you smile today?',
  'What is one thing you learned today?',
  'Who helped you today, and how?',
  'What was hard today, and how did you handle it?',
  'What are you looking forward to tomorrow?',
  'What would make tomorrow a great day?',
  'What did you do today that future you will thank you for?',
  'Where did you see God’s hand today?',
  'What is something you want to remember about this week?',
  'What is a small win from today?',
  'What is on your mind that you have not said out loud?',
  'What did you do for someone else today?',
  'If today had a title, what would it be?',
  'What is one thing you would do differently?',
  'What are you proud of right now?',
  'What drained your energy today, and what gave it back?',
  'What is a question you are curious about lately?',
  'Describe a moment from today in detail.',
  'What is something you are grateful for that you usually overlook?',
  'What is one goal you moved forward today?',
  'What did you notice about how you felt today?',
]

/** The same prompt all day, a different one each day. */
export function promptFor(date: LocalDate): string {
  const n = Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000)
  return PROMPTS[((n % PROMPTS.length) + PROMPTS.length) % PROMPTS.length]
}

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0)

/** An entry counts once something is written or a good thing is listed. */
export const hasContent = (e: Pick<JournalEntry, 'text' | 'gratitude'>) => e.text.trim().length > 0 || e.gratitude.some((g) => g.trim())

/** Days in a row with an entry; today counts once written, until then it runs through yesterday. */
export function journalStreak(entries: JournalEntry[], today: LocalDate): number {
  const days = new Set(entries.filter(hasContent).map((e) => e.localDate))
  let d = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(d)) { n++; d = addDays(d, -1) }
  return n
}

export interface Memory { label: string; entry: JournalEntry }

/** Entries from a week, a month and a year ago (and every earlier year on this date). */
export function memories(entries: JournalEntry[], today: LocalDate): Memory[] {
  const out: Memory[] = []
  const at = (d: LocalDate) => entries.find((e) => e.localDate === d && hasContent(e))
  const week = at(addDays(today, -7))
  if (week) out.push({ label: 'A week ago', entry: week })
  const [y, m, d] = today.split('-')
  const monthAgo = `${Number(m) === 1 ? Number(y) - 1 : y}-${String(Number(m) === 1 ? 12 : Number(m) - 1).padStart(2, '0')}-${d}`
  const month = at(monthAgo)
  if (month) out.push({ label: 'A month ago', entry: month })
  for (const e of entries) {
    if (!hasContent(e) || e.localDate.slice(5) !== today.slice(5) || e.localDate >= today) continue
    const years = Number(y) - Number(e.localDate.slice(0, 4))
    out.push({ label: years === 1 ? 'A year ago today' : `${years} years ago today`, entry: e })
  }
  return out
}

/** Every day of a year with its mood (1 to 5), for the year in pixels. The latest check-in of a day wins. */
export function yearPixels(moods: MoodCheckin[], year: number): { date: LocalDate; mood: number | null }[] {
  const byDay = new Map<LocalDate, MoodCheckin>()
  for (const m of moods) {
    if (!m.localDate.startsWith(`${year}-`)) continue
    const prev = byDay.get(m.localDate)
    if (!prev || m.createdAt > prev.createdAt) byDay.set(m.localDate, m)
  }
  const start = `${year}-01-01`
  const days = diffDays(start, `${year + 1}-01-01`)
  return Array.from({ length: days }, (_, i) => { const date = addDays(start, i); const m = byDay.get(date); return { date, mood: m ? m.mood : null } })
}
