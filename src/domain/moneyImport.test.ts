import { describe, expect, it } from 'vitest'
import { importMoneyCsv, parseCsv, parseDate, parseSignedCents } from './moneyImport'

const CASH_APP = `Transaction ID,Date,Transaction Type,Currency,Amount,Fee,Net Amount,Asset Type,Asset Price,Asset Amount,Status,Notes,Name of sender/receiver,Account
abc1,2026-11-03 14:22:10 MST,Cash Card Debit,USD,-$12.50,$0,-$12.50,,,,CARD CHARGED,,Chipotle,Visa Debit 1234
abc2,2026-11-04 09:01:00 MST,P2P,USD,$40.00,$0,$40.00,,,,PAYMENT DEPOSITED,"Mowing, thanks!",Jim Smith,Your Cash
abc3,2026-11-05 10:00:00 MST,Cash Card Debit,USD,-$30.00,$0,-$30.00,,,,FAILED,,Shell,Visa Debit 1234
abc4,2026-11-06 18:30:00 MST,Cash Card Debit,USD,-$45.00,$0,-$45.00,,,,CARD CHARGED,,Chevron gas,Visa Debit 1234
`

describe('money import', () => {
  it('reads quoted CSV', () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3\n')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']])
  })

  it('reads dates and signed amounts in common formats', () => {
    expect(parseDate('2026-11-03 14:22:10 MST')).toBe('2026-11-03')
    expect(parseDate('11/3/2026')).toBe('2026-11-03')
    expect(parseDate('11/03/26')).toBe('2026-11-03')
    expect(parseDate('yesterday')).toBeNull()
    expect(parseSignedCents('-$12.50')).toBe(-1250)
    expect(parseSignedCents('(7.00)')).toBe(-700)
    expect(parseSignedCents('$1,234.00')).toBe(123400)
    expect(parseSignedCents('')).toBeNull()
  })

  it('imports a Cash App export, skipping failed payments and guessing categories', () => {
    const r = importMoneyCsv(CASH_APP)
    expect(r.skipped).toBe(1)
    expect(r.entries).toEqual([
      { localDate: '2026-11-03', kind: 'expense', cents: 1250, category: 'Food', note: 'Chipotle' },
      { localDate: '2026-11-04', kind: 'income', cents: 4000, category: 'Job', note: 'Mowing, thanks! · Jim Smith' },
      { localDate: '2026-11-06', kind: 'expense', cents: 4500, category: 'Gas', note: 'Chevron gas' },
    ])
  })

  it('imports bank files with debit and credit columns, and skips what is already there', () => {
    const bank = 'Posted Date,Description,Debit,Credit\n11/10/2026,TARGET 123,25.99,\n11/11/2026,PAYROLL,,300.00\n'
    const first = importMoneyCsv(bank)
    expect(first.entries.map((e) => [e.kind, e.cents, e.category])).toEqual([['expense', 2599, 'Shopping'], ['income', 30000, 'Other']])
    const existing = first.entries.map((e, i) => ({ ...e, id: String(i), createdAt: 0, updatedAt: 0 }))
    expect(importMoneyCsv(bank, existing)).toMatchObject({ entries: [], duplicates: 2 })
  })

  it('explains a file it cannot read', () => {
    expect(importMoneyCsv('just,some\nwords,here').error).toMatch(/date and amount/)
    expect(importMoneyCsv('').error).toMatch(/no rows/)
  })
})
