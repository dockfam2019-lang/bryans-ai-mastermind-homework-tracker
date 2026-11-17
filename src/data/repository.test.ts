import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDexieRepository } from './dexieRepository'
import { ensureSettings, seedSample } from './seed'

let n = 0
const fresh = () => createDexieRepository(`test-${n++}`)

describe('dexie repository', () => {
  let repo: ReturnType<typeof fresh>
  beforeEach(() => { repo = fresh() })

  it('creates records with ids and timestamps and updates them in place', async () => {
    const c = await repo.courses.put({ name: 'Algebra II', color: '#fff', schedule: { kind: 'weekly', meetings: [] } })
    expect(c.id).toBeTruthy()
    expect(c.createdAt).toBeLessThanOrEqual(c.updatedAt)
    await new Promise((r) => setTimeout(r, 5))
    const u = await repo.courses.put({ ...c, name: 'Algebra 2' })
    expect(u.id).toBe(c.id)
    expect(u.createdAt).toBe(c.createdAt)
    expect(u.updatedAt).toBeGreaterThan(c.updatedAt)
    expect((await repo.courses.all()).map((x) => x.name)).toEqual(['Algebra 2'])
  })

  it('removes records and queries by index', async () => {
    const a = await repo.hobbies.put({ name: 'Guitar', icon: 'g', color: '#fff', cadence: { kind: 'daily' } })
    await repo.logs.put({ hobbyId: a.id, localDate: '2026-11-10', at: 1 })
    await repo.logs.put({ hobbyId: 'other', localDate: '2026-11-10', at: 2 })
    expect(await repo.logs.byIndex('hobbyId', a.id)).toHaveLength(1)
    await repo.hobbies.remove(a.id)
    expect(await repo.hobbies.get(a.id)).toBeUndefined()
    expect(await repo.logs.count()).toBe(2)
  })

  it('creates default settings once', async () => {
    const a = await ensureSettings(repo)
    const b = await ensureSettings(repo)
    expect(a.id).toBe('main')
    expect(b.createdAt).toBe(a.createdAt)
    expect(await repo.settings.count()).toBe(1)
  })

  it('seeds sample data relative to today', async () => {
    await seedSample(repo, '2026-11-10')
    expect(await repo.courses.count()).toBe(3)
    const open = (await repo.assignments.all()).filter((a) => a.status !== 'done')
    expect(open.some((a) => a.dueDate === '2026-11-10')).toBe(true)
    expect(await repo.attendance.count()).toBe(10)
    expect(await repo.sleep.count()).toBe(12)
    expect(await repo.gym.count()).toBe(9)
    expect((await repo.sleep.all()).some((s) => s.localDate === '2026-11-10')).toBe(false) // last night is left to log
    expect((await repo.settings.get('main'))?.seeded).toBe(true)
  })

  it('round-trips through export and import, and clears everything', async () => {
    await seedSample(repo, '2026-11-10')
    const snap = await repo.exportAll()
    expect(snap.tables.blobs).toBeUndefined()
    expect(snap.tables.gym).toHaveLength(9)
    expect(snap.tables.sleep).toHaveLength(12)
    const before = await repo.assignments.count()
    await repo.clearAll()
    expect(await repo.assignments.count()).toBe(0)
    expect(await repo.gym.count()).toBe(0)
    expect(await repo.sleep.count()).toBe(0)
    await repo.importAll(snap)
    expect(await repo.assignments.count()).toBe(before)
    expect(await repo.gym.count()).toBe(9)
    expect(await repo.sleep.count()).toBe(12)
  })

  it('imports an older backup that has no gym or sleep tables', async () => {
    await seedSample(repo, '2026-11-10')
    const snap = await repo.exportAll()
    delete snap.tables.gym
    delete snap.tables.sleep
    await repo.importAll(snap)
    expect(await repo.gym.count()).toBe(0)
    expect(await repo.assignments.count()).toBeGreaterThan(0)
  })

  it('rejects unknown snapshot versions', async () => {
    await expect(repo.importAll({ version: 2 as never, exportedAt: 0, tables: {} })).rejects.toThrow()
  })
})

describe('database upgrades', () => {
  it('renames the old sample exam "Unit 5 exam prep" to "Unit 5 exam"', async () => {
    const old = new Dexie('upgrade-test')
    old.version(1).stores({ assignments: 'id, courseId, dueDate, status' })
    await old.table('assignments').bulkPut([
      { id: 'a', title: 'Unit 5 exam prep', type: 'exam', status: 'todo' },
      { id: 'b', title: 'Unit 5 exam prep', type: 'homework', status: 'todo' },
    ])
    old.close()
    const repo = createDexieRepository('upgrade-test')
    expect((await repo.assignments.get('a'))?.title).toBe('Unit 5 exam')
    expect((await repo.assignments.get('b'))?.title).toBe('Unit 5 exam prep')
  })

  it('upgrades a version 2 database to add gym and sleep without losing anything', async () => {
    const old = new Dexie('upgrade-v2')
    old.version(2).stores({ assignments: 'id, courseId, dueDate, status', hobbies: 'id, name', settings: 'id' })
    await old.table('hobbies').put({ id: 'h', name: 'Guitar' })
    old.close()
    const repo = createDexieRepository('upgrade-v2')
    expect((await repo.hobbies.get('h'))?.name).toBe('Guitar')
    await repo.gym.put({ localDate: '2026-11-17', split: 'push', exercises: [] })
    await repo.sleep.put({ localDate: '2026-11-17', bedtime: '23:00', wake: '07:00', minutes: 480 })
    expect(await repo.gym.count()).toBe(1)
    expect(await repo.sleep.count()).toBe(1)
  })

  it('upgrades a version 3 database to add weekly intentions, keeping gym and sleep', async () => {
    const old = new Dexie('upgrade-v3')
    old.version(3).stores({ gym: 'id, localDate', sleep: 'id, localDate', settings: 'id' })
    await old.table('gym').put({ id: 'g', localDate: '2026-11-17', split: 'push', exercises: [] })
    old.close()
    const repo = createDexieRepository('upgrade-v3')
    expect(await repo.gym.get('g')).toBeTruthy()
    await repo.intentions.put({ week: '2026-11-15', text: 'Read chapter 7', done: false })
    expect(await repo.intentions.count()).toBe(1)
    const snap = await repo.exportAll()
    expect(snap.tables.intentions).toHaveLength(1)
  })
})
