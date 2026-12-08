// Trackers: anything counted each day. Water and steps add up; weight keeps the latest number.
import { addDays } from './dates'
import type { LocalDate, Metric, MetricLog } from './types'

export type MetricPreset = Pick<Metric, 'name' | 'unit' | 'mode' | 'direction' | 'goal' | 'step' | 'color'> & { preset: string; blurb: string }

export const PRESETS: MetricPreset[] = [
  { preset: 'water', name: 'Water', unit: 'cups', mode: 'sum', direction: 'atLeast', goal: 8, step: 1, color: '#6fb4ff', blurb: 'Cups a day' },
  { preset: 'steps', name: 'Steps', unit: 'steps', mode: 'sum', direction: 'atLeast', goal: 8000, step: 1000, color: '#5fe1c2', blurb: 'From your phone or watch' },
  { preset: 'scripture', name: 'Scripture study', unit: 'min', mode: 'sum', direction: 'atLeast', goal: 15, step: 5, color: '#ffb23e', blurb: 'Minutes of study a day' },
  { preset: 'screen', name: 'Screen time', unit: 'min', mode: 'last', direction: 'atMost', goal: 180, step: 15, color: '#ff9c7a', blurb: 'Copy it from your phone at night' },
  { preset: 'weight', name: 'Weight', unit: 'lb', mode: 'last', direction: 'none', step: 1, color: '#c9a7ff', blurb: 'Trend, not a goal' },
  { preset: 'meditation', name: 'Quiet time', unit: 'min', mode: 'sum', direction: 'atLeast', goal: 10, step: 5, color: '#8fd3ff', blurb: 'Prayer, meditation or just quiet' },
  { preset: 'reading', name: 'Reading for fun', unit: 'pages', mode: 'sum', direction: 'atLeast', goal: 20, step: 5, color: '#f7d774', blurb: 'Pages a day' },
  { preset: 'outside', name: 'Time outside', unit: 'min', mode: 'sum', direction: 'atLeast', goal: 30, step: 10, color: '#7fdc7f', blurb: 'Fresh air counts' },
  { preset: 'phone-free', name: 'Phone-free hours', unit: 'h', mode: 'sum', direction: 'atLeast', goal: 2, step: 1, color: '#b9c2d0', blurb: 'Hours with the phone away' },
  { preset: 'kindness', name: 'Kind acts', unit: 'acts', mode: 'sum', direction: 'atLeast', goal: 1, step: 1, color: '#ff8fb1', blurb: 'Something nice for someone' },
]

/** The day's value: the sum of entries, or the latest one. Null when nothing was logged. */
export function dayValue(metric: Pick<Metric, 'id' | 'mode'>, logs: MetricLog[], date: LocalDate): number | null {
  const day = logs.filter((l) => l.metricId === metric.id && l.localDate === date)
  if (day.length === 0) return null
  if (metric.mode === 'last') return day.reduce((a, b) => (b.createdAt >= a.createdAt ? b : a)).value
  return Math.round(day.reduce((s, l) => s + l.value, 0) * 100) / 100
}

/** Whether a day's value meets the goal. Days with nothing logged never count. */
export function goalMet(metric: Pick<Metric, 'direction' | 'goal'>, value: number | null): boolean {
  if (value === null || metric.goal === undefined || metric.direction === 'none') return false
  return metric.direction === 'atLeast' ? value >= metric.goal : value <= metric.goal
}

/** Days in a row meeting the goal. Today counts once met; until then the streak runs through yesterday. */
export function metricStreak(metric: Metric, logs: MetricLog[], today: LocalDate): { current: number; best: number } {
  const own = logs.filter((l) => l.metricId === metric.id)
  const met = new Set([...new Set(own.map((l) => l.localDate))].filter((d) => goalMet(metric, dayValue(metric, own, d))))
  let d = met.has(today) ? today : addDays(today, -1)
  let current = 0
  while (met.has(d)) { current++; d = addDays(d, -1) }
  let best = 0
  let run = 0
  let prev: LocalDate | null = null
  for (const day of [...met].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1
    best = Math.max(best, run)
    prev = day
  }
  return { current, best }
}

/** The last `days` days, oldest first. */
export function series(metric: Metric, logs: MetricLog[], today: LocalDate, days = 30): { date: LocalDate; value: number | null }[] {
  const own = logs.filter((l) => l.metricId === metric.id)
  return Array.from({ length: days }, (_, i) => { const date = addDays(today, i - days + 1); return { date, value: dayValue(metric, own, date) } })
}

/** A 7-day moving average over logged days, for weight: smooths out water-weight swings. */
export function trend(points: { date: LocalDate; value: number | null }[], window = 7): (number | null)[] {
  return points.map((_, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1).map((p) => p.value).filter((v): v is number => v !== null)
    return slice.length ? Math.round((slice.reduce((s, v) => s + v, 0) / slice.length) * 10) / 10 : null
  })
}

/** Change over the last 30 days of the smoothed line, or null without two points. */
export function trendChange(points: { date: LocalDate; value: number | null }[]): number | null {
  const t = trend(points).filter((v): v is number => v !== null)
  return t.length >= 2 ? Math.round((t[t.length - 1] - t[0]) * 10) / 10 : null
}

/** Share of the last 7 days that met the goal, for the overview. */
export function weekHitRate(metric: Metric, logs: MetricLog[], today: LocalDate): number {
  return series(metric, logs, today, 7).filter((p) => goalMet(metric, p.value)).length / 7
}

/** A short line about today: "6 of 8 cups", "2h 10m of 3h max", "172.4 lb". */
export function todayLine(metric: Metric, value: number | null): string {
  const v = value ?? 0
  const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (metric.direction === 'none' || metric.goal === undefined) return value === null ? 'Not logged today' : `${fmt(v)} ${metric.unit}`
  if (metric.direction === 'atLeast') return v >= metric.goal ? `${fmt(v)} ${metric.unit}, goal reached` : `${fmt(v)} of ${fmt(metric.goal)} ${metric.unit}`
  return value === null ? `Not logged today (max ${fmt(metric.goal)} ${metric.unit})` : v <= metric.goal ? `${fmt(v)} ${metric.unit}, under your ${fmt(metric.goal)} max` : `${fmt(v)} ${metric.unit}, ${fmt(v - metric.goal)} over your max`
}
