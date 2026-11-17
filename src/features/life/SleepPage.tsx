import { useState } from 'react'
import { repo } from '../../data'
import { DAY_SHORT, formatTime, fromLocalDate, relativeDay, relativeDayInline } from '../../domain/dates'
import { DEFAULT_PREP_MIN, DEFAULT_SLEEP_HOURS, DEFAULT_WAKE, DEFAULT_WIND_DOWN_MIN, hoursMinutes, latestFor, nextSleepGoal, RESTED, sleepGoal, sleepMinutes, sleepSummary, typicalSleep } from '../../domain/health'
import type { Course, Settings, SleepLog } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

/** Saves one night under its wake-up date, replacing an earlier entry for that date, with Undo. */
export async function saveNight(date: string, bedtime: string, wake: string, rested: SleepLog['rested'], existing: SleepLog[]) {
  const prev = latestFor(existing, date)
  const saved = await repo.sleep.put({ ...(prev ?? {}), localDate: date, bedtime, wake, minutes: sleepMinutes(bedtime, wake), rested })
  showToast(`Logged ${hoursMinutes(saved.minutes)} of sleep.`, { actionLabel: 'Undo', onAction: () => void (prev ? repo.sleep.put(prev) : repo.sleep.remove(saved.id)) })
}

export function SleepPage({ settings, today, now }: { settings: Settings; today: string; now: Date }) {
  const sleep = useLive(() => repo.sleep.all())
  const courses = useLive(() => repo.courses.all())
  if (!sleep || !courses) return null
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Sleep</p>
        <h1>Sleep</h1>
        <p>Log the night in the morning with one tap. Your bedtime goal works backward from your first class.</p>
      </div>
      <div className="bento">
        <MorningLog sleep={sleep} courses={courses} settings={settings} today={today} />
        <Tonight courses={courses} settings={settings} today={today} now={now} />
        <LastWeek sleep={sleep} today={today} />
        <History sleep={sleep} today={today} />
      </div>
    </>
  )
}

