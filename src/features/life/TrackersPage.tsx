import { useState } from 'react'
import { repo } from '../../data'
import { DAY_SHORT, fromLocalDate } from '../../domain/dates'
import { dayValue, goalMet, metricStreak, PRESETS, series, todayLine, trend, trendChange, type MetricPreset } from '../../domain/metrics'
import type { Metric, MetricDirection, MetricLog, MetricMode } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })

export function TrackersPage({ today }: { today: string }) {
  const metrics = useLive(() => repo.metrics.all())
  const logs = useLive(() => repo.metricLogs.all())
  const [adding, setAdding] = useState(false)
  if (!metrics || !logs) return null
  const active = metrics.filter((m) => !m.archived).sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt))
  const met = active.filter((m) => goalMet(m, dayValue(m, logs, today))).length
  const withGoal = active.filter((m) => m.direction !== 'none' && m.goal !== undefined).length
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Trackers</p>
        <h1>Trackers</h1>
        <p>{active.length === 0 ? 'Count anything each day: water, steps, scripture study, screen time, weight. Pick a few to start.' : `${met} of ${withGoal} daily goals met today. Tap + as you go.`}</p>
      </div>
      {(active.length === 0 || adding) && <AddTracker metrics={metrics} onAdded={() => setAdding(true)} onDone={() => setAdding(false)} />}
      <div className="bento">
        {active.map((m) => <TrackerCard key={m.id} metric={m} logs={logs} today={today} />)}
      </div>
      {active.length > 0 && !adding && <div className="actions" style={{ marginTop: 16 }}><button className="btn ghost" type="button" onClick={() => setAdding(true)}>+ Add a tracker</button></div>}
    </>
  )
}

function TrackerCard({ metric: m, logs, today }: { metric: Metric; logs: MetricLog[]; today: string }) {
  const value = dayValue(m, logs, today)
  const streak = metricStreak(m, logs, today)
  const pts = series(m, logs, today, 30)
  const [exact, setExact] = useState('')
  const [editing, setEditing] = useState(false)
  const nums = pts.map((p) => p.value).filter((v): v is number => v !== null)
  const isTrend = m.direction === 'none'
  const smooth = isTrend ? trend(pts) : []
  const lo = isTrend && nums.length ? Math.min(...nums) - 1 : 0
  const hi = Math.max(1, ...nums, m.goal ?? 0)

  async function bump(delta: number) {
    if (m.mode === 'last') { await setValue(Math.max(0, (value ?? 0) + delta)); return }
    if (delta < 0 && (value ?? 0) <= 0) return
    const saved = await repo.metricLogs.put({ metricId: m.id, localDate: today, value: delta < 0 ? -Math.min(-delta, value ?? 0) : delta })
    if (delta > 0 && !goalMet(m, value) && goalMet(m, (value ?? 0) + delta)) showToast(`${m.name}: goal reached!`, { actionLabel: 'Undo', onAction: () => void repo.metricLogs.remove(saved.id) })
  }
  async function setValue(v: number) {
    if (m.mode === 'sum') {
      // replace today's entries with one exact total
      for (const l of logs.filter((x) => x.metricId === m.id && x.localDate === today)) await repo.metricLogs.remove(l.id)
    }
    await repo.metricLogs.put({ metricId: m.id, localDate: today, value: v })
  }
  function submitExact(e: React.FormEvent) {
    e.preventDefault()
    const v = Number(exact)
    if (!Number.isFinite(v) || v < 0 || v > 1_000_000 || exact.trim() === '') { showToast('Enter a number.'); return }
    void setValue(Math.round(v * 100) / 100); setExact('')
  }
  async function archive() {
    await repo.metrics.put({ ...m, archived: true })
    showToast(`${m.name} hidden. Its history is kept.`, { actionLabel: 'Undo', onAction: () => void repo.metrics.put({ ...m, archived: false }) })
  }
  const trendNow = isTrend ? trendChange(pts) : null

  return (
    <section className="tile span-6 tracker" aria-label={m.name} style={{ ['--c' as string]: m.color }}>
      <h2><span className="dot" style={{ background: m.color }} />{m.name}</h2>
      <div className="statline">
        <span className="wide stat">{value === null ? '–' : fmt(value)}</span>
        <span className="mono">{m.unit}{m.goal !== undefined && m.direction !== 'none' ? ` · ${m.direction === 'atLeast' ? 'goal' : 'max'} ${fmt(m.goal)}` : ''}</span>
      </div>
      <p className="sub">{todayLine(m, value)}{streak.current > 0 ? ` · ${streak.current} ${streak.current === 1 ? 'day' : 'days'} in a row` : ''}{streak.best > 1 ? ` (best ${streak.best})` : ''}{trendNow !== null ? ` · ${trendNow > 0 ? '+' : ''}${fmt(trendNow)} ${m.unit} over 30 days` : ''}</p>
      <div className="inline" style={{ alignItems: 'center' }}>
        {m.mode === 'sum' && <button className="btn ghost round" type="button" aria-label={`Remove ${fmt(m.step)} ${m.unit} from ${m.name}`} onClick={() => void bump(-m.step)}>−</button>}
        {m.mode === 'sum' && <button className="btn round" type="button" aria-label={`Add ${fmt(m.step)} ${m.unit} to ${m.name}`} onClick={() => void bump(m.step)}>+{fmt(m.step)}</button>}
        <form onSubmit={submitExact} className="exact">
          <label>{m.mode === 'sum' ? 'Set today’s total' : 'Today’s number'}<input inputMode="decimal" value={exact} placeholder={value === null ? '' : String(value)} onChange={(e) => setExact(e.target.value)} /></label>
          <button className="btn ghost" type="submit">Set</button>
        </form>
      </div>
      <div className="minibars" role="img" aria-label={`${m.name}, last 30 days`}>
        {pts.map((p, i) => {
          const h = p.value === null ? 0 : isTrend ? ((p.value - lo) / Math.max(1, hi - lo)) * 100 : (p.value / hi) * 100
          return <i key={p.date} title={`${p.date}: ${p.value === null ? 'not logged' : `${fmt(p.value)} ${m.unit}`}${isTrend && smooth[i] !== null ? ` (trend ${fmt(smooth[i]!)})` : ''}`} className={p.value === null ? 'none' : goalMet(m, p.value) || isTrend ? 'on' : 'part'} style={{ height: p.value === null ? '3px' : `${Math.max(6, h)}%` }} />
        })}
      </div>
      <div className="minilabels"><span className="mono">30 days ago</span><span className="mono">{DAY_SHORT[fromLocalDate(today).getDay()]}</span></div>
      {editing ? <EditTracker metric={m} onDone={() => setEditing(false)} /> : (
        <div className="actions"><button className="linkbtn" type="button" onClick={() => setEditing(true)}>Edit</button><button className="linkbtn" type="button" onClick={() => void archive()}>Hide</button></div>
      )}
    </section>
  )
}

