import { describe, expect, it } from 'vitest'
import { dailyRings } from './rings'

const z = { createdAt: 0, updatedAt: 0 }
const empty = { today: '2026-11-17', focusSessions: [], logs: [], gym: [], sleep: [], settings: {} }

describe('dailyRings', () => {
  it('starts empty, with a gentle prompt for rest', () => {
    const r = dailyRings(empty)
    expect(r.map((x) => [x.id, x.progress, x.closed])).toEqual([['focus', 0, false], ['life', 0, false], ['rest', 0, false]])
    expect(r[2].text).toBe('log last night')
  })

  it('fills focus from today\'s school sessions only, life from a hobby or workout, rest from last night', () => {
    const r = dailyRings({
      ...empty,
      settings: { studyMinutesPerDay: 60, sleepHours: 8 },
      focusSessions: [
        { ...z, id: 'a', targetType: 'assignment', targetId: 'x', localDate: '2026-11-17', startedAt: 0, minutes: 45 },
        { ...z, id: 'b', targetType: 'hobby', targetId: 'h', localDate: '2026-11-17', startedAt: 0, minutes: 30 },
        { ...z, id: 'c', targetType: 'assignment', targetId: 'x', localDate: '2026-11-16', startedAt: 0, minutes: 99 },
      ],
      gym: [{ ...z, id: 'g', localDate: '2026-11-17', split: 'legs', exercises: [] }],
      sleep: [{ ...z, id: 's', localDate: '2026-11-17', bedtime: '00:00', wake: '06:00', minutes: 360 }],
    })
    expect(r[0]).toMatchObject({ progress: 0.75, text: '45m of 1h', closed: false })
    expect(r[1]).toMatchObject({ progress: 1, closed: true, text: '1 thing for you' })
    expect(r[2]).toMatchObject({ progress: 0.75, text: '6h of 8h', closed: false })
  })

  it('caps progress at a full ring', () => {
    const r = dailyRings({ ...empty, settings: { studyMinutesPerDay: 30 }, focusSessions: [{ ...z, id: 'a', targetType: 'course', targetId: 'c', localDate: '2026-11-17', startedAt: 0, minutes: 90 }] })
    expect(r[0]).toMatchObject({ progress: 1, closed: true })
  })
})
