import { describe, expect, it } from 'vitest'
import { cleanFood, dayTotals, lastSevenDays, mealForTime, proteinStreak, recentFoods, share } from './food'
import type { FoodEntry } from './types'

let n = 0
const food = (localDate: string, name: string, calories: number, protein: number, meal: FoodEntry['meal'] = 'lunch'): FoodEntry =>
  ({ id: `f${++n}`, createdAt: n, updatedAt: n, localDate, name, calories, protein, meal })

describe('food', () => {
  it('adds up one day only', () => {
    const e = [food('2026-12-08', 'Eggs', 210, 18), food('2026-12-08', 'Chicken bowl', 650, 45), food('2026-12-07', 'Pizza', 900, 30)]
    expect(dayTotals(e, '2026-12-08')).toEqual({ calories: 860, protein: 63, count: 2 })
    expect(dayTotals(e, '2026-12-06')).toEqual({ calories: 0, protein: 0, count: 0 })
  })

  it('gives seven days ending today, oldest first', () => {
    const days = lastSevenDays([food('2026-12-08', 'Eggs', 210, 18)], '2026-12-08')
    expect(days.map((d) => d.date)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'])
    expect(days[6].calories).toBe(210)
  })

  it('picks a meal from the time of day', () => {
    expect(mealForTime(new Date(2026, 11, 8, 7, 30))).toBe('breakfast')
    expect(mealForTime(new Date(2026, 11, 8, 12, 0))).toBe('lunch')
    expect(mealForTime(new Date(2026, 11, 8, 15, 30))).toBe('snack')
    expect(mealForTime(new Date(2026, 11, 8, 18, 45))).toBe('dinner')
    expect(mealForTime(new Date(2026, 11, 8, 23, 10))).toBe('snack')
  })

  it('remembers foods by name, most eaten first, with the latest numbers', () => {
    const e = [
      food('2026-12-01', 'Protein shake', 160, 30, 'snack'),
      food('2026-12-03', 'protein shake ', 180, 32, 'snack'),
      food('2026-12-05', 'Burrito', 800, 35),
      food('2026-12-02', 'Protein Shake', 150, 28, 'breakfast'),
    ]
    const r = recentFoods(e)
    expect(r[0]).toMatchObject({ name: 'protein shake', calories: 180, protein: 32, count: 3, last: '2026-12-03' })
    expect(r[1]).toMatchObject({ name: 'Burrito', count: 1 })
  })

  it('counts protein streaks without zeroing every morning', () => {
    const e = [food('2026-12-05', 'A', 1, 130), food('2026-12-06', 'A', 1, 125), food('2026-12-07', 'A', 1, 120), food('2026-12-08', 'A', 1, 40)]
    expect(proteinStreak(e, '2026-12-08', 120)).toBe(3)
    expect(proteinStreak([...e, food('2026-12-08', 'B', 1, 90)], '2026-12-08', 120)).toBe(4)
    expect(proteinStreak(e, '2026-12-10', 120)).toBe(0)
  })

  it('checks a food before saving', () => {
    expect(cleanFood({ name: '  Greek   yogurt ', calories: '150', protein: '15.55' })).toEqual({ name: 'Greek yogurt', calories: 150, protein: 15.6 })
    expect(cleanFood({ name: '', calories: '100', protein: '' })).toEqual({ error: 'Give the food a name.' })
    expect(cleanFood({ name: 'Water', calories: '', protein: '' })).toHaveProperty('error')
    expect(cleanFood({ name: 'Too much', calories: '9000', protein: '' })).toHaveProperty('error')
    expect(cleanFood({ name: 'Bad', calories: 'abc', protein: '' })).toHaveProperty('error')
  })

  it('clamps bar shares', () => {
    expect(share(60, 120)).toBe(0.5)
    expect(share(300, 120)).toBe(1)
    expect(share(10, 0)).toBe(0)
  })
})
