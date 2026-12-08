import { useState } from 'react'
import { repo } from '../../data'
import { AREAS, countdownLabel, EVENT_KINDS, goalDue, goalProgress, sortGoals, upcoming } from '../../domain/goals'
import type { Goal, GoalArea, LifeEvent, LifeEventKind } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `s-${Date.now()}-${Math.random()}`)
const longDate = (d: string) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export function GoalsPage({ today }: { today: string }) {
  const goals = useLive(() => repo.goals.all())
  const events = useLive(() => repo.events.all())
  const [area, setArea] = useState<GoalArea | 'all'>('all')
  if (!goals || !events) return null
  const open = goals.filter((g) => !g.doneAt)
  const shown = sortGoals(goals.filter((g) => (area === 'all' ? g.area !== 'someday' : g.area === area)))
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Goals</p>
        <h1>Goals</h1>
        <p>{open.length ? `${open.length} open ${open.length === 1 ? 'goal' : 'goals'}. ` : ''}Break big things into small steps, and count down to what you are looking forward to.</p>
      </div>
      <div className="bento">
        <Countdowns events={events} today={today} />
        <section className="tile span-7" aria-label="Your goals">
          <h2>Your goals</h2>
          <div className="respond" role="group" aria-label="Area">
            <button type="button" aria-pressed={area === 'all'} onClick={() => setArea('all')}>All</button>
            {AREAS.map((a) => <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => setArea(a.id)}>{a.label}</button>)}
          </div>
          <NewGoal area={area === 'all' ? 'other' : area} />
          {shown.length === 0 ? <p className="sub">{area === 'someday' ? 'Your bucket list: things to do someday, no date needed.' : 'No goals here yet.'}</p> : shown.map((g) => <GoalCard key={g.id} goal={g} today={today} />)}
        </section>
      </div>
    </>
  )
}

function NewGoal({ area }: { area: GoalArea }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    await repo.goals.put({ title: title.trim().slice(0, 120), area, targetDate: date || undefined, steps: [] })
    setTitle(''); setDate('')
  }
  return (
    <form className="inline" onSubmit={add}>
      <label style={{ flex: 3 }}>New goal<input value={title} maxLength={120} placeholder={area === 'someday' ? 'See the northern lights' : 'Run a 5K, read the Book of Mormon, save for a car…'} onChange={(e) => setTitle(e.target.value)} /></label>
      {area !== 'someday' && <label>By (optional)<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>}
      <button className="btn" type="submit">Add goal</button>
    </form>
  )
}

function GoalCard({ goal: stored, today }: { goal: Goal; today: string }) {
  const [step, setStep] = useState('')
  const [local, setLocal] = useState<Goal | null>(null)
  const g = local && local.updatedAt >= stored.updatedAt ? local : stored
  const p = goalProgress(g)
  const due = goalDue(g, today)
  const save = (patch: Partial<Goal>) => { const next = { ...g, ...patch }; setLocal({ ...next, updatedAt: Date.now() }); void repo.goals.put(next) }
  function addStep(e: React.FormEvent) {
    e.preventDefault()
    if (!step.trim()) return
    save({ steps: [...g.steps, { id: newId(), title: step.trim().slice(0, 120), done: false }] }); setStep('')
  }
  function toggle(id: string) {
    const steps = g.steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
    const all = steps.length > 0 && steps.every((s) => s.done)
    save({ steps, doneAt: all ? today : undefined })
    if (all) showToast(`Goal reached: ${g.title}! 🎉`)
  }
  async function remove() {
    await repo.goals.remove(g.id)
    showToast('Goal deleted.', { actionLabel: 'Undo', onAction: () => void repo.goals.put(g) })
  }
  return (
    <details className={`goal${g.doneAt ? ' is-done' : ''}`}>
      <summary>
        <span className="title"><b>{g.title}</b><span className="sub">{AREAS.find((a) => a.id === g.area)?.label}{g.steps.length ? ` · ${g.steps.filter((s) => s.done).length} of ${g.steps.length} steps` : ''}{due ? ` · ${due}` : ''}{g.doneAt ? ` · done ${g.doneAt}` : ''}</span></span>
        <span className="bar" style={{ width: 90 }}><i style={{ width: `${p * 100}%` }} /></span>
      </summary>
      <ul className="steps">
        {g.steps.map((s) => (
          <li key={s.id}><label><input type="checkbox" checked={s.done} onChange={() => toggle(s.id)} /> {s.title}</label></li>
        ))}
      </ul>
      <form className="inline" onSubmit={addStep}>
        <label style={{ flex: 3 }}>Next step<input value={step} maxLength={120} placeholder="A small, concrete next step" onChange={(e) => setStep(e.target.value)} /></label>
        <button className="btn ghost" type="submit">Add step</button>
      </form>
      <div className="actions">
        {g.doneAt ? <button className="linkbtn" type="button" onClick={() => save({ doneAt: undefined })}>Reopen</button> : <button className="linkbtn" type="button" onClick={() => { save({ doneAt: today }); showToast(`Goal reached: ${g.title}! 🎉`) }}>Mark reached</button>}
        <button className="linkbtn" type="button" onClick={() => void remove()}>Delete</button>
      </div>
    </details>
  )
}

function Countdowns({ events, today }: { events: LifeEvent[]; today: string }) {
  const list = upcoming(events, today)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [kind, setKind] = useState<LifeEventKind>('event')
  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Add a name and a date.'); return }
    await repo.events.put({ title: title.trim().slice(0, 80), date, kind, yearly: kind === 'birthday' })
    setTitle(''); setDate('')
  }
  async function remove(ev: LifeEvent) {
    await repo.events.remove(ev.id)
    showToast('Countdown removed.', { actionLabel: 'Undo', onAction: () => void repo.events.put(ev) })
  }
  return (
    <section className="tile span-5" aria-label="Countdowns">
      <h2>Countdowns</h2>
      {list[0] && <div className="statline"><span className="wide stat">{list[0].days}</span><span className="mono">{list[0].days === 1 ? 'day' : 'days'} until {list[0].event.title}</span></div>}
      <ul className="list">
        {list.map((u) => (
          <li key={u.event.id}>
            <span aria-hidden="true">{EVENT_KINDS.find((k) => k.id === u.event.kind)?.icon}</span>
            <span className="title"><b>{u.event.title}{u.age ? ` turns ${u.age}` : ''}</b><span className="sub">{longDate(u.date)}</span></span>
            <span className="right mono">{countdownLabel(u.days)}</span>
            <button className="icon-btn" type="button" aria-label={`Remove ${u.event.title}`} onClick={() => void remove(u.event)}>×</button>
          </li>
        ))}
      </ul>
      <form className="inline" onSubmit={add}>
        <label style={{ flex: 2 }}>What<input value={title} maxLength={80} placeholder="Christmas break, Mom’s birthday, state game" onChange={(e) => setTitle(e.target.value)} /></label>
        <label>When<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Kind<select value={kind} onChange={(e) => setKind(e.target.value as LifeEventKind)}>{EVENT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <button className="btn" type="submit">Add</button>
      </form>
      <p className="sub">Birthdays repeat every year. Put the birth year in the date to see how old they turn.</p>
    </section>
  )
}
