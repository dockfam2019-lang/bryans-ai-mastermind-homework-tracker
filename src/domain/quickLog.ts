// Log anything in one sentence, typed or spoken: food, money, trackers, a gym set, a journal line or
// homework. Each sentence becomes a preview the person confirms before anything is saved.
// Idea from a classmate's project (voice capture that sorts itself); this code is our own.
import { findFood, type FoodItem } from './foodDb'
import { CATEGORIES, parseCents } from './money'
import { PRESETS } from './metrics'
import type { Meal, Metric, MoneyKind } from './types'

export type LogIntent =
  | { kind: 'food'; items: { name: string; qty: number; calories: number | null; protein: number | null; known: boolean }[]; meal?: Meal }
  | { kind: 'money'; moneyKind: MoneyKind; cents: number; category: string; note?: string }
  | { kind: 'metric'; preset: string; metricId?: string; name: string; value: number; unit: string; mode: 'add' | 'set' }
  | { kind: 'gym'; exercise: string; weight: number; reps: number; sets: number }
  | { kind: 'journal'; text: string; gratitude?: boolean }
  | { kind: 'assignment'; text: string }
  | { kind: 'unknown'; text: string }

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, half: 0.5, couple: 2, few: 3 }
const num = (s: string) => (s in NUMBER_WORDS ? NUMBER_WORDS[s] : Number(s))
const NUM = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|half|couple)'

const MONEY_CATEGORY: [RegExp, string][] = [
  [/\b(lunch|dinner|breakfast|food|snack|chipotle|mcdonald|taco|pizza|burger|coffee|starbucks|groceries|grocery|restaurant|subway|wendy|chick-?fil-?a|in-n-out|cafe)/i, 'Food'],
  [/\b(gas|fuel|chevron|shell|maverik|uber|lyft|bus|parking)/i, 'Gas'],
  [/\b(movie|game|games|concert|ticket|tickets|fun|bowling|netflix|spotify|steam|xbox|playstation)/i, 'Fun'],
  [/\b(clothes|shoes|shirt|amazon|target|walmart|shopping|hoodie)/i, 'Shopping'],
  [/\b(book|books|school|supplies|calculator|fees|class)/i, 'School'],
  [/\b(tithing|donation|donate|gift for|church|fast offering)/i, 'Giving'],
  [/\b(savings|saved|save)/i, 'Savings'],
]
const INCOME_CATEGORY: [RegExp, string][] = [[/\b(job|work|paycheck|shift|wage|mow|mowing|babysit|tips)/i, 'Job'], [/\b(birthday|gift|grandma|grandpa)/i, 'Gift'], [/\b(allowance)/i, 'Allowance']]

/** A category for a purchase or income from its words; Other when nothing matches. */
export function categorize(kind: MoneyKind, text: string): string {
  return (kind === 'expense' ? MONEY_CATEGORY : INCOME_CATEGORY).find(([re]) => re.test(text))?.[1] ?? 'Other'
}

/** Tracker phrases: which preset, and how to read the number. */
const METRIC_PATTERNS: { preset: string; re: RegExp; scale?: (n: number, unit: string) => number; mode?: 'set' }[] = [
  { preset: 'water', re: new RegExp(`(?:drank|drink|had)?\\s*${NUM}\\s*(?:cups?|glass(?:es)?|bottles?)\\s*(?:of\\s*)?water\\b|\\bwater\\s*${NUM}\\b`, 'i') },
  { preset: 'steps', re: /(\d[\d,]*)\s*(k\b|thousand\b)?\s*steps\b/i, scale: (n, u) => (/k|thousand/i.test(u) ? n * 1000 : n) },
  { preset: 'weight', re: /\b(?:weigh(?:ed)?|weight(?:\s*is)?)\s*(\d+(?:\.\d+)?)/i, mode: 'set' },
  { preset: 'screen', re: /screen\s*time\s*(?:was|of|is)?\s*(\d+(?:\.\d+)?)\s*(h|hours?|m|min|minutes?)?(?:\s*(?:and\s*)?(\d+)\s*(?:m|min|minutes?))?/i, mode: 'set' },
  { preset: 'scripture', re: new RegExp(`(?:read|studied|study)?\\s*(?:the\\s*)?(?:scriptures?|bible|book of mormon)\\s*(?:for)?\\s*${NUM}\\s*(?:min|minutes?)|${NUM}\\s*(?:min|minutes?)\\s*(?:of\\s*)?(?:scripture|scriptures|bible|book of mormon)`, 'i') },
  { preset: 'meditation', re: new RegExp(`(?:meditated|prayed|quiet time)\\s*(?:for)?\\s*${NUM}\\s*(?:min|minutes?)`, 'i') },
  { preset: 'reading', re: new RegExp(`read\\s*${NUM}\\s*pages?`, 'i') },
  { preset: 'outside', re: new RegExp(`(?:outside|walk(?:ed)?)\\s*(?:for)?\\s*${NUM}\\s*(?:min|minutes?)`, 'i') },
]

