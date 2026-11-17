import { useEffect, useState } from 'react'
import { repo } from '../../data'
import { buildCheckIn, checkInDue, type AttendanceChoice, type CheckInPlan } from '../../domain/checkin'
import { relativeDayInline, toLocalDate } from '../../domain/dates'
import { hoursMinutes, RESTED, sleepMinutes, SPLITS, splitLabel } from '../../domain/health'
import type { Attendance, GymSplit, MoodCheckin, Settings, SleepLog } from '../../domain/types'
import { useLive, useNow } from '../../ui/hooks'
import { Modal } from '../../ui/Modal'
import { OPEN_CHECKIN_EVENT, saveCheckIn, skipCheckIn } from './actions'

const MOODS: [MoodCheckin['mood'], string][] = [[1, 'Rough'], [2, 'Low'], [3, 'Okay'], [4, 'Good'], [5, 'Great']]
const STATUSES: { id: Attendance['status']; label: string }[] = [{ id: 'on-time', label: 'On time' }, { id: 'late', label: 'Late' }, { id: 'absent', label: 'Absent' }]
const AUTO_KEY = 'studyboard-checkin-auto'

function autoOpenedToday(today: string): boolean {
  try { return sessionStorage.getItem(AUTO_KEY) === today } catch { return false }
}
function markAutoOpened(today: string) {
  try { sessionStorage.setItem(AUTO_KEY, today) } catch { /* storage unavailable */ }
}

/**
 * The daily check-in. Opens from the Today tile, from a #/checkin link (the calendar reminder uses one),
 * and by itself once a day when the app is opened after the check-in time.
 */
export function DailyCheckIn({ route }: { route: string }) {
  const settings = useLive(() => repo.settings.get('main'))
  const now = useNow()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(OPEN_CHECKIN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CHECKIN_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (route !== 'checkin') return
    setOpen(true)
    history.replaceState(null, '', '#/today')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }, [route])

  const today = toLocalDate(now)
  useEffect(() => {
    if (!settings || open || !checkInDue(now, settings) || autoOpenedToday(today)) return
    // never interrupt another dialog or someone typing
    if (document.querySelector('dialog[open]')) return
    markAutoOpened(today)
    setOpen(true)
  }, [settings, now, today, open])

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Today's check-in">
      {settings && <Body settings={settings} now={now} onClose={() => setOpen(false)} />}
    </Modal>
  )
}

function Body({ settings, now, onClose }: { settings: Settings; now: Date; onClose: () => void }) {
  const assignments = useLive(() => repo.assignments.all())
  const courses = useLive(() => repo.courses.all())
  const hobbies = useLive(() => repo.hobbies.all())
  const logs = useLive(() => repo.logs.all())
  const pauses = useLive(() => repo.pauses.all())
  const attendance = useLive(() => repo.attendance.all())
  const moods = useLive(() => repo.moods.all())
  const gym = useLive(() => repo.gym.all())
  const sleep = useLive(() => repo.sleep.all())
  // freeze the questions when the dialog opens, so saving does not reshuffle the list underneath
  const [plan, setPlan] = useState<CheckInPlan | null>(null)
  useEffect(() => {
    if (plan || !assignments || !courses || !hobbies || !logs || !pauses || !attendance || !moods || !gym || !sleep) return
    setPlan(buildCheckIn({ now, assignments, courses, hobbies, logs, pauses, attendance, moods, gym, sleep, rotationStart: settings.rotationStart, sleepSettings: settings }))
  }, [plan, now, assignments, courses, hobbies, logs, pauses, attendance, moods, gym, sleep, settings])

  if (!plan || !courses) return <p className="sub">Loading…</p>
  return <Form plan={plan} courseName={(id) => courses.find((c) => c.id === id)?.name} settings={settings} onClose={onClose} />
}