function EditTracker({ metric: m, onDone }: { metric: Metric; onDone: () => void }) {
  const [goal, setGoal] = useState(m.goal === undefined ? '' : String(m.goal))
  const [step, setStep] = useState(String(m.step))
  const [name, setName] = useState(m.name)
  function save() {
    const g = goal.trim() === '' ? undefined : Number(goal)
    const st = Number(step)
    if ((g !== undefined && (!Number.isFinite(g) || g < 0)) || !(st > 0)) { showToast('Goal and step should be positive numbers.'); return }
    void repo.metrics.put({ ...m, name: name.trim() || m.name, goal: g, step: st, direction: g === undefined ? 'none' : m.direction === 'none' ? 'atLeast' : m.direction })
    onDone()
  }
  return (
    <div className="inline">
      <label>Name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <label>{m.direction === 'atMost' ? 'Max a day' : 'Goal a day'}<input inputMode="decimal" value={goal} placeholder="none" onChange={(e) => setGoal(e.target.value)} /></label>
      <label>+ button adds<input inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} /></label>
      <button className="btn" type="button" onClick={save}>Save</button>
    </div>
  )
}

function AddTracker({ metrics, onAdded, onDone }: { metrics: Metric[]; onAdded: () => void; onDone: () => void }) {
  const used = new Set(metrics.filter((m) => !m.archived).map((m) => m.preset))
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [goal, setGoal] = useState('')
  const [direction, setDirection] = useState<MetricDirection>('atLeast')
  const [mode, setMode] = useState<MetricMode>('sum')
  async function addPreset(p: MetricPreset) {
    const old = metrics.find((m) => m.preset === p.preset && m.archived)
    if (old) await repo.metrics.put({ ...old, archived: false })
    else await repo.metrics.put({ ...p, order: Date.now() })
    onAdded()
    showToast(`Added ${p.name}.`)
  }
  async function addCustom(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { showToast('Give it a name.'); return }
    const g = goal.trim() === '' ? undefined : Number(goal)
    if (g !== undefined && !(g >= 0)) { showToast('The goal should be a number.'); return }
    await repo.metrics.put({ name: name.trim().slice(0, 40), unit: unit.trim().slice(0, 12) || 'times', mode, direction: g === undefined ? 'none' : direction, goal: g, step: 1, color: '#a7abb7', order: Date.now() })
    setName(''); setUnit(''); setGoal('')
    onAdded()
    showToast('Tracker added.')
  }
  return (
    <section className="tile" aria-label="Add a tracker" style={{ marginBottom: 12 }}>
      <h2>Add a tracker</h2>
      <div className="quickfoods" role="group" aria-label="Ready-made trackers">
        {PRESETS.filter((p) => !used.has(p.preset)).map((p) => (
          <button key={p.preset} type="button" className="quickfood" onClick={() => void addPreset(p)}>
            <b><span className="dot" style={{ background: p.color }} />{p.name}</b><span>{p.blurb}</span>
          </button>
        ))}
      </div>
      <form className="inline" onSubmit={addCustom}>
        <label style={{ flex: 2 }}>Your own<input value={name} placeholder="Practice piano, vegetables, push-ups…" maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <label>Unit<input value={unit} placeholder="min" maxLength={12} onChange={(e) => setUnit(e.target.value)} /></label>
        <label>Goal (optional)<input inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} /></label>
        <div className="seg" role="group" aria-label="Goal type">
          <button type="button" aria-pressed={direction === 'atLeast'} onClick={() => setDirection('atLeast')}>At least</button>
          <button type="button" aria-pressed={direction === 'atMost'} onClick={() => setDirection('atMost')}>At most</button>
        </div>
        <div className="seg" role="group" aria-label="Each day">
          <button type="button" aria-pressed={mode === 'sum'} onClick={() => setMode('sum')}>Add up</button>
          <button type="button" aria-pressed={mode === 'last'} onClick={() => setMode('last')}>One number</button>
        </div>
        <button className="btn" type="submit">Add</button>
      </form>
      {metrics.some((m) => !m.archived) && <div className="actions"><button className="btn ghost" type="button" onClick={onDone}>Done</button></div>}
    </section>
  )
}
