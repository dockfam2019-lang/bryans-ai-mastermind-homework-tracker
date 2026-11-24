// Bryan's real Centennial Academy schedule: eight 3-hour classes, a morning and an afternoon
// block Monday to Thursday. Times are a best guess (9-12 and 1-4); edit them on the School screen.
import type { Course } from '../domain/types'
import type { Repository, Snapshot } from './repository'
import { DEFAULT_SETTINGS } from './seed'

type NewCourse = Omit<Course, 'id' | 'createdAt' | 'updatedAt'>

const AM = { start: '09:00', end: '12:00' }
const PM = { start: '13:00', end: '16:00' }
const cls = (name: string, color: string, day: number, block: typeof AM): NewCourse => ({
  name, color, schedule: { kind: 'weekly', meetings: [{ days: [day], ...block }] },
})

export const MY_CLASSES: NewCourse[] = [
  cls('American History', '#ff8fa8', 1, AM),
  cls('Choir', '#c79bff', 1, PM),
  cls('Senior Leadership', '#5fe1c2', 2, AM),
  cls('AI Mastermind', '#6fb4ff', 2, PM),
  cls('Art Appreciation', '#ffb23e', 3, AM),
  cls('Senior Finance', '#9ad06b', 3, PM),
  cls('Senior Literature', '#f0e060', 4, AM),
  cls('Church History', '#ff9c7a', 4, PM),
]

/**
 * Replaces everything on this device (sample data included) with the real class list, keeping
 * your settings. Returns the data from before so the caller can offer Undo.
 */
export async function loadMyClasses(repo: Repository): Promise<Snapshot> {
  const before = await repo.exportAll()
  const settings = (await repo.settings.get('main')) ?? DEFAULT_SETTINGS
  await repo.clearAll()
  await repo.settings.put({ ...settings, seeded: true, weekStart: 1 })
  for (const c of MY_CLASSES) await repo.courses.put(c)
  return before
}
