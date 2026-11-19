import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { fromLocalDate, MONTH_SHORT, addDays, formatHM } from '../../domain/dates'
import { displayNameProblem } from '../../domain/academy'
import { api, isJoined, loadConfig, setJoined, syncScores, type Board, type ClassInfo, type Config, type Me, type Person, type Standing } from '../../net/academy'
import { showToast } from '../../ui/toast'

const SHARED = 'Your chosen name, your grade (optional), and four numbers for each week: XP, focus minutes, assignments finished on time, and your best current streak.'
const NOT_SHARED = 'Never shared: assignment names, grades, moods, sleep, gym details, notes or anything else in the app.'
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
const weekLabel = (w: string) => { const d = fromLocalDate(w); const e = fromLocalDate(addDays(w, 6)); return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()} to ${MONTH_SHORT[e.getMonth()]} ${e.getDate()}` }

/** Insights, Academy: the opt-in school leaderboard. Ranks effort, never grades. */
export function AcademyTab() {
  const [config, setConfig] = useState<Config | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([loadConfig(), api<Me>('GET', '/me')])
      if (!c) throw new Error('Could not reach the Academy server. Check your connection.')
      setConfig(c); setMe(m); setError(null)
      setJoined(!!m.joined)
    } catch (e) { setError(errText(e)) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  if (error) return <div className="bento"><section className="tile span-12" aria-label="Academy"><h2>Academy leaderboard</h2><p>{error}</p><button className="btn ghost" type="button" onClick={refresh}>Try again</button></section></div>
  if (!config || !me) return <AcademySkeleton />
  if (!me.signedIn) return <SignIn config={config} onDone={refresh} />
  if (!me.joined) return <Join onDone={refresh} />
  return <Boards me={me} onChange={refresh} />
}

// ---------- signed out ----------

declare global {
  interface Window { google?: { accounts: { id: { initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void; renderButton(el: HTMLElement, o: Record<string, unknown>): void } } } }
}

function loadGoogle(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Google sign-in.'))
    document.head.appendChild(s)
  })
}

function SignIn({ config, onDone }: { config: Config; onDone: () => void }) {
  const button = useRef<HTMLDivElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!config.googleClientId) return
    let alive = true
    loadGoogle().then(() => {
      if (!alive || !button.current || !window.google) return
      window.google.accounts.id.initialize({
        client_id: config.googleClientId!,
        callback: async ({ credential }) => {
          try { await api('POST', '/auth/google', { credential }); onDone() } catch (e) { setMsg(errText(e)) }
        },
      })
      window.google.accounts.id.renderButton(button.current, { theme: 'filled_black', shape: 'pill', text: 'signin_with', size: 'large' })
    }).catch((e) => setMsg(errText(e)))
    return () => { alive = false }
  }, [config.googleClientId, onDone])

  async function devSignIn() {
    try { await api('POST', '/auth/dev', { who: 'local-tester' }); onDone() } catch (e) { setMsg(errText(e)) }
  }

  return (
    <div className="bento">
      <section className="tile span-12" aria-label="Academy leaderboard">
        <h2>Academy leaderboard</h2>
        <h3>See how your week stacks up, if you want to.</h3>
        <p>Rank on effort, never grades: XP, focus time, work finished on time and streaks. Everyone starts fresh each Monday.</p>
        <ul className="sub academy-facts">
          <li><b>Shared if you join:</b> {SHARED}</li>
          <li>{NOT_SHARED}</li>
          <li>You can leave and delete everything at any time.</li>
        </ul>
        {config.googleClientId ? <div ref={button} className="gsi" /> : <p className="sub">Sign-in is not set up on this server yet.</p>}
        {config.devLogin && <button className="btn ghost" type="button" onClick={devSignIn}>Test sign-in (this computer only)</button>}
        {msg && <p className="sub" role="alert">{msg}</p>}
      </section>
    </div>
  )
}

// ---------- signed in, not joined ----------

function Join({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState('')
  const [consent, setConsent] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const problem = name.trim() ? displayNameProblem(name) : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await api('POST', '/me/join', { displayName: name.trim(), grade: grade ? Number(grade) : null, consent })
      setJoined(true)
      await syncScores(true)
      showToast('You are on the leaderboard.')
      onDone()
    } catch (err) { setMsg(errText(err)) }
  }
  async function signOut() { await api('POST', '/auth/logout', {}).catch(() => undefined); setJoined(false); onDone() }

  return (
    <div className="bento">
      <section className="tile span-12" aria-label="Join the leaderboard">
        <h2>Join the leaderboard</h2>
        <form className="form-grid" onSubmit={submit}>
          <label className="field">Display name<input value={name} maxLength={24} autoComplete="off" placeholder="What others will see" onChange={(e) => setName(e.target.value)} aria-invalid={!!problem} /></label>
          <label className="field">Grade (optional)
            <select value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">Prefer not to say</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Grade {g}</option>)}
            </select>
          </label>
          {problem && <p className="sub full" role="alert">{problem}</p>}
          <p className="sub full"><b>Shared:</b> {SHARED} {NOT_SHARED}</p>
          <label className="inline-check full"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I am 13 or older, or a parent or guardian said this is okay, and I agree to share the items above.</label>
          {msg && <p className="sub full" role="alert">{msg}</p>}
          <div className="actions full">
            <button className="btn" type="submit" disabled={!consent || !name.trim() || !!problem}>Join</button>
            <button className="btn ghost" type="button" onClick={signOut}>Sign out</button>
          </div>
        </form>
      </section>
    </div>
  )
}

// ---------- joined ----------

function Boards({ me, onChange }: { me: Me; onChange: () => void }) {
  const [classes, setClasses] = useState<ClassInfo[]>([])
  const [scope, setScope] = useState('school')
  const [lastWeek, setLastWeek] = useState(false)
  const [board, setBoard] = useState<Board | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const week = lastWeek ? addDays(me.week!, -7) : me.week!

  const loadClasses = useCallback(async () => { try { setClasses((await api<{ classes: ClassInfo[] }>('GET', '/classes')).classes) } catch (e) { setMsg(errText(e)) } }, [])
  const loadBoard = useCallback(async () => {
    try { setBoard(await api<Board>('GET', `/leaderboard?scope=${encodeURIComponent(scope)}&week=${week}`)); setMsg(null) } catch (e) { setBoard(null); setMsg(errText(e)) }
  }, [scope, week])
  useEffect(() => { void loadClasses() }, [loadClasses])
  useEffect(() => { void (async () => { if (!lastWeek) await syncScores(); await loadBoard() })() }, [loadBoard, lastWeek])

  const scopes = [{ id: 'school', label: 'Whole school' }, ...(me.grade ? [{ id: 'grade', label: `Grade ${me.grade}` }] : []), { id: 'friends', label: 'Friends' }, ...classes.map((c) => ({ id: `class:${c.id}`, label: c.name }))]

  return (
    <div className="bento">
      <section className="tile span-12" aria-label="Leaderboard">
        <h2>Leaderboard · {weekLabel(week)}</h2>
        <div className="respond" role="group" aria-label="Which leaderboard">
          {scopes.map((s) => <button key={s.id} type="button" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>{s.label}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Week">
          <button type="button" aria-pressed={!lastWeek} onClick={() => setLastWeek(false)}>This week</button>
          <button type="button" aria-pressed={lastWeek} onClick={() => setLastWeek(true)}>Last week</button>
        </div>
        {msg && <p className="sub" role="alert">{msg}</p>}
        {board && (board.rows.length === 0 ? <p className="sub">No one here has logged anything {lastWeek ? 'last week' : 'yet this week'}.</p> : (
          <ol className="list board">
            {board.rows.map((r) => <BoardItem key={r.rank + r.name} r={r} />)}
            {board.me && !board.rows.some((r) => r.me) && <BoardItem r={board.me} />}
          </ol>
        ))}
        <p className="sub">Ranked by XP, then focus time. Report-card grades are never used or shown. Everyone starts fresh each Monday.</p>
        <div className="actions"><button className="btn ghost" type="button" onClick={async () => { await syncScores(true); await loadBoard(); showToast('Your score is up to date.') }}>Update my score now</button></div>
      </section>
      <Standings week={week} />
      <Classes classes={classes} reload={loadClasses} onLeft={(id) => { if (scope === `class:${id}`) setScope('school') }} />
      <Friends me={me} onChange={loadBoard} />
      <Account me={me} onChange={onChange} />
    </div>
  )
}

function BoardItem({ r }: { r: Board['rows'][number] }) {
  return (
    <li className={r.me ? 'is-me' : ''}>
      <span className="mono rank">{r.rank}</span>
      <span className="title"><b>{r.name}{r.me ? ' (you)' : ''}</b><span className="sub">{formatHM(r.focusMin)} focus · {r.onTime} on time · {r.streak} streak{r.grade ? ` · grade ${r.grade}` : ''}</span></span>
      <span className="mono">{r.xp} XP</span>
    </li>
  )
}

function Standings({ week }: { week: string }) {
  const [rows, setRows] = useState<Standing[] | null>(null)
  useEffect(() => { void api<{ classes: Standing[] }>('GET', `/standings?week=${week}`).then((r) => setRows(r.classes)).catch(() => setRows([])) }, [week])
  return (
    <section className="tile span-6" aria-label="Class challenge">
      <h2>Class challenge: focus time</h2>
      {!rows ? <p className="sub">Loading…</p> : rows.length === 0 ? <p className="sub">Classes with two or more members show up here, ranked by focus time per active member, so small classes can win too.</p> : (
        <ol className="list">
          {rows.map((c) => (
            <li key={c.id} className={c.mine ? 'is-me' : ''}>
              <span className="mono rank">{c.rank}</span>
              <span className="title"><b>{c.name}</b><span className="sub">{c.active} of {c.members} active · {formatHM(c.focusMin)} total</span></span>
              <span className="mono">{formatHM(c.perPerson)} each</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Classes({ classes, reload, onLeft }: { classes: ClassInfo[]; reload: () => Promise<void>; onLeft: (id: string) => void }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); showToast(ok); await reload() } catch (e) { showToast(errText(e)) } }
  return (
    <section className="tile span-6" aria-label="Your classes">
      <h2>Your classes</h2>
      {classes.length === 0 ? <p className="sub">Join a class with its code, or start one and share the code.</p> : (
        <ul className="list">
          {classes.map((c) => (
            <li key={c.id}>
              <span className="title"><b>{c.name}</b><span className="sub">{c.members} {c.members === 1 ? 'member' : 'members'} · code <span className="mono">{c.code}</span></span></span>
              <button className="btn ghost" type="button" onClick={() => run(async () => { await api('POST', `/classes/${c.id}/leave`, {}); onLeft(c.id) }, `Left ${c.name}.`)}>Leave<span className="sr-only"> {c.name}</span></button>
            </li>
          ))}
        </ul>
      )}
      <form className="inline" onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', '/classes/join', { code }), 'Joined.').then(() => setCode('')) }}>
        <label>Class code<input value={code} maxLength={6} autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
        <button className="btn" type="submit" disabled={code.trim().length < 6}>Join class</button>
      </form>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', '/classes', { name }), 'Class created. Share its code.').then(() => setName('')) }}>
        <label>New class name<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn ghost" type="submit" disabled={name.trim().length < 2}>Start a class</button>
      </form>
    </section>
  )
}

function Friends({ me, onChange }: { me: Me; onChange: () => void }) {
  const [data, setData] = useState<{ friends: Person[]; incoming: Person[]; outgoing: Person[] } | null>(null)
  const [code, setCode] = useState('')
  const load = useCallback(async () => { try { setData(await api('GET', '/friends')) } catch { setData({ friends: [], incoming: [], outgoing: [] }) } }, [])
  useEffect(() => { void load() }, [load])
  const run = async (fn: () => Promise<{ name?: string; mutual?: boolean } | unknown>) => {
    try {
      const r = (await fn()) as { name?: string; mutual?: boolean }
      if (r?.name) showToast(r.mutual ? `You and ${r.name} are friends.` : `Request sent to ${r.name}. They need to add you back.`)
      await load(); onChange()
    } catch (e) { showToast(errText(e)) }
  }
  async function copy() { try { await navigator.clipboard.writeText(me.friendCode ?? ''); showToast('Friend code copied.') } catch { showToast('Select the code and copy it by hand.') } }
  return (
    <section className="tile span-6" aria-label="Friends">
      <h2>Friends</h2>
      <p className="sub">Your friend code: <b className="mono">{me.friendCode}</b> <button className="linkbtn" type="button" onClick={copy}>Copy</button>. Friends see each other only after both add each other.</p>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', '/friends', { code })).then(() => setCode('')) }}>
        <label>A friend's code<input value={code} maxLength={8} autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
        <button className="btn" type="submit" disabled={code.trim().length < 8}>Add</button>
      </form>
      {data && data.incoming.length > 0 && (
        <ul className="list">
          {data.incoming.map((p) => <li key={p.id}><span className="title"><b>{p.name}</b><span className="sub">wants to be friends</span></span><button className="btn" type="button" onClick={() => run(() => api('POST', '/friends', { id: p.id }))}>Accept<span className="sr-only"> {p.name}</span></button><button className="btn ghost" type="button" onClick={() => run(() => api('DELETE', `/friends/${p.id}`))}>Ignore<span className="sr-only"> {p.name}</span></button></li>)}
        </ul>
      )}
      {data && data.friends.length > 0 && (
        <ul className="list">
          {data.friends.map((p) => <li key={p.id}><span className="title"><b>{p.name}</b></span><button className="btn ghost" type="button" onClick={() => run(() => api('DELETE', `/friends/${p.id}`))}>Remove<span className="sr-only"> {p.name}</span></button></li>)}
        </ul>
      )}
      {data && data.outgoing.length > 0 && <p className="sub">Waiting for: {data.outgoing.map((p) => p.name).join(', ')}.</p>}
    </section>
  )
}

function Account({ me, onChange }: { me: Me; onChange: () => void }) {
  const [name, setName] = useState(me.displayName ?? '')
  const [grade, setGrade] = useState(me.grade ? String(me.grade) : '')
  const [confirming, setConfirming] = useState(false)
  const problem = displayNameProblem(name)
  async function save(e: FormEvent) {
    e.preventDefault()
    try { await api('PATCH', '/me', { displayName: name.trim(), grade: grade ? Number(grade) : null }); showToast('Saved.'); onChange() } catch (err) { showToast(errText(err)) }
  }
  async function signOut() { await api('POST', '/auth/logout', {}).catch(() => undefined); setJoined(false); onChange() }
  async function leave() {
    try { await api('DELETE', '/me'); setJoined(false); showToast('Your Academy account and everything in it is deleted. Your data on this device is untouched.'); onChange() } catch (e) { showToast(errText(e)) }
  }
  return (
    <section className="tile span-6" aria-label="Your Academy account">
      <h2>Your account</h2>
      <form className="inline" onSubmit={save}>
        <label>Display name<input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} aria-invalid={!!problem} /></label>
        <label>Grade
          <select value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="">Not shown</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>Grade {g}</option>)}
          </select>
        </label>
        <button className="btn ghost" type="submit" disabled={!!problem}>Save</button>
      </form>
      {problem && <p className="sub" role="alert">{problem}</p>}
      <div className="actions">
        <button className="btn ghost" type="button" onClick={signOut}>Sign out</button>
        {confirming ? (
          <>
            <button className="btn danger" type="button" onClick={leave}>Yes, leave and delete</button>
            <button className="btn ghost" type="button" onClick={() => setConfirming(false)}>Cancel</button>
          </>
        ) : <button className="btn danger" type="button" onClick={() => setConfirming(true)}>Leave and delete my data</button>}
      </div>
      <p className="sub">Leaving removes your name, scores, classes and friends from the server right away. Nothing on this device changes.</p>
      {!isJoined() && <p className="sub">Score uploads are paused on this device.</p>}
    </section>
  )
}


/** Shown instantly while the server answers, in the shape of the page it becomes. */
function AcademySkeleton() {
  return (
    <div className="bento" aria-busy="true" aria-label="Loading the Academy leaderboard">
      <section className="tile span-12 skeleton">
        <h2>Academy leaderboard</h2>
        <i className="bone wide-bone" /><i className="bone" /><i className="bone" /><i className="bone short-bone" />
      </section>
    </div>
  )
}
