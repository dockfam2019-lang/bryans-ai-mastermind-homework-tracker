import { useState } from 'react'
import { repo } from '../../data'
import { balanceByDay, balanceNudge } from '../../domain/balance'
import { addDays, DAY_SHORT, formatHM, startOfWeek, toLocalDate } from '../../domain/dates'
import { itemStatus } from '../../domain/status'
import { rankByHardness } from '../../domain/difficulty'
import { learnWindows } from '../../domain/energy'
import { hoursMinutes, MIN_NIGHTS_EACH, sleepPattern } from '../../domain/health'
import { weeklyReview } from '../../domain/hobbies'
import { withTone } from '../../domain/tone'
import { loadByDay, peakDay } from '../../domain/load'
import { semesterRecap } from '../../domain/recap'
import { capacityFor, DEFAULT_STUDY_MINUTES } from '../../domain/scheduler'
import { burnoutHint, moodTrend, WELLBEING_NOTE } from '../../domain/wellbeing'
import { showToast } from '../../ui/toast'
import { PulseChart } from '../today/PulseChart'
import { AcademyTab } from './AcademyTab'
import { useAcademyAvailable } from '../../net/academy'
import { GameTab } from './GameTab'
import { downloadBlob, renderRecapPng } from './recapImage'
import { useInsightsData, type InsightsData } from './useInsightsData'

const MOODS: [1 | 2 | 3 | 4 | 5, string][] = [[1, 'Rough'], [2, 'Low'], [3, 'Okay'], [4, 'Good'], [5, 'Great']]
const hm = formatHM

export function InsightsPage({ tab }: { tab: string }) {
  const d = useInsightsData()
  const academy = useAcademyAvailable()
  if (!d) return null
  const showGame = d.settings.gameEnabled
  return (
    <>
      <div className="pagehead">
        <p className="mono">Where your time goes</p>
        <h1>Insights</h1>
      </div>
      {(showGame || academy) && (
        <nav className="tabs" aria-label="Insights sections">
          <a href="#/insights" aria-current={tab === '' ? 'page' : undefined}>Overview</a>
          {showGame && <a href="#/insights/game" aria-current={tab === 'game' ? 'page' : undefined}>Game</a>}
          {academy && <a href="#/insights/academy" aria-current={tab === 'academy' ? 'page' : undefined}>Academy</a>}
        </nav>
      )}
      {tab === 'academy' && academy ? <AcademyTab /> : tab === 'game' && showGame ? <GameTab game={d.game} /> : <Overview d={d} />}
    </>
  )
}

