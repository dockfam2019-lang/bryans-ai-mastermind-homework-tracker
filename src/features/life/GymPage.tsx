import { useState } from 'react'
import { repo } from '../../data'
import { relativeDay, relativeDayInline } from '../../domain/dates'
import { DEFAULT_GYM_PER_WEEK, est1RM, gymHabit, newRecords, personalRecords, SPLITS, splitLabel, type PersonalRecord } from '../../domain/health'
import type { GymExercise, GymSession, GymSplit, Pause, Settings } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

interface DraftSet { reps: string; weight: string }
interface DraftExercise { name: string; sets: DraftSet[] }

const toDraft = (ex: GymExercise[]): DraftExercise[] => ex.map((e) => ({ name: e.name, sets: e.sets.map((s) => ({ reps: String(s.reps), weight: String(s.weight) })) }))
const emptyExercise = (name = ''): DraftExercise => ({ name, sets: [{ reps: '', weight: '' }] })

/** Turns the form into saved exercises: blank names and sets without reps are dropped. */
export function cleanExercises(draft: DraftExercise[]): GymExercise[] {
  return draft
    .map((e) => ({
      name: e.name.trim(),
      sets: e.sets
        .map((s) => ({ reps: Math.round(Number(s.reps)), weight: Math.max(0, Number(s.weight) || 0) }))
        .filter((s) => Number.isFinite(s.reps) && s.reps > 0 && s.reps <= 200 && s.weight <= 2000),
    }))
    .filter((e) => e.name && e.sets.length > 0)
}

export function GymPage({ settings, today }: { settings: Settings; today: string }) {
  const gym = useLive(() => repo.gym.all())
  const pauses = useLive(() => repo.pauses.all())
  const [records, setRecords] = useState<PersonalRecord[]>([])
  if (!gym || !pauses) return null
  const unit = settings.weightUnit ?? 'lb'
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Gym</p>
        <h1>Gym</h1>
        <p>Pick a split, log your sets, and watch your records climb. A missed week is just data.</p>
      </div>
      {records.length > 0 && (
        <section className="pr-celebrate" role="status" aria-label="New personal records">
          <span className="pr-burst" aria-hidden="true">🏆</span>
          <div>
            <b>New personal {records.length === 1 ? 'record' : 'records'}!</b>
            {records.map((r) => <p key={r.key} className="sub">{r.name}: {r.set.weight} {unit} × {r.set.reps}</p>)}
          </div>
          <button className="icon-btn" type="button" aria-label="Dismiss" onClick={() => setRecords([])}>×</button>
        </section>
      )}
      <div className="bento">
        <WeekTile gym={gym} pauses={pauses} settings={settings} today={today} />
        <NewWorkout gym={gym} unit={unit} today={today} onRecords={setRecords} />
        <RecordsTile gym={gym} unit={unit} today={today} />
        <History gym={gym} unit={unit} today={today} />
      </div>
    </>
  )
}

function WeekTile({ gym, pauses, settings, today }: { gym: GymSession[]; pauses: Pause[]; settings: Settings; today: string }) {
  const target = settings.gymPerWeek ?? DEFAULT_GYM_PER_WEEK
  const h = gymHabit(gym, pauses, today, settings.weekStart, target)
  const set = (patch: Partial<Settings>) => void repo.settings.put({ ...settings, ...patch })
  return (
    <section className="tile span-12" aria-label="This week">
      <h2>This week</h2>
      <div className="statline"><span className="wide stat">{h.week.value}<small> / {h.week.target}</small></span><span className="mono">workouts</span></div>
      <p className="sub">{h.streak.current > 0
        ? `${h.streak.current} ${h.streak.current === 1 ? 'week' : 'weeks'} in a row of reaching your goal${h.streak.best > h.streak.current ? ` (best ${h.streak.best})` : ''}. One missed week is forgiven.`
        : `Reach your weekly goal to start a streak. One missed week is always forgiven.`}</p>
      <div className="inline">
        <label>Weekly goal<input type="number" min="1" max="14" value={target} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= 14) set({ gymPerWeek: n }) }} /></label>
        <div className="seg" role="group" aria-label="Weight unit">
          <button type="button" aria-pressed={(settings.weightUnit ?? 'lb') === 'lb'} onClick={() => set({ weightUnit: 'lb' })}>lb</button>
          <button type="button" aria-pressed={settings.weightUnit === 'kg'} onClick={() => set({ weightUnit: 'kg' })}>kg</button>
        </div>
      </div>
    </section>
  )
}

