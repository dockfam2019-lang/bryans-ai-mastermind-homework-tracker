import { describe, expect, it } from 'vitest'
import { buildLifeMap, neighbours, radius, seedPositions, settle, type MapData } from './lifemap'
import { PRESETS } from './metrics'
import type { Settings } from './types'

const today = '2026-12-08'
let n = 0
const base = () => ({ id: `id${++n}`, createdAt: n, updatedAt: n })
const empty = (): MapData => ({
  today, settings: { ...base(), id: 'main', theme: 'dark', weekStart: 0, gameEnabled: false, aiEnabled: false, aiTone: 'balanced', notifications: true, seeded: true } as Settings,
  assignments: [], courses: [], reading: [], hobbies: [], logs: [], sleep: [], gym: [], food: [], money: [], metrics: [], metricLogs: [],
  journal: [], goals: [], events: [], savings: [], subscriptions: [],
})

describe('life map', () => {
  it('always has you and every area, each linked to you', () => {
    const { nodes, links } = buildLifeMap(empty())
    expect(nodes.find((x) => x.id === 'me')).toBeTruthy()
    const areas = nodes.filter((x) => x.kind === 'area').map((x) => x.id)
    expect(areas).toEqual(['school', 'reading', 'hobbies', 'sleep', 'gym', 'food', 'money', 'trackers', 'journal', 'goals', 'faith'])
    for (const a of areas) expect(links).toContainEqual({ source: 'me', target: a, kind: 'core' })
  })

  it('hangs your things off their areas and links goals to where they belong', () => {
    const d = empty()
    const course = { ...base(), name: 'Chemistry', color: '#f00', schedule: { kind: 'weekly' as const, meetings: [] } }
    d.courses = [course]
    d.assignments = [{ ...base(), courseId: course.id, title: 'Lab', dueDate: '2026-12-10', status: 'todo' } as MapData['assignments'][0]]
    const water = { ...base(), ...PRESETS[0] }
    d.metrics = [water]
    d.metricLogs = [{ ...base(), metricId: water.id, localDate: today, value: 8 }]
    const goal = { ...base(), title: 'Ace chem', area: 'school' as const, steps: [] }
    d.goals = [goal]
    const { nodes, links } = buildLifeMap(d)
    expect(links).toContainEqual({ source: 'school', target: `course:${course.id}`, kind: 'child' })
    expect(nodes.find((x) => x.id === `course:${course.id}`)!.lines[0]).toBe('1 assignment open')
    expect(nodes.find((x) => x.id === `metric:${water.id}`)!.done).toBe(true)
    expect(nodes.find((x) => x.id === 'trackers')!.done).toBe(true)
    expect(links).toContainEqual({ source: `goal:${goal.id}`, target: 'school', kind: 'cross' })
    expect(nodes.find((x) => x.id === 'school')!.lines).toContain('1 due in the next 7 days')
  })

  it('sizes balls by activity', () => {
    expect(radius({ kind: 'area', activity: 1 })).toBeGreaterThan(radius({ kind: 'area', activity: 0 }))
    expect(radius({ kind: 'me', activity: 0 })).toBeGreaterThan(radius({ kind: 'area', activity: 1 }))
  })

  it('settles into a spread-out layout with no two balls on top of each other', () => {
    const d = empty()
    d.hobbies = Array.from({ length: 6 }, (_, i) => ({ ...base(), name: `H${i}`, icon: '', color: '#fff', cadence: { kind: 'daily' } } as unknown as MapData['hobbies'][0]))
    const { nodes, links } = buildLifeMap(d)
    seedPositions(nodes)
    settle(nodes, links)
    for (const x of nodes) expect(Number.isFinite(x.x) && Number.isFinite(x.y)).toBe(true)
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      expect(Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)).toBeGreaterThan(radius(nodes[i]) + radius(nodes[j]) - 2)
    }
    expect(Math.hypot(nodes[0].x, nodes[0].y)).toBeLessThan(60)
  })

  it('finds a node’s neighbours', () => {
    const { links } = buildLifeMap(empty())
    const near = neighbours('food', links)
    expect(near.has('me')).toBe(true)
    expect(near.has('gym')).toBe(true)
    expect(near.has('money')).toBe(false)
  })
})