function Form({ plan, courseName, settings, onClose }: { plan: CheckInPlan; courseName: (id: string) => string | undefined; settings: Settings; onClose: () => void }) {
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set())
  const [hobbyIds, setHobbyIds] = useState<Set<string>>(() => new Set(plan.hobbies.filter((h) => h.loggedToday).map((h) => h.hobby.id)))
  const [att, setAtt] = useState<Record<string, AttendanceChoice>>(() => Object.fromEntries(plan.attendance.map((r) => [r.key, r.initial])))
  const [mood, setMood] = useState<MoodCheckin['mood'] | null>(plan.mood?.mood ?? null)
  const [gymSplit, setGymSplit] = useState<GymSplit | null>(null)
  const [rested, setRested] = useState<SleepLog['rested']>(plan.sleepLastNight?.rested)
  const [gymMin, setGymMin] = useState('45')
  const [logSleep, setLogSleep] = useState(true)
  const [bed, setBed] = useState(plan.sleepDefault.bedtime)
  const [wake, setWake] = useState(plan.sleepDefault.wake)
  const [busy, setBusy] = useState(false)
  // before the check-in time, closing just closes; after it, "Not tonight" stops tonight's prompt
  const evening = checkInDue(new Date(), settings)

  const toggle = (set: Set<string>, id: string) => { const next = new Set(set); if (next.has(id)) next.delete(id); else next.add(id); return next }

  async function save() {
    setBusy(true)
    const gym = gymSplit ? { split: gymSplit, minutes: Math.max(1, Math.min(600, Number(gymMin) || 45)) } : null
    const sleep = logSleep && bed && wake ? { bedtime: bed, wake, rested } : null
    await saveCheckIn(plan, { doneIds, hobbyIds, attendance: att, mood, gym, sleep }, settings)
    onClose()
  }
  async function notTonight() {
    await skipCheckIn(settings, plan.today)
    onClose()
  }

  return (
    <div className="checkin">
      <p className="sub">Tap what changed. Everything else is already filled in.</p>

      {plan.assignments.length > 0 && (
        <section aria-labelledby="ci-work">
          <h3 id="ci-work" className="ci-h">Finished anything?</h3>
          <ul className="list">
            {plan.assignments.map((a) => {
              const on = doneIds.has(a.id)
              return (
                <li key={a.id} className={on ? 'is-done' : ''}>
                  <button className="check" type="button" aria-pressed={on} aria-label={`${a.title} done`} onClick={() => setDoneIds((s) => toggle(s, a.id))} />
                  <span className="title"><b>{a.title}</b><span className="sub">{courseName(a.courseId) ?? 'No course'} · due {relativeDayInline(a.dueDate, plan.today)}</span></span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {plan.hobbies.length > 0 && (
        <section aria-labelledby="ci-hobbies">
          <h3 id="ci-hobbies" className="ci-h">Hobbies today</h3>
          <ul className="list">
            {plan.hobbies.map(({ hobby, loggedToday }) => {
              const on = hobbyIds.has(hobby.id)
              return (
                <li key={hobby.id}>
                  <button className="check" type="button" aria-pressed={on} disabled={loggedToday} aria-label={`Did ${hobby.name} today`} onClick={() => setHobbyIds((s) => toggle(s, hobby.id))} />
                  <span className="title"><b>{hobby.name}</b>{loggedToday && <span className="sub">Already logged today</span>}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {plan.attendance.length > 0 && (
        <section aria-labelledby="ci-att">
          <h3 id="ci-att" className="ci-h">Attendance</h3>
          <ul className="list">
            {plan.attendance.map((r) => (
              <li key={r.key}>
                <span className="title"><b>{r.label}</b></span>
                <div className="respond" role="group" aria-label={r.label}>
                  {STATUSES.map((s) => (
                    <button key={s.id} type="button" aria-pressed={att[r.key] === s.id} onClick={() => setAtt((m) => ({ ...m, [r.key]: m[r.key] === s.id ? null : s.id }))}>{s.label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="ci-gym">
        <h3 id="ci-gym" className="ci-h">Gym today</h3>
        {plan.gymToday.length > 0 && <p className="sub">Already logged: {plan.gymToday.map((g) => splitLabel(g)).join(', ')}. Add another below if you went again.</p>}
        <div className="respond" role="group" aria-labelledby="ci-gym">
          <button type="button" aria-pressed={gymSplit === null} onClick={() => setGymSplit(null)}>{plan.gymToday.length > 0 ? 'Nothing more' : 'No workout'}</button>
          {SPLITS.filter((s) => s.id !== 'custom').map((s) => <button key={s.id} type="button" aria-pressed={gymSplit === s.id} onClick={() => setGymSplit(s.id)}>{s.label}</button>)}
        </div>
        {gymSplit && <p className="ci-row"><label>Minutes <input type="number" min="1" max="600" inputMode="numeric" value={gymMin} onChange={(e) => setGymMin(e.target.value)} /></label><span className="sub">Sets and weights go in <a href="#/life/gym" onClick={onClose}>Life, Gym</a>.</span></p>}
      </section>

      <section aria-labelledby="ci-sleep">
        <h3 id="ci-sleep" className="ci-h">Last night's sleep</h3>
        {logSleep ? (
          <div className="ci-row">
            <label>Bed <input type="time" value={bed} onChange={(e) => setBed(e.target.value)} /></label>
            <label>Woke <input type="time" value={wake} onChange={(e) => setWake(e.target.value)} /></label>
            <span className="sub">{bed && wake ? hoursMinutes(sleepMinutes(bed, wake)) : ''}</span>
            <button className="linkbtn" type="button" onClick={() => setLogSleep(false)}>Don't log</button>
          </div>
        ) : null}
        {logSleep ? (
          <div className="respond ci-row" role="group" aria-label="How rested">
            {RESTED.map(([n, label]) => <button key={n} type="button" aria-pressed={rested === n} onClick={() => setRested(rested === n ? undefined : n)}>{label}</button>)}
          </div>
        ) : (
          <p className="sub">Not logging sleep. <button className="linkbtn" type="button" onClick={() => setLogSleep(true)}>Log it</button></p>
        )}
      </section>

      <section aria-labelledby="ci-mood">
        <h3 id="ci-mood" className="ci-h">How was today?</h3>
        <div className="respond" role="group" aria-labelledby="ci-mood">
          {MOODS.map(([n, label]) => <button key={n} type="button" aria-pressed={mood === n} onClick={() => setMood(mood === n ? null : n)}>{label}</button>)}
        </div>
      </section>

      <div className="actions">
        <button className="btn" type="button" disabled={busy} onClick={save}>Save check-in</button>
        {evening
          ? <button className="btn ghost" type="button" onClick={notTonight}>Not tonight</button>
          : <button className="btn ghost" type="button" onClick={onClose}>Cancel</button>}
      </div>
    </div>
  )
}