function Overview({ d }: { d: InsightsData }) {
  const perDay = d.settings.studyMinutesPerDay ?? DEFAULT_STUDY_MINUTES
  const open = d.assignments.filter((a) => a.status !== 'done')
  const load30 = loadByDay(d.assignments, d.today, 30)
  const load56 = loadByDay(d.assignments, startOfWeek(d.today, d.settings.weekStart), 42)
  const days = balanceByDay(d.focusSessions, d.logs, d.today, 7, { gym: d.gym, sleep: d.sleep })
  const dueSoon = open.filter((a) => a.dueDate <= addDays(d.today, 3)).length
  const nudge = balanceNudge(days, dueSoon)
  const hint = burnoutHint({ moods: d.moods, load: load30, capacity: (x) => capacityFor(x, perDay), recent: days, today: d.today })
  const weekStart = startOfWeek(d.today, d.settings.weekStart)
  const doneThisWeek = d.assignments.filter((a) => a.completedAt && toLocalDate(new Date(a.completedAt)) >= weekStart).length
  const focusThisWeek = d.focusSessions.filter((f) => f.localDate >= weekStart).reduce((s, f) => s + f.minutes, 0)
  const maxDay = Math.max(60, ...days.map((x) => x.schoolMin + x.hobbyMin + (x.gymMin ?? 0)))
  const anySleep = days.some((x) => x.sleepMin)
  const total30 = load30.reduce((s, x) => s + x.minutes, 0)
  const peak = peakDay(load30)

  async function recap() {
    const blob = await renderRecapPng(semesterRecap(d.game, d.hobbies))
    downloadBlob(blob, 'studyboard-recap.png')
    showToast('Recap image saved to your downloads.')
  }

  return (
    <div className="bento">
      <section className="tile kpi span-3" aria-label="Finished this week">
        <h2>Finished this week</h2>
        <div className="wide stat">{doneThisWeek}</div>
        <p className="sub">{doneThisWeek === 1 ? 'assignment' : 'assignments'} · {open.length} still open</p>
      </section>
      <section className="tile kpi span-3" aria-label="Focus this week">
        <h2>Focus this week</h2>
        <div className="wide stat">{focusThisWeek ? hm(focusThisWeek) : '0m'}</div>
        <p className="sub">{focusThisWeek ? 'in focus sessions' : 'Press “Start for 5 minutes” on Today'}</p>
      </section>
      <section className="tile kpi span-3" aria-label="Work ahead">
        <h2>Work ahead · 30 days</h2>
        <div className="wide stat">{hm(total30)}</div>
        <p className="sub">about {hm(Math.round(total30 / 30))} a day</p>
      </section>
      <section className="tile kpi span-3" aria-label="Peak day">
        <h2>Peak day</h2>
        <div className="wide stat">{peak && peak.minutes > 0 ? DAY_SHORT[new Date(peak.date + 'T00:00:00').getDay()] : '–'}</div>
        <p className="sub">{peak && peak.minutes > 0 ? `${hm(Math.round(peak.minutes))} of work lands then` : 'Nothing heavy coming up'}</p>
      </section>

      <section className="tile glass span-12" aria-label="Weekly review">
        <h2>Weekly review</h2>
        <p className="review-line">{withTone('review', d.settings.aiTone, `This week you finished ${doneThisWeek} ${doneThisWeek === 1 ? 'assignment' : 'assignments'}${focusThisWeek > 0 ? ` and focused for ${hm(focusThisWeek)}` : ''}.`)}</p>
        {d.hobbies.map((h) => <p key={h.id} className="sub">{weeklyReview(h.name, d.logs, h.id, d.today)}</p>)}
      </section>

      {hint && <section className="warn span-12" role="status" aria-label="A gentle check-in"><b>A gentle check-in.</b> {hint.message}</section>}

      <section className="tile span-8" aria-label="Workload">
        <h2>Workload, next 30 days</h2>
        <PulseChart load={load30} today={d.today} peak={peak} />
      </section>
      <section className="tile span-4" aria-label="Workload heatmap">
        <h2>Heatmap, next 6 weeks</h2>
        <div className="heat heat6" role="img" aria-label="Workload heatmap for the next six weeks">
          {load56.map((x) => {
            const ratio = x.minutes / capacityFor(x.date, perDay)
            const level = x.minutes === 0 ? 0 : ratio < 0.4 ? 1 : ratio < 0.8 ? 2 : ratio <= 1.1 ? 3 : 4
            return <i key={x.date} className={`l${level}${x.date === d.today ? ' is-today' : ''}`} style={x.date < d.today ? { opacity: 0.3 } : undefined} title={`${x.date}: ${x.minutes} min of ${capacityFor(x.date, perDay)}`} />
          })}
        </div>
        <div className="legend" aria-hidden="true"><span>lighter</span><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /><span>heavier</span></div>
        <p className="sub">Brighter gold means more work compared with the time you set aside.</p>
      </section>

      <section className="tile span-6" aria-label="Balance of school, hobbies, gym and sleep">
        <h2>Balance, last 7 days</h2>
        <div className="stackbars" role="img" aria-label="School, hobby and gym minutes for each of the last 7 days, with hours of sleep below">
          {days.map((x) => {
            const total = x.schoolMin + x.hobbyMin + (x.gymMin ?? 0)
            return (
              <div key={x.date} className="stackbar" title={`${x.date}: school ${hm(x.schoolMin)}, hobbies ${hm(x.hobbyMin)}, gym ${hm(x.gymMin ?? 0)}${x.sleepMin ? `, slept ${hoursMinutes(x.sleepMin)}` : ''}`}>
                <span className="barval">{total > 0 ? hm(total) : ''}</span>
                <div className="stack">
                  <i className="g" style={{ height: `${((x.gymMin ?? 0) / maxDay) * 100}%` }} />
                  <i className="h" style={{ height: `${(x.hobbyMin / maxDay) * 100}%` }} />
                  <i className="s" style={{ height: `${(x.schoolMin / maxDay) * 100}%` }} />
                </div>
                <span className="mono">{DAY_SHORT[new Date(x.date + 'T00:00:00').getDay()][0]}</span>
              </div>
            )
          })}
        </div>
        {anySleep && (
          <>
            <p className="sleeprow-label" id="sleeprow-label">☾ Sleep the night before (not part of the bars)</p>
            <div className="sleeprow" role="img" aria-labelledby="sleeprow-label">
              {days.map((x) => <span key={x.date} title={x.sleepMin ? `${x.date}: slept ${hoursMinutes(x.sleepMin)}` : `${x.date}: not logged`}>{x.sleepMin ? hoursMinutes(x.sleepMin) : '–'}</span>)}
            </div>
          </>
        )}
        <p className="sub">
          <i className="dot" style={{ background: 'var(--accent-2)' }} />School {hm(days.reduce((s, x) => s + x.schoolMin, 0))} · <i className="dot" style={{ background: 'var(--accent)' }} />Hobbies {hm(days.reduce((s, x) => s + x.hobbyMin, 0))} · <i className="dot" style={{ background: 'var(--accent-3)' }} />Gym {hm(days.reduce((s, x) => s + (x.gymMin ?? 0), 0))}
        </p>
        <p>{nudge.message}</p>
      </section>

      <MoodSection d={d} />
      <SleepPatternSection d={d} />
      <EnergySection d={d} />
      <HardestSection d={d} />

      <section className="tile span-12" aria-label="Semester recap">
        <h2>Semester recap</h2>
        <p className="sub">Makes a picture of your term to save or share. Nothing is uploaded.</p>
        <button className="btn" type="button" onClick={recap}>Create recap image</button>
      </section>
    </div>
  )
}

