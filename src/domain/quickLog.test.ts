import { describe as group, expect, it } from 'vitest'
import { findFood, searchFoods } from './foodDb'
import { PRESETS } from './metrics'
import { describe, parseLog } from './quickLog'
import type { Metric } from './types'

const water: Metric = { id: 'w1', createdAt: 1, updatedAt: 1, ...PRESETS.find((p) => p.preset === 'water')! }
const ctx = { metrics: [water] }
const one = (s: string) => { const r = parseLog(s, ctx); expect(r).toHaveLength(1); return r[0] }

group('food list', () => {
  it('finds foods by name, alias and plural', () => {
    expect(findFood('eggs')?.name).toBe('Egg')
    expect(findFood('a slice of pizza')?.name).toBe('Cheese pizza')
    expect(findFood('chipotle bowl')?.name).toBe('Burrito bowl')
    expect(findFood('pepperoni pizza')?.name).toBe('Pepperoni pizza')
    expect(findFood('kale smoothie bowl thing')?.name).toBe('Smoothie')
    expect(findFood('zzz')).toBeUndefined()
  })
  it('searches as you type', () => {
    expect(searchFoods('chi').map((f) => f.name)).toContain('Chicken breast')
    expect(searchFoods('c')).toEqual([])
  })
})

group('log anything', () => {
  it('reads food with amounts and a meal', () => {
    const f = one('ate two eggs and toast for breakfast')
    expect(f).toMatchObject({ kind: 'food', meal: 'breakfast', items: [{ name: 'Egg', qty: 2, calories: 144, protein: 12, known: true }, { name: 'Toast', qty: 1, known: true }] })
    expect(one('lunch: chicken burrito')).toMatchObject({ kind: 'food', meal: 'lunch', items: [{ name: 'Chicken burrito', calories: 700 }] })
    expect(one('had a dragonfruit bowl')).toMatchObject({ kind: 'food', items: [{ name: 'Dragonfruit bowl', known: false, calories: null }] })
  })

  it('reads money spent and earned, with a category', () => {
    expect(one('spent 12.50 on lunch at chipotle')).toMatchObject({ kind: 'money', moneyKind: 'expense', cents: 1250, category: 'Food', note: 'Lunch at chipotle' })
    expect(one('paid $40 for gas')).toMatchObject({ kind: 'money', moneyKind: 'expense', cents: 4000, category: 'Gas' })
    expect(one('got paid 120 dollars from my job')).toMatchObject({ kind: 'money', moneyKind: 'income', cents: 12000, category: 'Job' })
    expect(one('bought a hoodie for $35')).toMatchObject({ kind: 'money', cents: 3500, category: 'Shopping' })
  })

  it('reads trackers, adding or setting', () => {
    expect(one('drank 3 cups of water')).toMatchObject({ kind: 'metric', preset: 'water', metricId: 'w1', value: 3, mode: 'add' })
    expect(one('walked 8,500 steps')).toMatchObject({ preset: 'steps', value: 8500, metricId: undefined })
    expect(one('10k steps')).toMatchObject({ preset: 'steps', value: 10000 })
    expect(one('weighed 171.4')).toMatchObject({ preset: 'weight', value: 171.4, mode: 'set' })
    expect(one('screen time 3h 20m')).toMatchObject({ preset: 'screen', value: 200, mode: 'set' })
    expect(one('read scriptures for 15 minutes')).toMatchObject({ preset: 'scripture', value: 15 })
    expect(one('read 20 pages')).toMatchObject({ preset: 'reading', value: 20 })
  })

  it('reads a gym set', () => {
    expect(one('bench press 185 for 8')).toMatchObject({ kind: 'gym', exercise: 'Bench press', weight: 185, reps: 8, sets: 1 })
    expect(one('squat 225x5 3 sets')).toMatchObject({ kind: 'gym', exercise: 'Squat', weight: 225, reps: 5, sets: 3 })
  })

  it('sends journal lines, gratitude and homework to the right place', () => {
    expect(one('journal: great practice today')).toEqual({ kind: 'journal', text: 'great practice today' })
    expect(one("I'm grateful for my mom")).toEqual({ kind: 'journal', text: 'my mom', gratitude: true })
    expect(one('math ch5 problems due fri')).toEqual({ kind: 'assignment', text: 'math ch5 problems due fri' })
    expect(one('blorp')).toEqual({ kind: 'unknown', text: 'blorp' })
  })

  it('splits several things in one go', () => {
    const r = parseLog('Ate a banana. Spent 5 on a smoothie; drank 2 cups of water', ctx)
    expect(r.map((x) => x.kind)).toEqual(['food', 'money', 'metric'])
  })

  it('describes each preview line', () => {
    expect(describe(one('ate two eggs'))).toBe('Food: 2 × Egg · 144 cal, 12 g')
    expect(describe(one('walked 8000 steps'))).toBe('Steps: +8,000 steps (adds this tracker)')
    expect(describe(one('spent 12 on lunch'))).toBe('Spent $12.00 · Food · Lunch')
  })
})
