import { useEffect, useRef, useState } from 'react'
import { getProvider } from '../../ai'
import { repo } from '../../data'
import { formatTime, relativeDayInline } from '../../domain/dates'
import type { Assignment, Course } from '../../domain/types'
import { voiceToAssignment, type VoiceDraft } from '../../domain/voice'
import { showToast } from '../../ui/toast'
import { listen, speechSupported } from './speech'

type State =
  | { kind: 'idle' }
  | { kind: 'listening'; final: string; interim: string }
  | { kind: 'working'; transcript: string }
  | { kind: 'done'; saved: Assignment; draft: VoiceDraft; transcript: string; by: string }

/**
 * School, Speak: talk through an assignment (what it is, when it is due, the requirements) and it is
 * added as soon as you stop, with Undo and Edit right there.
 */
export function VoicePanel({ courses, today, aiEnabled, onEdit }: { courses: Course[]; today: string; aiEnabled: boolean; onEdit: (a: Assignment) => void }) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const session = useRef<{ stop: () => Promise<string> } | null>(null)
  const canListen = speechSupported()

  useEffect(() => () => { void session.current?.stop() }, [])

  function start() {
    setError(null)
    setState({ kind: 'listening', final: '', interim: '' })
    session.current = listen(
      (final, interim) => setState((s) => (s.kind === 'listening' ? { ...s, final, interim } : s)),
      (message) => { setError(message); session.current = null; setState({ kind: 'idle' }) },
    )
  }

  async function finish() {
    const s = session.current
    session.current = null
    const heard = s ? await s.stop() : ''
    const text = heard || (state.kind === 'listening' ? `${state.final} ${state.interim}`.trim() : '')
    if (!text) { setError('Nothing was heard. Try again a little closer to the microphone, or type it below.'); setState({ kind: 'idle' }); return }
    await process(text)
  }

  async function cancel() {
    const s = session.current
    session.current = null
    await s?.stop()
    setState({ kind: 'idle' })
  }

  async function process(transcript: string) {
    setState({ kind: 'working', transcript })
    try {
      const provider = await getProvider(aiEnabled)
      let heard
      try {
        heard = await provider.fromVoice({ transcript, today, courseNames: courses.map((c) => c.name) })
      } catch (e) {
        // if Claude fails, still save something useful with the offline reader
        if (provider.name === 'Claude') {
          const offline = await getProvider(false)
          heard = await offline.fromVoice({ transcript, today, courseNames: courses.map((c) => c.name) })
          showToast(`${e instanceof Error ? e.message : 'Claude was not available.'} Used the offline reader instead.`, { ms: 9000 })
        } else throw e
      }
      const draft = voiceToAssignment(heard, transcript, courses, today)
      const saved = await repo.assignments.put(draft.item)
      setState({ kind: 'done', saved, draft, transcript, by: provider.name === 'Claude' ? 'Claude' : 'the offline reader' })
      setTyped('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.')
      setState({ kind: 'idle' })
      setTyped(transcript)
    }
  }

  async function undo(a: Assignment) {
    await repo.assignments.remove(a.id)
    showToast('Removed.')
    setState({ kind: 'idle' })
  }

  return (
    <div className="bento">
      <section className="tile span-12 voice" aria-label="Speak an assignment">
        <h2>Speak an assignment</h2>
        {state.kind === 'idle' && (
          <>
            <p>Talk it through like you would to a friend: the class, what it is, when it is due, and everything the teacher asked for. It is added as soon as you stop.</p>
            {canListen ? (
              <button className="btn mic" type="button" onClick={start}><span aria-hidden="true">●</span> Start talking</button>
            ) : <p className="sub">This browser cannot listen. Chrome, Edge and Safari can. You can type or paste it below instead.</p>}
            <p className="sub">Example: "For chemistry, lab report due next Friday at 9. At least five pages, include a graph of our data, and cite two sources. Probably two hours."</p>
          </>
        )}

        {state.kind === 'listening' && (
          <>
            <p className="listening" role="status"><span className="livedot" aria-hidden="true" /> Listening…</p>
            <p className="transcript" aria-live="polite">{state.final}{state.interim && <span className="interim"> {state.interim}</span>}{!state.final && !state.interim && <span className="sub">Start talking. Your words show up here.</span>}</p>
            <div className="actions">
              <button className="btn" type="button" onClick={finish}>Done, add it</button>
              <button className="btn ghost" type="button" onClick={cancel}>Cancel</button>
            </div>
          </>
        )}

        {state.kind === 'working' && (
          <>
            <p role="status">Reading what you said{aiEnabled ? ' with Claude' : ''}…</p>
            <p className="transcript">{state.transcript}</p>
          </>
        )}

        {state.kind === 'done' && <Result s={state} courses={courses} today={today} onEdit={onEdit} onUndo={undo} onAgain={start} canListen={canListen} />}

        {error && <p className="sub" role="alert">{error}</p>}

        {(state.kind === 'idle' || state.kind === 'done') && (
          <form className="voice-type" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) void process(typed.trim()) }}>
            <label htmlFor="voice-typed" className="mono">Or type or paste it</label>
            <textarea id="voice-typed" rows={3} value={typed} placeholder="Paste the assignment sheet or write it out the way you would say it" onChange={(e) => setTyped(e.target.value)} />
            <div className="actions"><button className="btn ghost" type="submit" disabled={!typed.trim()}>Add from text</button></div>
          </form>
        )}
        <p className="sub">{canListen ? 'Your browser turns speech into text (Chrome sends the audio to Google to do it). ' : ''}{aiEnabled ? 'With AI on, the text is sent to Anthropic to pick out the details.' : 'AI is off, so the text is read on this device. Turn AI on in Settings for smarter reading of long notes.'}</p>
      </section>
    </div>
  )
}

function Result({ s, courses, today, onEdit, onUndo, onAgain, canListen }: { s: Extract<State, { kind: 'done' }>; courses: Course[]; today: string; onEdit: (a: Assignment) => void; onUndo: (a: Assignment) => void; onAgain: () => void; canListen: boolean }) {
  const a = s.saved
  const course = courses.find((c) => c.id === a.courseId)
  const reqs = (a.notes ?? '').match(/^- .+$/gm)?.map((l) => l.slice(2)) ?? []
  return (
    <div role="status" aria-label="Added assignment">
      <p className="mono">Added · read by {s.by}</p>
      <h3>{a.title}</h3>
      <p className="sub">
        {course ? course.name : s.draft.unknownCourse ? `“${s.draft.unknownCourse}” is not one of your courses` : 'No course'}
        {' · due '}{relativeDayInline(a.dueDate, today)}{a.dueTime ? ` ${formatTime(a.dueTime)}` : ''}
        {s.draft.guessedDate ? ' (no date heard, so set a week out)' : ''}
        {a.estimatedMinutes ? ` · about ${a.estimatedMinutes} min` : ''} · {a.type}
      </p>
      {reqs.length > 0 && <ul className="reqs">{reqs.map((r, i) => <li key={i}>{r}</li>)}</ul>}
      {a.subtasks.length > 0 && <p className="sub">{a.subtasks.length} steps added.</p>}
      <details><summary className="sub">What I heard</summary><p className="transcript">{s.transcript}</p></details>
      <div className="actions">
        <button className="btn" type="button" onClick={() => onEdit(a)}>Edit</button>
        <button className="btn ghost" type="button" onClick={() => onUndo(a)}>Undo</button>
        {canListen && <button className="btn ghost" type="button" onClick={onAgain}>Speak another</button>}
      </div>
    </div>
  )
}