function MoodSection({ d }: { d: InsightsData }) {
  const todayMood = d.moods.find((m) => m.localDate === d.today)
  const trend = moodTrend(d.moods, d.today, 14)
  const [note, setNote] = useState(todayMood?.note ?? '')

  async function pick(mood: 1 | 2 | 3 | 4 | 5) {
    await repo.moods.put({ ...(todayMood ?? {}), localDate: d.today, mood, note: note.trim() || undefined })
  }
  return (
    <section className="tile span-6" aria-label="Mood check-in">
      <h2>How are you today?</h2>
      <div className="respond" role="group" aria-label="Mood">
        {MOODS.map(([n, label]) => <button key={n} type="button" aria-pressed={todayMood?.mood === n} onClick={() => pick(n)}>{label}</button>)}
      </div>
      <label className="sr-only" htmlFor="mood-note">Mood note</label>
      <input id="mood-note" value={note} placeholder="Anything to remember about today? (optional)" onChange={(e) => setNote(e.target.value)} onBlur={() => { if (todayMood) void pick(todayMood.mood) }} />
      <div className="moodtrail" role="img" aria-label="Mood over the last 14 days">
        {trend.map((m, i) => <i key={i} style={{ height: m === null ? 4 : 8 + m * 8, opacity: m === null ? 0.25 : 1 }} />)}
      </div>
      <p className="sub">{WELLBEING_NOTE}</p>
    </section>
  )
}