function RecordsTile({ gym, unit, today }: { gym: GymSession[]; unit: string; today: string }) {
  const prs = [...personalRecords(gym).values()].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <section className="tile span-6" aria-label="Personal records">
      <h2>Personal records</h2>
      {prs.length === 0 ? <p className="sub">Log a few weighted sets and your best for each exercise shows up here.</p> : (
        <ul className="list">
          {prs.map((r) => (
            <li key={r.key}>
              <span className="title"><b>{r.name}</b><span className="sub">{relativeDay(r.date, today)} · about {Math.round(est1RM(r.set))} {unit} for one rep</span></span>
              <span className="mono">{r.set.weight} {unit} × {r.set.reps}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NewWorkout({ gym, unit, today, onRecords }: { gym: GymSession[]; unit: string; today: string; onRecords: (r: PersonalRecord[]) => void }) {
  const [split, setSplit] = useState<GymSplit>('push')
  const [label, setLabel] = useState('')
  const [minutes, setMinutes] = useState('')
  const [exercises, setExercises] = useState<DraftExercise[]>([emptyExercise()])
  const [busy, setBusy] = useState(false)

  const lastSame = [...gym].filter((s) => s.split === split && s.exercises.length > 0).sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt)[0]
  const known = [...new Set([...(SPLITS.find((s) => s.id === split)?.suggest ?? []), ...gym.flatMap((s) => s.exercises.map((e) => e.name))])]

  const update = (i: number, fn: (e: DraftExercise) => DraftExercise) => setExercises((xs) => xs.map((e, j) => (j === i ? fn(e) : e)))
  const setField = (i: number, k: number, field: keyof DraftSet, v: string) => update(i, (e) => ({ ...e, sets: e.sets.map((s, m) => (m === k ? { ...s, [field]: v } : s)) }))

  async function save() {
    const clean = cleanExercises(exercises)
    const mins = Number(minutes)
    if (clean.length === 0 && !(mins > 0)) { showToast('Add at least one set with reps, or the minutes you trained.'); return }
    setBusy(true)
    const saved = await repo.gym.put({ localDate: today, split, label: split === 'custom' ? label.trim() || undefined : undefined, minutes: mins > 0 ? Math.min(600, Math.round(mins)) : undefined, exercises: clean })
    const prs = newRecords(gym, saved)
    onRecords(prs)
    showToast(prs.length ? `Saved. ${prs.length === 1 ? 'A new personal record!' : `${prs.length} new personal records!`}` : `Saved: ${splitLabel(saved)}.`, { actionLabel: 'Undo', onAction: () => { void repo.gym.remove(saved.id); onRecords([]) } })
    setExercises([emptyExercise()]); setMinutes(''); setLabel(''); setBusy(false)
  }

  return (
    <section className="tile span-12" aria-label="Log a workout">
      <h2>Log a workout</h2>
      <div className="respond" role="group" aria-label="Split">
        {SPLITS.map((s) => <button key={s.id} type="button" aria-pressed={split === s.id} onClick={() => setSplit(s.id)}>{s.label}</button>)}
      </div>
      <div className="inline">
        {split === 'custom' && <label>Name<input value={label} placeholder="Arms, run, swim…" onChange={(e) => setLabel(e.target.value)} /></label>}
        <label>Minutes (optional)<input type="number" min="1" max="600" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        {lastSame && <button className="btn ghost" type="button" onClick={() => setExercises(toDraft(lastSame.exercises))}>Repeat last {splitLabel(lastSame)} ({relativeDayInline(lastSame.localDate, today)})</button>}
      </div>
      <datalist id="exercise-names">{known.map((n) => <option key={n} value={n} />)}</datalist>
      {exercises.map((ex, i) => (
        <fieldset key={i} className="gym-ex">
          <div className="inline">
            <label style={{ flex: 3 }}>Exercise {i + 1}<input list="exercise-names" value={ex.name} placeholder="Bench press" onChange={(e) => update(i, (x) => ({ ...x, name: e.target.value }))} /></label>
            <button className="btn ghost" type="button" onClick={() => setExercises((xs) => (xs.length === 1 ? [emptyExercise()] : xs.filter((_, j) => j !== i)))}>Remove<span className="sr-only"> exercise {i + 1}</span></button>
          </div>
          {ex.sets.map((s, k) => (
            <div key={k} className="gym-set">
              <span className="mono">Set {k + 1}</span>
              <label>Reps<input type="number" min="1" max="200" inputMode="numeric" value={s.reps} onChange={(e) => setField(i, k, 'reps', e.target.value)} /></label>
              <label>Weight ({unit})<input type="number" min="0" max="2000" step="any" inputMode="decimal" value={s.weight} placeholder="0" onChange={(e) => setField(i, k, 'weight', e.target.value)} /></label>
              {ex.sets.length > 1 && <button className="icon-btn" type="button" aria-label={`Remove set ${k + 1} of exercise ${i + 1}`} onClick={() => update(i, (x) => ({ ...x, sets: x.sets.filter((_, m) => m !== k) }))}>×</button>}
            </div>
          ))}
          <button className="linkbtn" type="button" onClick={() => update(i, (x) => ({ ...x, sets: [...x.sets, { ...x.sets[x.sets.length - 1] }] }))}>+ Add set<span className="sr-only"> to exercise {i + 1}</span></button>
        </fieldset>
      ))}
      <div className="actions">
        <button className="btn ghost" type="button" onClick={() => setExercises((xs) => [...xs, emptyExercise()])}>+ Add exercise</button>
        <button className="btn" type="button" disabled={busy} onClick={save}>Save workout</button>
      </div>
    </section>
  )
}

function History({ gym, unit, today }: { gym: GymSession[]; unit: string; today: string }) {
  const rows = [...gym].sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt).slice(0, 8)
  if (rows.length === 0) return null
  async function remove(s: GymSession) {
    await repo.gym.remove(s.id)
    showToast('Workout deleted.', { actionLabel: 'Undo', onAction: () => void repo.gym.put(s) })
  }
  const summary = (s: GymSession) => s.exercises.map((e) => {
    const top = e.sets.reduce((b, x) => (x.weight > b.weight ? x : b), e.sets[0])
    return `${e.name} ${e.sets.length}×${top.reps}${top.weight > 0 ? ` @ ${top.weight} ${unit}` : ''}`
  }).join(' · ')
  return (
    <section className="tile span-6" aria-label="Recent workouts">
      <h2>Recent workouts</h2>
      <ul className="list">
        {rows.map((s) => (
          <li key={s.id}>
            <span className="title"><b>{splitLabel(s)}</b><span className="sub">{relativeDay(s.localDate, today)}{s.minutes ? ` · ${s.minutes} min` : ''}{s.exercises.length ? ` · ${summary(s)}` : ''}</span></span>
            <button className="btn ghost" type="button" onClick={() => remove(s)}>Delete<span className="sr-only"> {splitLabel(s)} on {s.localDate}</span></button>
          </li>
        ))}
      </ul>
    </section>
  )
}
