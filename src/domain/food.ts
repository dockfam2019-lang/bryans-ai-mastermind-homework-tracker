// Food: what you ate today against a calorie and protein goal. Numbers are whatever you enter;
// there is no food database, so the app remembers your own foods for one-tap logging next time.
import { addDays } from './dates'
import type { FoodEntry, LocalDate, Meal } from './types'

export const DEFAULT_CALORIES = 2200
export const DEFAULT_PROTEIN = 120

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
]

/** A sensible meal for the time of day, so the form starts on the right one. */
export function mealForTime(d: Date): Meal {
  const h = d.getHours() + d.getMinutes() / 60
  if (h >= 4 && h < 10.5) return 'breakfast'
  if (h >= 10.5 && h < 14) return 'lunch'
  if (h >= 17 && h < 21) return 'dinner'
  return 'snack'
}

export interface Totals { calories: number; protein: number; count: number }

export function dayTotals(entries: FoodEntry[], date: LocalDate): Totals {
  const t = { calories: 0, protein: 0, count: 0 }
  for (const e of entries) {
    if (e.localDate !== date) continue
    t.calories += e.calories
    t.protein += e.protein
    t.count++
  }
  return t
}

/** The last 7 days, oldest first, ending today. */
export function lastSevenDays(entries: FoodEntry[], today: LocalDate): ({ date: LocalDate } & Totals)[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6)
    return { date, ...dayTotals(entries, date) }
  })
}

export interface RecentFood { name: string; calories: number; protein: number; meal: Meal; count: number; last: LocalDate }

/** Your own foods, most often eaten first, each with the numbers you used last time. */
export function recentFoods(entries: FoodEntry[], max = 8): RecentFood[] {
  const byName = new Map<string, RecentFood & { at: number }>()
  for (const e of entries) {
    const key = e.name.trim().toLowerCase()
    if (!key) continue
    const at = e.localDate + String(e.createdAt).padStart(15, '0')
    const prev = byName.get(key)
    if (!prev) { byName.set(key, { name: e.name.trim(), calories: e.calories, protein: e.protein, meal: e.meal, count: 1, last: e.localDate, at: e.createdAt }); continue }
    prev.count++
    const prevAt = prev.last + String(prev.at).padStart(15, '0')
    if (at > prevAt) Object.assign(prev, { name: e.name.trim(), calories: e.calories, protein: e.protein, meal: e.meal, last: e.localDate, at: e.createdAt })
  }
  return [...byName.values()]
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || b.at - a.at)
    .slice(0, max)
    .map(({ at: _at, ...f }) => f)
}

/**
 * Days in a row reaching the protein goal. Today counts once it is reached; until then the streak
 * runs through yesterday, so it does not read 0 every morning.
 */
export function proteinStreak(entries: FoodEntry[], today: LocalDate, goal: number): number {
  if (goal <= 0) return 0
  const hit = (d: LocalDate) => dayTotals(entries, d).protein >= goal
  let d = hit(today) ? today : addDays(today, -1)
  let n = 0
  while (hit(d) && n < 3660) { n++; d = addDays(d, -1) }
  return n
}

/** Checks a food before it is saved. Returns the cleaned entry, or a reason it cannot be saved. */
export function cleanFood(input: { name: string; calories: string | number; protein: string | number }): { name: string; calories: number; protein: number } | { error: string } {
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!name) return { error: 'Give the food a name.' }
  const num = (v: string | number) => (typeof v === 'number' ? v : v.trim() === '' ? 0 : Number(v))
  const calories = num(input.calories)
  const protein = num(input.protein)
  if (!Number.isFinite(calories) || calories < 0 || calories > 5000) return { error: 'Calories should be between 0 and 5,000.' }
  if (!Number.isFinite(protein) || protein < 0 || protein > 500) return { error: 'Protein should be between 0 and 500 grams.' }
  if (calories === 0 && protein === 0) return { error: 'Add the calories, the protein, or both.' }
  return { name, calories: Math.round(calories), protein: Math.round(protein * 10) / 10 }
}

/** Share of a goal, 0 to 1, for bars. */
export const share = (value: number, goal: number) => (goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0)
