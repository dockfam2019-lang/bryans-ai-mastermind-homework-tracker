// Import spending and income from a Cash App or bank CSV export. Columns are found by their names,
// so most banks work. Idea from a classmate's project (Cash App import); this code is our own.
import { categorize } from './quickLog'
import type { LocalDate, MoneyEntry, MoneyKind } from './types'

/** Splits CSV text into rows, handling quoted fields with commas and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some((x) => x.trim())) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((x) => x.trim())) rows.push(row)
  return rows
}

/** "2026-11-03 14:22:10 MST", "11/3/2026", "11/03/26" → "2026-11-03". */
export function parseDate(raw: string): LocalDate | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  return null
}

/** "-$12.50", "(12.50)", "1,234.00" → signed cents. */
export function parseSignedCents(raw: string): number | null {
  const s = raw.trim()
  if (!s) return null
  const negative = /^-|^\(.*\)$|-\$/.test(s)
  const digits = s.replace(/[^0-9.]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(digits)) return null
  const cents = Math.round(Number(digits) * 100)
  return negative ? -cents : cents
}

export type NewMoney = Omit<MoneyEntry, 'id' | 'createdAt' | 'updatedAt'>
export interface ImportResult { entries: NewMoney[]; skipped: number; duplicates: number; error?: string }

const find = (header: string[], ...names: RegExp[]) => { for (const re of names) { const i = header.findIndex((h) => re.test(h.trim())); if (i >= 0) return i } return -1 }

export function importMoneyCsv(text: string, existing: MoneyEntry[] = []): ImportResult {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''))
  if (rows.length < 2) return { entries: [], skipped: 0, duplicates: 0, error: 'That file has no rows to import.' }
  const header = rows[0].map((h) => h.toLowerCase())
  const date = find(header, /^date$/, /^transaction date$/, /^posted date$/, /^posting date$/, /date/)
  const net = find(header, /^net amount$/)
  const amount = net >= 0 ? net : find(header, /^amount$/, /amount/)
  const debit = find(header, /^debit/, /withdrawal/)
  const credit = find(header, /^credit/, /deposit/)
  const desc = [find(header, /^notes?$/, /^description$/, /^memo$/), find(header, /name of sender\/receiver/, /^payee$/, /^name$/, /merchant/)].filter((i) => i >= 0)
  const status = find(header, /^status$/)
  if (date < 0 || (amount < 0 && debit < 0 && credit < 0)) return { entries: [], skipped: 0, duplicates: 0, error: 'Could not find the date and amount columns in that file.' }

  const seen = new Set(existing.map((e) => `${e.localDate}|${e.kind}|${e.cents}|${(e.note ?? '').toLowerCase()}`))
  const entries: NewMoney[] = []
  let skipped = 0
  let duplicates = 0
  for (const r of rows.slice(1)) {
    if (status >= 0 && /fail|cancel|declin|refund/i.test(r[status] ?? '')) { skipped++; continue }
    const d = parseDate(r[date] ?? '')
    const out = debit >= 0 ? parseSignedCents(r[debit] ?? '') : null
    const inn = credit >= 0 ? parseSignedCents(r[credit] ?? '') : null
    const cents = amount >= 0 ? parseSignedCents(r[amount] ?? '') : out ? -Math.abs(out) : inn ? Math.abs(inn) : null
    if (!d || !cents) { skipped++; continue }
    const kind: MoneyKind = cents < 0 ? 'expense' : 'income'
    const note = desc.map((i) => (r[i] ?? '').trim()).filter(Boolean).join(' · ').slice(0, 80) || undefined
    const entry: NewMoney = { localDate: d, kind, cents: Math.abs(cents), category: categorize(kind, note ?? ''), note }
    const key = `${entry.localDate}|${kind}|${entry.cents}|${(note ?? '').toLowerCase()}`
    if (seen.has(key)) { duplicates++; continue }
    seen.add(key)
    entries.push(entry)
  }
  return { entries, skipped, duplicates }
}
