import { useState } from 'react'
import { repo } from '../../data'
import { toLocalDate } from '../../domain/dates'
import { heatCells, weeklyReview } from '../../domain/hobbies'
import type { Hobby } from '../../domain/types'
import { useLive, useNow } from '../../ui/hooks'
import { pauseAll, resumeAll } from './actions'
import { CheckInDialog } from './CheckInDialog'
import { ActivityWave } from './ActivityWave'
import { HobbyCard, type HobbyData } from './HobbyCard'
import { HobbyDetail } from './HobbyDetail'
import { HobbyForm } from './HobbyForm'
import { HealthTiles } from './HealthTiles'
import { GymPage } from './GymPage'
import { SleepPage } from './SleepPage'
import { FoodPage } from './FoodPage'
import { MoneyPage } from './MoneyPage'
import { TrackersPage } from './TrackersPage'
import { JournalPage } from './JournalPage'
import { GoalsPage } from './GoalsPage'
import { LifeTabs } from './LifeTabs'
import { LifeGlance } from './LifeGlance'
import { QuickLog } from '../quicklog/QuickLog'

export function LifePage({ sub }: { sub: string }) {
  return (
    <>
      <LifeTabs sub={sub} />
      <LifeContent sub={sub} />
    </>
  )
}

function LifeContent({ sub }: { sub: string }) {
  const now = useNow()
  const today = toLocalDate(now)
  const hobbies = useLive(() => repo.hobbies.all())
  const logs = useLive(() => repo.logs.all())
  const pauses = useLive(() => repo.pauses.all())
  const settings = useLive(() => repo.settings.get('main'))
  const [editing, setEditing] = useState<Partial<Hobby> | null>(null)
  const [checking, setChecking] = useState<Hobby | null>(null)

  if (!hobbies || !logs || !pauses || !settings) return null
  const data: HobbyData = { logs, pauses, today, weekStart: settings.weekStart }
  const active = hobbies.filter((h) => !h.archived)
  const openPause = pauses.find((p) => p.hobbyId === '*' && p.kind === 'pause' && (p.end === undefined || p.end >= today))
  const detail = sub ? hobbies.find((h) => h.id === sub) : undefined

  const dialogs = (
    <>
      <HobbyForm hobby={editing} onClose={() => setEditing(null)} />
      <CheckInDialog hobby={checking} onClose={() => setChecking(null)} />
    </>
  )

  if (sub === 'sleep') return <SleepPage settings={settings} today={today} now={now} />
  if (sub === 'gym') return <GymPage settings={settings} today={today} />
  if (sub === 'food') return <FoodPage settings={settings} today={today} now={now} />
  if (sub === 'money') return <MoneyPage settings={settings} today={today} />
  if (sub === 'trackers') return <TrackersPage today={today} />
  if (sub === 'journal') return <JournalPage today={today} />
  if (sub === 'goals') return <GoalsPage today={today} />

  if (sub) {
    return detail ? (
      <>
        <HobbyDetail hobby={detail} data={data} onEdit={(h) => setEditing(h)} onCheckIn={(h) => setChecking(h)} />
        {dialogs}
      </>
    ) : (
      <div className="empty"><p>That hobby is not here anymore.</p><a className="btn ghost" href="#/life" style={{ textDecoration: 'none' }}>Back to Life</a></div>
    )
  }

  return (
    <>
      <div className="pagehead">
        <p className="mono">Sleep · Gym · Food · Money · Hobbies</p>
        <h1>Life</h1>
        <p>{active.length > 0 ? weeklyReview(active[0].name, logs, active[0].id, today) : 'The things you do for you. A missed day is just data.'}</p>
      </div>

      <QuickLog />
      <LifeGlance today={today} />
      <HealthTiles settings={settings} today={today} now={now} />

      <div className="sectionhead">
        <h2 className="mono">{`Hobbies · ${active.length}`}</h2>
        <div className="actions">
          <button className="btn" type="button" onClick={() => setEditing({})}>Add hobby</button>
          {openPause ? (
            <button className="btn ghost" type="button" onClick={() => resumeAll(openPause, today)}>Resume from vacation</button>
          ) : (
            active.length > 0 && <button className="btn ghost" type="button" onClick={() => pauseAll(today)}>Pause everything (vacation)</button>
          )}
        </div>
      </div>
      {openPause && <p className="sub" style={{ marginBottom: 16 }}>Paused since {openPause.start}. Nothing counts against you right now.</p>}

      {active.length === 0 ? (
        <div className="empty">
          <p>No hobbies yet.</p>
          <p className="sub">Add guitar, drawing, running, reading or a side project. Pick how often, and check in with one tap.</p>
        </div>
      ) : (
        <div className="bento">
          <section className="tile span-12" aria-label="Year view">
            <h2>All hobbies · last 6 months</h2>
            <ActivityWave cells={heatCells(logs.filter((l) => active.some((h) => h.id === l.hobbyId)), today, 26, settings.weekStart)} today={today} label="All hobbies over the last six months" />
          </section>
          {active.map((h) => (
            <HobbyCard key={h.id} hobby={h} data={data} onDetails={(x) => setChecking(x)} />
          ))}
        </div>
      )}
      {dialogs}
    </>
  )
}
