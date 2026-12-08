import { describe, expect, it } from 'vitest'
import { formatMoney, formatMoneyShort, monthLabel, monthSummary, newestFirst, parseCents, spendingByCategory } from './money'
import type { MoneyEntry } from './types'

let n = 0
const entry = (localDate: string, kind: MoneyEntry['kind'], cents: number, category = 'Food'): MoneyEntry =>
  ({ id: `m${++n}`, createdAt: n, updatedAt: n, localDate, kind, cents, category })

describe('money', () => {
  it('parses amounts into whole cents', () => {
    expect(parseCents('12')).toBe(1200)
    expect(parseCents('$1,234.5')).toBe(123450)
    expect(parseCents('0.07')).toBe(7)
    expect(parseCents('19.99')).toBe(1999)
    expect(parseCents('.5')).toBe(50)
    for (const bad of ['', '0', '-5', 'abc', '1.234', '.', '2000000']) expect(parseCents(bad)).toBeNull()
  })

  it('formats dollars', () => {
    expect(formatMoney(123450)).toBe('$1,234.50')
    expect(formatMoneyShort(30000)).toBe('$300')
    expect(formatMoneyShort(1250)).toBe('$12.50')
    expect(formatMoney(-500)).toBe('-$5.00')
  })

  it('sums this month against the budget', () => {
    const e = [
      entry('2026-12-01', 'expense', 4500),
      entry('2026-12-08', 'expense', 1500, 'Gas'),
      entry('2026-12-05', 'income', 12000, 'Job'),
      entry('2026-11-30', 'expense', 9999),
    ]
    const s = monthSummary(e, '2026-12-08', 30000)
    expect(s).toMatchObject({ month: '2026-12', spent: 6000, income: 12000, net: 6000, left: 24000, daysLeft: 24 })
    expect(s.perDay).toBe(1000)
    expect(s.pace).toBe('on')
  })

  it('reads the pace of spending', () => {
    // Dec 8 is about 26% through; $300 budget expects about $77 spent by now
    expect(monthSummary([entry('2026-12-02', 'expense', 1000)], '2026-12-08', 30000).pace).toBe('under')
    expect(monthSummary([entry('2026-12-02', 'expense', 15000)], '2026-12-08', 30000).pace).toBe('over')
    const over = monthSummary([entry('2026-12-02', 'expense', 32000)], '2026-12-08', 30000)
    expect(over).toMatchObject({ pace: 'over', left: -2000, perDay: 0 })
  })

  it('handles the last day of a month and February', () => {
    expect(monthSummary([], '2026-12-31', 30000).daysLeft).toBe(1)
    expect(monthSummary([], '2028-02-01', 30000).daysLeft).toBe(29)
  })

  it('groups spending by category, biggest first, this month only', () => {
    const e = [entry('2026-12-01', 'expense', 500, 'Fun'), entry('2026-12-03', 'expense', 2000, 'Food'), entry('2026-12-04', 'expense', 700, 'Fun'), entry('2026-12-04', 'income', 9000, 'Job'), entry('2026-11-04', 'expense', 9000, 'Gas')]
    expect(spendingByCategory(e, '2026-12-08')).toEqual([{ category: 'Food', cents: 2000 }, { category: 'Fun', cents: 1200 }])
  })

  it('sorts newest first and names months', () => {
    const a = entry('2026-12-01', 'expense', 1), b = entry('2026-12-03', 'expense', 1), c = entry('2026-12-03', 'expense', 1)
    expect(newestFirst([a, b, c]).map((x) => x.id)).toEqual([c.id, b.id, a.id])
    expect(monthLabel('2026-12')).toBe('December')
  })
})
