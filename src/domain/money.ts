// Money: what came in, what went out, and how much of this month's budget is left.
// Amounts are whole cents so sums never pick up floating-point pennies.
import type { LocalDate, MoneyEntry, MoneyKind } from './types'

export const DEFAULT_BUDGET_CENTS = 30000

export const CATEGORIES: Record<MoneyKind, string[]> = {
  expense: ['Food', 'Gas', 'Fun', 'Shopping', 'School', 'Giving', 'Savings', 'Other'],
  income: ['Job', 'Gift', 'Allowance', 'Other'],
}

const MAX_CENTS = 100_000_000 // $1,000,000

/** "$1,234.5" → 123450. Returns null for anything that is not a positive amount. */
export function parseCents(raw: string): number | null {
  const s = raw.trim().replace(/[$,\s]/g, '')
  if (!/^\d*(\.\d{0,2})?$/.test(s) || s === '' || s === '.') return null
  const cents = Math.round(Number(s) * 100)
  return cents > 0 && cents <= MAX_CENTS ? cents : null
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const formatMoney = (cents: number) => USD.format(cents / 100)
/** Without cents when it is a whole dollar amount: $300, $12.50. */
export const formatMoneyShort = (cents: number) => (cents % 100 === 0 ? formatMoney(cents).replace(/\.00$/, '') : formatMoney(cents))

export const monthOf = (date: LocalDate) => date.slice(0, 7)

function daysInMonth(date: LocalDate): number {
  const [y, m] = date.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export interface MonthSummary {
  month: string
  spent: number
  income: number
  /** income minus spent */
  net: number
  budget: number
  /** budget minus spent; negative when over */
  left: number
  /** days left in the month, today included */
  daysLeft: number
  /** what can be spent each remaining day to stay on budget, 0 when nothing is left */
  perDay: number
  /** how far through the month we are, 0 to 1 */
  monthShare: number
  pace: 'under' | 'on' | 'over'
}

export function monthSummary(entries: MoneyEntry[], today: LocalDate, budget: number): MonthSummary {
  const month = monthOf(today)
  let spent = 0
  let income = 0
  for (const e of entries) {
    if (monthOf(e.localDate) !== month) continue
    if (e.kind === 'expense') spent += e.cents
    else income += e.cents
  }
  const total = daysInMonth(today)
  const day = Number(today.slice(8, 10))
  const daysLeft = total - day + 1
  const left = budget - spent
  const monthShare = day / total
  // within 10% of the budget-to-date counts as on pace
  const expected = budget * monthShare
  const pace = budget <= 0 ? 'on' : spent > budget || spent > expected + budget * 0.1 ? 'over' : spent < expected - budget * 0.1 ? 'under' : 'on'
  return { month, spent, income, net: income - spent, budget, left, daysLeft, perDay: left > 0 ? Math.floor(left / daysLeft) : 0, monthShare, pace }
}

/** This month's spending per category, biggest first. */
export function spendingByCategory(entries: MoneyEntry[], today: LocalDate): { category: string; cents: number }[] {
  const month = monthOf(today)
  const m = new Map<string, number>()
  for (const e of entries) if (e.kind === 'expense' && monthOf(e.localDate) === month) m.set(e.category, (m.get(e.category) ?? 0) + e.cents)
  return [...m].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category))
}

/** Newest first. */
export const newestFirst = (entries: MoneyEntry[]) => [...entries].sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt)

export const monthLabel = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'long' })
