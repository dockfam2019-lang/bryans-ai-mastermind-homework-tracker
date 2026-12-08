import { describe, expect, it } from 'vitest'
import { duePushes, localClock, parseWindDowns, type PushRow } from './pushSchedule'

const row = (over: Partial<PushRow> = {}): PushRow => ({
  time_zone: 'America/Denver', check_in_on: 1, check_in_time: '20:00', last_check_in: null,
  wind_down_on: 0, wind_downs: null, last_wind_down_at: null, ...over,
})
// 2026-12-09 03:05 UTC is 2026-12-08 20:05 in Denver (UTC-7 in winter)
const at = (iso: string) => new Date(iso)

describe('push schedule', () => {
  it('reads the local clock in a time zone, across the date line from UTC', () => {
    expect(localClock(at('2026-12-09T03:05:00Z'), 'America/Denver')).toEqual({ date: '2026-12-08', minutes: 20 * 60 + 5 })
    expect(localClock(at('2026-12-09T03:05:00Z'), 'Not/AZone')).toEqual({ date: '2026-12-09', minutes: 3 * 60 + 5 })
  })

  it('follows daylight saving: 8 pm Denver is 02:00 UTC in summer', () => {
    expect(duePushes(row(), at('2026-07-09T02:01:00Z'))).toHaveLength(1)
    expect(duePushes(row(), at('2026-07-09T01:59:00Z'))).toHaveLength(0)
  })

  it('sends the check-in once, after its time, and not hours late', () => {
    expect(duePushes(row(), at('2026-12-09T02:59:00Z'))).toEqual([]) // 7:59 pm
    const due = duePushes(row(), at('2026-12-09T03:05:00Z'))
    expect(due).toHaveLength(1)
    expect(due[0]).toMatchObject({ kind: 'checkin', update: { last_check_in: '2026-12-08' } })
    expect(duePushes(row({ last_check_in: '2026-12-08' }), at('2026-12-09T03:10:00Z'))).toEqual([])
    expect(duePushes(row(), at('2026-12-09T06:01:00Z'))).toEqual([]) // 11:01 pm, three hours late
  })

  it('skips the check-in when it is turned off or already done today', () => {
    expect(duePushes(row({ check_in_on: 0 }), at('2026-12-09T03:05:00Z'))).toEqual([])
    expect(duePushes(row({ check_in_time: 'bad' }), at('2026-12-09T03:05:00Z'))).toEqual([])
  })

  it('sends a wind-down at its exact time, once', () => {
    const t = at('2026-12-09T04:00:00Z').getTime()
    const r = row({ check_in_on: 0, wind_down_on: 1, wind_downs: JSON.stringify([{ at: t, bed: '21:30' }, { at: t + 86400000, bed: '22:00' }]) })
    expect(duePushes(r, new Date(t - 60000))).toEqual([])
    const due = duePushes(r, new Date(t + 4 * 60000))
    expect(due).toEqual([{ kind: 'winddown', message: { title: 'Time to wind down', body: 'Aim for bed around 9:30 pm.', url: '#/life/sleep', tag: 'winddown' }, update: { last_wind_down_at: t } }])
    expect(duePushes({ ...r, last_wind_down_at: t }, new Date(t + 9 * 60000))).toEqual([])
    expect(duePushes(r, new Date(t + 181 * 60000))).toEqual([])
    expect(duePushes({ ...r, wind_down_on: 0 }, new Date(t + 4 * 60000))).toEqual([])
  })

  it('ignores a broken wind-down list', () => {
    expect(parseWindDowns('not json')).toEqual([])
    expect(parseWindDowns(JSON.stringify([{ at: 'x', bed: '21:00' }, { at: 5, bed: '9pm' }, { at: 6, bed: '21:00' }]))).toEqual([{ at: 6, bed: '21:00' }])
  })
})