export interface LogContext {
  metrics: Metric[]
  /** Your own logged foods, matched before the built-in list. */
  myFoods?: FoodItem[]
  now?: Date
}

/** Splits a message into separate things to log: sentences, or "and then", "also". */
export function splitClauses(text: string): string[] {
  return text.split(/(?<=[.!?;])\s+|\s+(?:and then|also|plus)\s+/i).map((s) => s.trim().replace(/[.!?;]+$/, '')).filter(Boolean)
}

export function parseLog(text: string, ctx: LogContext): LogIntent[] {
  return splitClauses(text).map((c) => parseClause(c, ctx))
}

export function parseClause(raw: string, ctx: LogContext): LogIntent {
  const t = raw.trim()
  const lower = t.toLowerCase()

  // journal and gratitude, by an explicit start
  const journal = t.match(/^(?:journal|note|dear diary|today)\s*[:,-]\s*(.+)$/i)
  if (journal) return { kind: 'journal', text: journal[1].trim() }
  const grateful = t.match(/^(?:i(?:'m| am)\s+)?(?:grateful|thankful)\s+(?:for\s+)?(.+)$/i)
  if (grateful) return { kind: 'journal', text: grateful[1].trim(), gratitude: true }

  // homework has a due date
  if (/\bdue\b/i.test(t)) return { kind: 'assignment', text: t }

  // money in or out
  const spent = lower.match(/\b(?:spent|paid|pay|bought|cost|was)\b.*?\$?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars|bucks)?/) ?? lower.match(/\$\s*(\d[\d,]*(?:\.\d{1,2})?)\s+(?:on|for|at)\b/)
  const earned = lower.match(/\b(?:got paid|earned|made|got|received|paycheck(?: of)?)\b\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:dollars|bucks)?/)
  const moneyHit = earned && /\$|dollars|bucks|paid|paycheck|earned|made/.test(lower) ? { m: earned, kind: 'income' as const } : spent && (/\$|dollars|bucks|spent|paid|bought|cost/.test(lower)) ? { m: spent, kind: 'expense' as const } : null
  if (moneyHit) {
    const cents = parseCents(moneyHit.m[1])
    if (cents !== null) {
      const table = moneyHit.kind === 'expense' ? MONEY_CATEGORY : INCOME_CATEGORY
      const category = table.find(([re]) => re.test(t))?.[1] ?? 'Other'
      const note = t.replace(/\$?\s*\d[\d,]*(?:\.\d{1,2})?\s*(?:dollars|bucks)?/i, '').replace(/^(?:i\s+)?(?:spent|paid|bought|got paid|earned|made|got|received)\s*/i, '').replace(/^\s*(?:on|for|at)\s+/i, '').replace(/\s+/g, ' ').trim()
      if (CATEGORIES[moneyHit.kind].includes(category)) return { kind: 'money', moneyKind: moneyHit.kind, cents, category, note: note ? note[0].toUpperCase() + note.slice(1, 80) : undefined }
    }
  }

  // trackers
  for (const p of METRIC_PATTERNS) {
    const m = t.match(p.re)
    if (!m) continue
    const groups = m.slice(1).filter((g) => g !== undefined)
    let value = num(groups[0].toLowerCase().replace(/,/g, ''))
    if (p.preset === 'steps') value = p.scale!(value, groups[1] ?? '')
    if (p.preset === 'screen') {
      const unit = (m[2] ?? 'min').toLowerCase()
      value = unit.startsWith('h') ? Math.round(value * 60 + Number(m[3] ?? 0)) : value
    }
    if (!Number.isFinite(value) || value <= 0) continue
    const preset = PRESETS.find((x) => x.preset === p.preset)!
    const metric = ctx.metrics.find((x) => x.preset === p.preset && !x.archived)
    return { kind: 'metric', preset: p.preset, metricId: metric?.id, name: metric?.name ?? preset.name, value, unit: metric?.unit ?? preset.unit, mode: p.mode ?? (preset.mode === 'last' ? 'set' : 'add') }
  }

  // a gym set: "bench 185 for 8", "squat 225x5", "3 sets of 10 pull-ups at 0"
  const gym = t.match(/^(?:did\s+)?([a-z][a-z \-']{2,30}?)\s+(\d{1,4}(?:\.\d)?)\s*(?:lbs?|pounds|kg)?\s*(?:for|x|×)\s*(\d{1,3})(?:\s*reps?)?(?:\s*(?:for|x|×)?\s*(\d{1,2})\s*sets?)?/i)
  if (gym && !findFood(gym[1], ctx.myFoods)) {
    return { kind: 'gym', exercise: titleCase(gym[1].replace(/\b(press)\b/i, 'press').trim()), weight: Number(gym[2]), reps: Number(gym[3]), sets: gym[4] ? Number(gym[4]) : 1 }
  }

  // food: "ate two eggs and toast", "had a chicken burrito for lunch", "breakfast: oatmeal"
  const food = t.match(/^(?:i\s+)?(?:ate|had|eating|for\s+(breakfast|lunch|dinner|a snack)\s*(?:i\s+had)?|(breakfast|lunch|dinner|snack)\s*[:-]?)\s*(.+)$/i)
  if (food || findFood(t, ctx.myFoods)) {
    let rest = food ? food[3] : t
    const mealWord = (food?.[1] ?? food?.[2] ?? rest.match(/\bfor\s+(breakfast|lunch|dinner|a snack)\b/i)?.[1])?.toLowerCase()
    rest = rest.replace(/\bfor\s+(breakfast|lunch|dinner|a snack)\b/i, '')
    const meal = mealWord ? ((mealWord.includes('snack') ? 'snack' : mealWord) as Meal) : undefined
    const parts = rest.split(/\s*(?:,|\band\b|\bwith\b|\+)\s*/i).map((s) => s.trim()).filter(Boolean)
    const items = parts.map((p) => {
      const q = p.match(new RegExp(`^${NUM}\\s+(?:slices?\\s+of\\s+|pieces?\\s+of\\s+|bowls?\\s+of\\s+|cups?\\s+of\\s+)?(.+)$`, 'i'))
      const qty = q ? num(q[1].toLowerCase()) : 1
      const name = (q ? q[2] : p).replace(/^(?:a|an|some|the|my)\s+/i, '').trim()
      const hit = findFood(name, ctx.myFoods)
      return hit
        ? { name: hit.name, qty, calories: Math.round(hit.calories * qty), protein: Math.round(hit.protein * qty * 10) / 10, known: true }
        : { name: titleCase(name), qty, calories: null, protein: null, known: false }
    })
    if (items.length) return { kind: 'food', items, meal }
  }

  return { kind: 'unknown', text: t }
}

const titleCase = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase())

/** One line describing what will be saved, for the preview. */
export function describe(i: LogIntent): string {
  const n = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 1 })
  switch (i.kind) {
    case 'food': return `Food${i.meal ? ` (${i.meal})` : ''}: ${i.items.map((f) => `${f.qty !== 1 ? `${n(f.qty)} × ` : ''}${f.name}${f.known ? ` · ${n(f.calories!)} cal, ${n(f.protein!)} g` : ' · add numbers'}`).join('; ')}`
    case 'money': return `${i.moneyKind === 'expense' ? 'Spent' : 'Got'} $${(i.cents / 100).toFixed(2)} · ${i.category}${i.note ? ` · ${i.note}` : ''}`
    case 'metric': return `${i.name}: ${i.mode === 'add' ? '+' : ''}${n(i.value)} ${i.unit}${i.metricId ? '' : ' (adds this tracker)'}`
    case 'gym': return `Gym: ${i.exercise} ${i.sets > 1 ? `${i.sets} × ` : ''}${i.reps} reps${i.weight ? ` at ${n(i.weight)}` : ''}`
    case 'journal': return `${i.gratitude ? 'Good thing' : 'Journal'}: ${i.text}`
    case 'assignment': return `Homework: ${i.text}`
    case 'unknown': return `Not sure where this goes: “${i.text}”`
  }
}
