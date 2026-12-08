import { describe, expect, it } from 'vitest'
import { chargesSoon, goalDue, goalProgress, monthlyCost, nextCharge, nextOccurrence, savingsPlan, sortGoals, upcoming } from './goals'
import { hasContent, journalStreak, memories, promptFor, PROMPTS, wordCount, yearPixels } from './journal'
import { dayValue, goalMet, metricStreak, PRESETS, series, todayLine, trend, trendChange, weekHitRate } from './metrics'
import type { Goal, JournalEntry, LifeEvent, Metric, MetricLog, MoodCheckin, SavingsGoal, Subscription } from './types'

let n = 0
const base = () => ({ id: `x${++n}`, createdAt: n, updatedAt: n })
const metric = (preset: string): Metric => ({ ...base(), ...PRESETS.find((p) => p.preset === preset)! })
const log = (m: Metric, localDate: string, value: number): MetricLog => ({ ...base(), metricId: m.id, localDate, value })

describe('trackers', () => {
  it('adds up water but keeps the latest weight', () => {
    const water = metric('water'), weight = metric('weight')
    const logs = [log(water, '2026-12-08', 1), log(water, '2026-12-08', 2), log(weight, '2026-12-08', 171), log(weight, '2026-12-08', 170.4), log(water, '2026-12-07', 9)]
    expect(dayValue(water, logs, '2026-12-08')).toBe(3)
    expect(dayValue(weight, logs, '2026-12-08')).toBe(170.4)
    expect(dayValue(water, logs, '2026-12-06')).toBeNull()
  })

  it('reads goals as floors or ceilings', () => {
    expect(goalMet(metric('water'), 8)).toBe(true)
    expect(goalMet(metric('water'), 7)).toBe(false)
    expect(goalMet(metric('screen'), 150)).toBe(true)
    expect(goalMet(metric('screen'), 200)).toBe(false)
    expect(goalMet(metric('screen'), null)).toBe(false)
    expect(goalMet(metric('weight'), 170)).toBe(false)
  })

  it('counts streaks and the best run', () => {
    const w = metric('water')
    const logs = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].map((d) => log(w, d, 8))
    expect(metricStreak(w, logs, '2026-12-08')).toEqual({ current: 4, best: 4 })
    expect(metricStreak(w, [...logs, log(w, '2026-12-08', 8)], '2026-12-08').current).toBe(5)
    expect(metricStreak(w, logs, '2026-12-10').current).toBe(0)
  })

  it('makes a series, a smoothed trend and a week hit rate', () => {
    const wt = metric('weight')
    const logs = [log(wt, '2026-12-01', 180), log(wt, '2026-12-03', 178), log(wt, '2026-12-08', 176)]
    const s = series(wt, logs, '2026-12-08', 8)
    expect(s.map((p) => p.value)).toEqual([180, null, 178, null, null, null, null, 176])
    expect(trend(s)).toEqual([180, 180, 179, 179, 179, 179, 179, 177])
    expect(trendChange(s)).toBe(-3)
    const w = metric('water')
    expect(weekHitRate(w, [log(w, '2026-12-08', 8), log(w, '2026-12-07', 3)], '2026-12-08')).toBeCloseTo(1 / 7)
  })

  it('describes today in words', () => {
    expect(todayLine(metric('water'), 6)).toBe('6 of 8 cups')
    expect(todayLine(metric('water'), 9)).toBe('9 cups, goal reached')
    expect(todayLine(metric('screen'), 200)).toBe('200 min, 20 over your max')
    expect(todayLine(metric('screen'), null)).toBe('Not logged today (max 180 min)')
    expect(todayLine(metric('weight'), 170.4)).toBe('170.4 lb')
  })
})

const page = (localDate: string, text = 'Good day', gratitude: string[] = []): JournalEntry => ({ ...base(), localDate, text, gratitude })

describe('journal', () => {
  it('keeps one prompt per day and changes it the next', () => {
    expect(promptFor('2026-12-08')).toBe(promptFor('2026-12-08'))
    expect(promptFor('2026-12-08')).not.toBe(promptFor('2026-12-09'))
    expect(PROMPTS).toContain(promptFor('1999-01-01'))
  })

  it('counts words, content and streaks', () => {
    expect(wordCount('  one two\nthree ')).toBe(3)
    expect(hasContent(page('2026-12-08', ' ', ['', 'sunshine']))).toBe(true)
    expect(hasContent(page('2026-12-08', ' ', ['  ']))).toBe(false)
    const e = [page('2026-12-06'), page('2026-12-07'), page('2026-12-08', '')]
    expect(journalStreak(e, '2026-12-08')).toBe(2)
  })

  it('brings back a week, a month and years ago', () => {
    const e = [page('2026-12-01', 'week'), page('2026-11-08', 'month'), page('2025-12-08', 'year'), page('2023-12-08', 'three'), page('2026-12-02', 'other')]
    expect(memories(e, '2026-12-08').map((m) => m.label)).toEqual(['A week ago', 'A month ago', 'A year ago today', '3 years ago today'])
    expect(memories([page('2025-12-08', 'jan')], '2026-01-08').map((m) => m.label)).toEqual(['A month ago'])
  })

  it('lays out a year of moods, latest check-in winning', () => {
    const mood = (localDate: string, m: 1 | 2 | 3 | 4 | 5): MoodCheckin => ({ ...base(), localDate, mood: m })
    const px = yearPixels([mood('2028-02-29', 2), mood('2028-02-29', 5), mood('2027-12-31', 1)], 2028)
    expect(px).toHaveLength(366)
    expect(px.find((p) => p.date === '2028-02-29')!.mood).toBe(5)
    expect(px[0]).toEqual({ date: '2028-01-01', mood: null })
  })
})

