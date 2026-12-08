// Goals with steps, countdowns to things you are looking forward to, savings goals and subscriptions.
import { addDays, diffDays } from './dates'
import type { Goal, GoalArea, LifeEvent, LifeEventKind, LocalDate, SavingsGoal, Subscription } from './types'

export const AREAS: { id: GoalArea; label: string }[] = [
  { id: 'school', label: 'School' }, { id: 'health', label: 'Health' }, { id: 'money', label: 'Money' },
  { id: 'faith', label: 'Faith' }, { id: 'skills', label: 'Skills' }, { id: 'people', label: 'People' },
  { id: 'other', label: 'Other' }, { id: 'someday', label: 'Someday' },
]

export function goalProgress(g: Pick<Goal, 'steps' | 'doneAt'>): number {
  if (g.doneAt) return 1
  if (g.steps.length === 0) return 0
  return g.steps.filter((s) => s.done).length / g.steps.length
}

/** "12 days left", "due today", "3 days past" or null without a date. */
export function goalDue(g: Pick<Goal, 'targetDate' | 'doneAt'>, today: LocalDate): string | null {
  if (!g.targetDate || g.doneAt) return null
  const d = diffDays(today, g.targetDate)
  if (d === 0) return 'due today'
  if (d > 0) return d === 1 ? '1 day left' : `${d} days left`
  return -d === 1 ? '1 day past the date' : `${-d} days past the date`
}

/** Open goals first (soonest date first, dated before undated), then finished ones, newest first. */
export function sortGoals(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    if (!!a.doneAt !== !!b.doneAt) return a.doneAt ? 1 : -1
    if (a.doneAt && b.doneAt) return b.doneAt.localeCompare(a.doneAt)
    if (a.targetDate && b.targetDate) return a.targetDate.localeCompare(b.targetDate)
    if (a.targetDate || b.targetDate) return a.targetDate ? -1 : 1
    return b.createdAt - a.createdAt
  })
}

export const EVENT_KINDS: { id: LifeEventKind; label: string; icon: string }[] = [
  { id: 'event', label: 'Event', icon: '★' }, { id: 'birthday', label: 'Birthday', icon: '🎂' },
  { id: 'trip', label: 'Trip', icon: '✈' }, { id: 'game', label: 'Game', icon: '⚑' }, { id: 'deadline', label: 'Deadline', icon: '◷' },
]

/** The next time an event happens on or after today. Yearly events roll forward; Feb 29 falls on Feb 28 in other years. */
export function nextOccurrence(e: Pick<LifeEvent, 'date' | 'yearly'>, today: LocalDate): LocalDate | null {
  if (!e.yearly) return e.date >= today ? e.date : null
  const md = e.date.slice(5)
  const year = Number(today.slice(0, 4))
  for (const y of [year, year + 1]) {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
    const d = `${y}-${md === '02-29' && !leap ? '02-28' : md}`
    if (d >= today) return d
  }
  return null
}

export interface Upcoming { event: LifeEvent; date: LocalDate; days: number; age?: number }

/** Events still ahead, soonest first. Birthdays include the age they turn, when the year was given. */
export function upcoming(events: LifeEvent[], today: LocalDate): Upcoming[] {
  const out: Upcoming[] = []
  for (const event of events) {
    const date = nextOccurrence(event, today)
    if (!date) continue
    const age = event.kind === 'birthday' && event.yearly && Number(event.date.slice(0, 4)) > 1900 ? Number(date.slice(0, 4)) - Number(event.date.slice(0, 4)) : undefined
    out.push({ event, date, days: diffDays(today, date), age: age && age > 0 ? age : undefined })
  }
  return out.sort((a, b) => a.days - b.days || a.event.title.localeCompare(b.event.title))
}

export const countdownLabel = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`)

// ---------- savings ----------

export const saved = (g: Pick<SavingsGoal, 'deposits'>) => g.deposits.reduce((s, d) => s + d.cents, 0)

export interface SavingsPlan { saved: number; left: number; share: number; perWeek: number | null; weeksLeft: number | null }

/** How far along a savings goal is, and what to put away each week to make the date. */
export function savingsPlan(g: SavingsGoal, today: LocalDate): SavingsPlan {
  const s = saved(g)
  const left = Math.max(0, g.targetCents - s)
  const share = g.targetCents > 0 ? Math.min(1, s / g.targetCents) : 0
  if (!g.targetDate || left === 0) return { saved: s, left, share, perWeek: null, weeksLeft: null }
  const days = diffDays(today, g.targetDate)
  const weeksLeft = Math.max(1, Math.ceil(days / 7))
  return { saved: s, left, share, perWeek: days < 0 ? left : Math.ceil(left / weeksLeft), weeksLeft: days < 0 ? 0 : weeksLeft }
}

// ---------- subscriptions ----------

function addMonths(date: LocalDate, n: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const last = new Date(ny, nm, 0).getDate()
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** Rolls the charge date forward past today, so a subscription never shows a date in the past. */
export function nextCharge(s: Pick<Subscription, 'nextDate' | 'cycle'>, today: LocalDate): LocalDate {
  let d = s.nextDate
  let guard = 0
  while (d < today && guard++ < 1200) d = addMonths(d, s.cycle === 'monthly' ? 1 : 12)
  return d
}

/** What all subscriptions cost per month (yearly ones spread over 12). */
export const monthlyCost = (subs: Subscription[]) => Math.round(subs.reduce((s, x) => s + (x.cycle === 'monthly' ? x.cents : x.cents / 12), 0))

/** Charges in the next `days` days, soonest first. */
export function chargesSoon(subs: Subscription[], today: LocalDate, days = 30): { sub: Subscription; date: LocalDate }[] {
  const end = addDays(today, days)
  return subs.map((sub) => ({ sub, date: nextCharge(sub, today) })).filter((x) => x.date <= end).sort((a, b) => a.date.localeCompare(b.date))
}
