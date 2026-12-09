import { repo } from '../../data'
import { mealForTime } from '../../domain/food'
import { PRESETS } from '../../domain/metrics'
import { parseQuickAdd } from '../../domain/quickAdd'
import type { LogIntent } from '../../domain/quickLog'
import type { Assignment, LocalDate } from '../../domain/types'

/** Saves confirmed log lines. Returns how many things were saved and a function that undoes them all. */
export async function saveIntents(intents: LogIntent[], today: LocalDate, now: Date): Promise<{ saved: number; undo: () => Promise<void> }> {
  const undo: (() => Promise<unknown>)[] = []
  let saved = 0
  for (const i of intents) {
    if (i.kind === 'food') {
      for (const f of i.items) {
        if (f.calories === null && f.protein === null) continue
        const r = await repo.food.put({ localDate: today, meal: i.meal ?? mealForTime(now), name: f.qty !== 1 ? `${f.qty} × ${f.name}` : f.name, calories: Math.round(f.calories ?? 0), protein: f.protein ?? 0 })
        undo.push(() => repo.food.remove(r.id)); saved++
      }
    } else if (i.kind === 'money') {
      const r = await repo.money.put({ localDate: today, kind: i.moneyKind, cents: i.cents, category: i.category, note: i.note })
      undo.push(() => repo.money.remove(r.id)); saved++
    } else if (i.kind === 'metric') {
      let id = i.metricId
      if (!id) {
        const all = await repo.metrics.all()
        const old = all.find((m) => m.preset === i.preset)
        const preset = PRESETS.find((p) => p.preset === i.preset)!
        const m = old ? await repo.metrics.put({ ...old, archived: false }) : await repo.metrics.put({ ...preset, order: Date.now() })
        if (!old) undo.push(() => repo.metrics.remove(m.id))
        id = m.id
      }
      const r = await repo.metricLogs.put({ metricId: id, localDate: today, value: i.value })
      undo.push(() => repo.metricLogs.remove(r.id)); saved++
    } else if (i.kind === 'gym') {
      const sets = Array.from({ length: Math.max(1, Math.min(20, i.sets)) }, () => ({ reps: i.reps, weight: i.weight }))
      const todays = (await repo.gym.all()).filter((g) => g.localDate === today).sort((a, b) => b.createdAt - a.createdAt)[0]
      if (todays) {
        const before = todays
        const ex = todays.exercises.find((e) => e.name.toLowerCase() === i.exercise.toLowerCase())
        const exercises = ex ? todays.exercises.map((e) => (e === ex ? { ...e, sets: [...e.sets, ...sets] } : e)) : [...todays.exercises, { name: i.exercise, sets }]
        await repo.gym.put({ ...todays, exercises })
        undo.push(() => repo.gym.put(before))
      } else {
        const r = await repo.gym.put({ localDate: today, split: 'custom', label: 'Quick log', exercises: [{ name: i.exercise, sets }] })
        undo.push(() => repo.gym.remove(r.id))
      }
      saved++
    } else if (i.kind === 'journal') {
      const existing = (await repo.journal.all()).find((e) => e.localDate === today)
      const next = existing
        ? (i.gratitude ? { ...existing, gratitude: [...existing.gratitude, i.text] } : { ...existing, text: existing.text.trim() ? `${existing.text.trim()}\n${i.text}` : i.text })
        : { localDate: today, text: i.gratitude ? '' : i.text, gratitude: i.gratitude ? [i.text] : [] }
      const r = await repo.journal.put(next)
      undo.push(() => (existing ? repo.journal.put(existing) : repo.journal.remove(r.id))); saved++
    } else if (i.kind === 'assignment') {
      const p = parseQuickAdd(i.text, today, await repo.courses.all())
      if (p.courseId && p.dueDate) {
        const r = await repo.assignments.put({ title: p.title, courseId: p.courseId, dueDate: p.dueDate, dueTime: p.dueTime, type: p.type, priority: p.priority, estimatedMinutes: p.estimatedMinutes, status: 'todo', subtasks: [], tags: [], attachmentIds: [] } satisfies Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>)
        undo.push(() => repo.assignments.remove(r.id))
      } else {
        // no class or date found: keep it in the School inbox to sort later
        const r = await repo.inbox.put({ text: i.text, capturedAt: Date.now(), sorted: false })
        undo.push(() => repo.inbox.remove(r.id))
      }
      saved++
    } else if (i.kind === 'unknown') {
      const r = await repo.inbox.put({ text: i.text, capturedAt: Date.now(), sorted: false })
      undo.push(() => repo.inbox.remove(r.id)); saved++
    }
  }
  return { saved, undo: async () => { for (const fn of undo.reverse()) await fn() } }
}