function MorningLog({ sleep, courses, settings, today }: { sleep: SleepLog[]; courses: Course[]; settings: Settings; today: string }) {
  const logged = latestFor(sleep, today)
  const goal = sleepGoal(courses, today, settings)
  const typical = typicalSleep(sleep, today, { bedtime: goal.bedtime, wake: goal.wake })
  const [bed, setBed] = useState(logged?.bedtime ?? typical.bedtime)
  const [wake, setWake] = useState(logged?.wake ?? typical.wake)
  const [rested, setRested] = useState<SleepLog['rested']>(logged?.rested)
  const [editing, setEditing] = useState(false)

  if (logged && !editing) {
    return (
      <section className="tile span-6" aria-label="Last night">
        <h2>Last night</h2>
        <div className="wide stat">{hoursMinutes(logged.minutes)}</div>
        <p className="sub">{formatTime(logged.bedtime)} to {formatTime(logged.wake)}{logged.rested ? ` · ${RESTED[logged.rested - 1][1].toLowerCase()}` : ''}</p>
        <button className="btn ghost" type="button" onClick={() => setEditing(true)}>Change</button>
      </section>
    )
  }
  return (
    <section className="tile span-6" aria-label="Last night">
      <h2>Last night</h2>
      <p className="sub">Filled in with your usual times. Change anything that was different.</p>
      <div className="inline">
        <label>Went to bed<input type="time" value={bed} onChange={(e) => setBed(e.target.value)} /></label>
        <label>Woke up<input type="time" value={wake} onChange={(e) => setWake(e.target.value)} /></label>
      </div>
      <p className="sub">{bed && wake ? hoursMinutes(sleepMinutes(bed, wake)) : ''}</p>
      <div className="respond" role="group" aria-label="How rested do you feel?">
        {RESTED.map(([n, label]) => <button key={n} type="button" aria-pressed={rested === n} onClick={() => setRested(rested === n ? undefined : n)}>{label}</button>)}
      </div>
      <div className="actions">
        <button className="btn" type="button" disabled={!bed || !wake} onClick={async () => { await saveNight(today, bed, wake, rested, sleep); setEditing(false) }}>Log last night</button>
        {editing && <button className="btn ghost" type="button" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    </section>
  )
}

function Tonight({ courses, settings, today, now }: { courses: Course[]; settings: Settings; today: string; now: Date }) {
  const g = nextSleepGoal(now, today, courses, settings)
  const set = (patch: Partial<Settings>) => void repo.settings.put({ ...settings, ...patch })
  const num = (v: string, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : undefined }
  return (
    <section className="tile span-6" aria-label="Bedtime goal">
      <h2>Bedtime goal for {relativeDayInline(g.wakeDate, today)}</h2>
      <div className="wide stat">{formatTime(g.bedtime)}</div>
      <p className="sub">Wind down by {formatTime(g.windDown)}. Wake at {formatTime(g.wake)} for {g.reason}.</p>
      <div className="inline">
        <label>Sleep (hours)<input type="number" min="5" max="11" step="0.5" value={settings.sleepHours ?? DEFAULT_SLEEP_HOURS} onChange={(e) => { const n = num(e.target.value, 5, 11); if (n) set({ sleepHours: n }) }} /></label>
        <label>Getting ready (min)<input type="number" min="0" max="180" step="5" value={settings.morningPrepMin ?? DEFAULT_PREP_MIN} onChange={(e) => { const n = num(e.target.value, 0, 180); if (n !== undefined) set({ morningPrepMin: n }) }} /></label>
        <label>Wind-down (min)<input type="number" min="0" max="120" step="5" value={settings.windDownMin ?? DEFAULT_WIND_DOWN_MIN} onChange={(e) => { const n = num(e.target.value, 0, 120); if (n !== undefined) set({ windDownMin: n }) }} /></label>
        <label>Wake on days off<input type="time" value={settings.sleepWake ?? DEFAULT_WAKE} onChange={(e) => e.target.value && set({ sleepWake: e.target.value })} /></label>
      </div>
      <label className="inline-check"><input type="checkbox" checked={settings.windDownReminder !== false} onChange={(e) => set({ windDownReminder: e.target.checked })} /> Remind me when it is time to wind down</label>
      {!settings.notifications && <p className="sub">Reminders are off in Settings, so this one will not appear until you turn them on.</p>}
    </section>
  )
}

function LastWeek({ sleep, today }: { sleep: SleepLog[]; today: string }) {
  const s = sleepSummary(sleep, today)
  const max = Math.max(600, ...s.nights.map((n) => n.log?.minutes ?? 0))
  return (
    <section className="tile span-12" aria-label="Last 7 nights">
      <h2>Last 7 nights</h2>
      <div className="statline">
        <span className="wide stat">{s.avgMinutes === null ? '–' : hoursMinutes(s.avgMinutes)}</span>
        <span className="mono">{s.logged === 0 ? 'nothing logged yet' : `average over ${s.logged} ${s.logged === 1 ? 'night' : 'nights'}${s.avgRested ? ` · feeling ${s.avgRested} of 5 rested` : ''}`}</span>
      </div>
      <div className="sleepbars" role="img" aria-label="Hours of sleep for each of the last 7 nights">
        {s.nights.map((n) => (
          <div key={n.date} title={n.log ? `${n.date}: ${hoursMinutes(n.log.minutes)}` : `${n.date}: not logged`}>
            <span className="barval">{n.log ? hoursMinutes(n.log.minutes) : ''}</span>
            <i className={n.log ? 'on' : 'none'} style={{ height: n.log ? `${(n.log.minutes / max) * 100}%` : '4px' }} />
            <span className="mono">{DAY_SHORT[fromLocalDate(n.date).getDay()][0]}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function History({ sleep, today }: { sleep: SleepLog[]; today: string }) {
  const rows = [...sleep].sort((a, b) => b.localDate.localeCompare(a.localDate) || b.updatedAt - a.updatedAt).slice(0, 10)
  if (rows.length === 0) return null
  async function remove(l: SleepLog) {
    await repo.sleep.remove(l.id)
    showToast('Night deleted.', { actionLabel: 'Undo', onAction: () => void repo.sleep.put(l) })
  }
  return (
    <section className="tile span-12" aria-label="Recent nights">
      <h2>Recent nights</h2>
      <ul className="list">
        {rows.map((l) => (
          <li key={l.id}>
            <span className="title"><b>{relativeDay(l.localDate, today)}</b><span className="sub">{formatTime(l.bedtime)} to {formatTime(l.wake)}{l.rested ? ` · ${RESTED[l.rested - 1][1].toLowerCase()}` : ''}</span></span>
            <span className="sub">{hoursMinutes(l.minutes)}</span>
            <button className="btn ghost" type="button" onClick={() => remove(l)}>Delete<span className="sr-only"> night of {l.localDate}</span></button>
          </li>
        ))}
      </ul>
    </section>
  )
}