function EnergySection({ d }: { d: InsightsData }) {
  const learned = learnWindows(d.focusSessions)
  const max = learned ? Math.max(1, ...learned.byHour) : 1
  const label = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`

  async function useLearned() {
    if (!learned) return
    for (const w of d.windows) await repo.energyWindows.remove(w.id)
    for (const w of learned.suggested) await repo.energyWindows.put(w)
    showToast('Energy windows updated from your focus sessions.')
  }
  async function addWindow() { await repo.energyWindows.put({ startHour: 16, endHour: 18, rating: 'best' }) }
  const update = (id: string, patch: Partial<{ startHour: number; endHour: number; rating: 'best' | 'ok' | 'worst' }>) => {
    const w = d.windows.find((x) => x.id === id)
    if (w) void repo.energyWindows.put({ ...w, ...patch })
  }

  return (
    <section className="tile span-6" aria-label="Energy and focus times">
      <h2>When you focus best</h2>
      {learned ? (
        <div className="hourbars" role="img" aria-label="Focus minutes by hour of day">
          {learned.byHour.slice(6, 23).map((m, i) => <div key={i} title={`${label(i + 6)}: ${m} min`}><i style={{ height: `${(m / max) * 100}%` }} /><span className="mono">{(i + 6) % 3 === 0 ? label(i + 6) : ''}</span></div>)}
        </div>
      ) : <p className="sub">Complete five focus sessions and this shows the hours you do your best work.</p>}
      {learned && <button className="btn ghost" type="button" onClick={useLearned}>Use these as my energy windows</button>}

      <h2 style={{ marginTop: 8 }}>My energy windows</h2>
      <p className="sub">Hard work goes in your best windows, light work in your worst. Used by “Place blocks in my best times” in Week, Plan.</p>
      {d.windows.map((w) => (
        <div key={w.id} className="inline">
          <label>From<input type="number" min="0" max="23" value={w.startHour} onChange={(e) => update(w.id, { startHour: Number(e.target.value) })} /></label>
          <label>To<input type="number" min="1" max="24" value={w.endHour} onChange={(e) => update(w.id, { endHour: Number(e.target.value) })} /></label>
          <label>Energy<select value={w.rating} onChange={(e) => update(w.id, { rating: e.target.value as 'best' | 'ok' | 'worst' })}><option value="best">Best</option><option value="ok">Okay</option><option value="worst">Low</option></select></label>
          <button className="btn ghost" type="button" onClick={() => void repo.energyWindows.remove(w.id)}>Remove</button>
        </div>
      ))}
      <button className="btn ghost" type="button" onClick={addWindow}>Add a window</button>
    </section>
  )
}

function HardestSection({ d }: { d: InsightsData }) {
  const open = d.assignments.filter((a) => a.status !== 'done')
  const history = d.assignments.filter((a) => a.status === 'done')
  // past-due items are left out: this list is for planning what comes next
  const ranked = rankByHardness(open.filter((a) => itemStatus(a, d.now) !== 'overdue'), history).slice(0, 5)
  return (
    <section className="tile span-6" aria-label="Likely hardest assignments">
      <h2>Likely hardest next</h2>
      {ranked.length === 0 ? <p className="sub">Nothing open.</p> : (
        <ul className="list">
          {ranked.map(({ assignment: a, prediction: p }) => (
            <li key={a.id}>
              <span className="title"><b>{a.title}</b><span className="sub">{p.reasons.join('; ')}</span><span className="bar" style={{ marginTop: 6, display: 'block' }}><i style={{ width: `${(p.score / 5) * 100}%` }} /></span></span>
              <label className="sr-only" htmlFor={`rate-${a.id}`}>Rate difficulty of {a.title}</label>
              <select id={`rate-${a.id}`} style={{ width: 'auto' }} value={a.difficulty ?? ''} onChange={(e) => void repo.assignments.put({ ...a, difficulty: e.target.value ? (Number(e.target.value) as 1 | 2 | 3 | 4 | 5) : undefined })}>
                <option value="">{p.score.toFixed(1)} est.</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} of 5</option>)}
              </select>
            </li>
          ))}
        </ul>
      )}
      <p className="sub">Predictions come from the type of work, its length and what you have finished before. Rate an item to teach it.</p>
    </section>
  )
}

function SleepPatternSection({ d }: { d: InsightsData }) {
  const p = sleepPattern(d.sleep, d.moods, d.focusSessions)
  if (p.nights === 0) return null
  const focusLine = p.focusPct === null ? null
    : Math.abs(p.focusPct) < 10 ? `Your focus time is about the same after 7+ hours of sleep as after less (${hm(p.focusLong)} and ${hm(p.focusShort)} a day).`
    : `You focus ${Math.abs(p.focusPct)}% ${p.focusPct > 0 ? 'more' : 'less'} on days after 7+ hours of sleep (${hm(p.focusLong)} a day, compared with ${hm(p.focusShort)}).`
  return (
    <section className="tile span-6" aria-label="Sleep and your days">
      <h2>Sleep and your days</h2>
      {focusLine === null ? (
        <p className="sub">Once you have logged at least {MIN_NIGHTS_EACH} nights of 7+ hours and {MIN_NIGHTS_EACH} shorter ones, this shows how sleep lines up with your focus time and mood. {p.nights} {p.nights === 1 ? 'night' : 'nights'} logged so far.</p>
      ) : (
        <>
          <p>{focusLine}</p>
          {p.moodLong !== null && p.moodShort !== null && <p className="sub">Mood averages {p.moodLong} of 5 after 7+ hours and {p.moodShort} after less.</p>}
          <p className="sub">A pattern in your own logs over {p.nights} nights, not a rule. Busy days and short nights often come together.</p>
        </>
      )}
    </section>
  )
}