const goal = (over: Partial<Goal>): Goal => ({ ...base(), title: 'G', area: 'skills', steps: [], ...over })

describe('goals and countdowns', () => {
  it('measures progress and the date', () => {
    expect(goalProgress(goal({ steps: [{ id: 'a', title: 'a', done: true }, { id: 'b', title: 'b', done: false }] }))).toBe(0.5)
    expect(goalProgress(goal({ doneAt: '2026-12-01' }))).toBe(1)
    expect(goalDue(goal({ targetDate: '2026-12-20' }), '2026-12-08')).toBe('12 days left')
    expect(goalDue(goal({ targetDate: '2026-12-07' }), '2026-12-08')).toBe('1 day past the date')
    expect(goalDue(goal({}), '2026-12-08')).toBeNull()
  })

  it('sorts open goals by date, then finished ones', () => {
    const a = goal({ title: 'later', targetDate: '2027-01-01' }), b = goal({ title: 'soon', targetDate: '2026-12-20' }), c = goal({ title: 'undated' }), d = goal({ title: 'done', doneAt: '2026-12-01' })
    expect(sortGoals([d, c, a, b]).map((g) => g.title)).toEqual(['soon', 'later', 'undated', 'done'])
  })

  it('rolls yearly events forward, Feb 29 included', () => {
    expect(nextOccurrence({ date: '2008-12-20', yearly: true }, '2026-12-08')).toBe('2026-12-20')
    expect(nextOccurrence({ date: '2008-03-01', yearly: true }, '2026-12-08')).toBe('2027-03-01')
    expect(nextOccurrence({ date: '2008-02-29', yearly: true }, '2026-12-08')).toBe('2027-02-28')
    expect(nextOccurrence({ date: '2008-02-29', yearly: true }, '2027-12-08')).toBe('2028-02-29')
    expect(nextOccurrence({ date: '2026-12-01', yearly: false }, '2026-12-08')).toBeNull()
  })

  it('lists what is coming with ages for birthdays', () => {
    const ev = (title: string, date: string, kind: LifeEvent['kind'], yearly: boolean): LifeEvent => ({ ...base(), title, date, kind, yearly })
    const u = upcoming([ev('Trip', '2026-12-20', 'trip', false), ev('Mom', '1980-12-10', 'birthday', true), ev('Past', '2026-01-01', 'event', false)], '2026-12-08')
    expect(u.map((x) => [x.event.title, x.days, x.age])).toEqual([['Mom', 2, 46], ['Trip', 12, undefined]])
  })
})

describe('savings and subscriptions', () => {
  it('plans weekly savings to make the date', () => {
    const g: SavingsGoal = { ...base(), name: 'Car', targetCents: 200000, targetDate: '2027-03-02', deposits: [{ localDate: '2026-12-01', cents: 50000 }] }
    // 84 days = 12 weeks, $1,500 left
    expect(savingsPlan(g, '2026-12-08')).toEqual({ saved: 50000, left: 150000, share: 0.25, perWeek: 12500, weeksLeft: 12 })
    expect(savingsPlan({ ...g, targetDate: undefined }, '2026-12-08').perWeek).toBeNull()
  })

  it('rolls charges forward and totals the monthly cost', () => {
    const sub = (name: string, cents: number, cycle: Subscription['cycle'], nextDate: string): Subscription => ({ ...base(), name, cents, cycle, nextDate })
    expect(nextCharge({ nextDate: '2026-01-31', cycle: 'monthly' }, '2026-12-08')).toBe('2026-12-28')
    expect(nextCharge({ nextDate: '2025-06-15', cycle: 'yearly' }, '2026-12-08')).toBe('2027-06-15')
    const subs = [sub('Spotify', 1199, 'monthly', '2026-12-15'), sub('Game pass', 12000, 'yearly', '2027-05-01')]
    expect(monthlyCost(subs)).toBe(2199)
    expect(chargesSoon(subs, '2026-12-08').map((c) => c.sub.name)).toEqual(['Spotify'])
  })
})
