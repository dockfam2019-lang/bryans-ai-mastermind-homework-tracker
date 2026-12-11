import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../ui/icons'
import { repo } from '../../data'
import { toLocalDate } from '../../domain/dates'
import { recentFoods } from '../../domain/food'
import { describe, parseLog, type LogIntent } from '../../domain/quickLog'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'
import { listen, speechSupported } from '../school/speech'
import { saveIntents } from './save'

export const FOCUS_QUICKLOG = 'studyboard:quicklog'

/** One box for everything: type or say what happened, check the preview, save. */
export function QuickLog() {
  const metrics = useLive(() => repo.metrics.all())
  const food = useLive(() => repo.food.all())
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<(LogIntent & { on: boolean })[] | null>(null)
  const [listening, setListening] = useState<{ stop: () => Promise<string> } | null>(null)
  const [heard, setHeard] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const f = () => input.current?.focus()
    window.addEventListener(FOCUS_QUICKLOG, f)
    return () => window.removeEventListener(FOCUS_QUICKLOG, f)
  }, [])

  function read(t: string) {
    if (!t.trim() || !metrics || !food) return
    const myFoods = recentFoods(food, 50).map((f) => ({ name: f.name, serving: 'your usual', calories: f.calories, protein: f.protein }))
    setPreview(parseLog(t, { metrics, myFoods }).map((i) => ({ ...i, on: i.kind !== 'unknown' })))
  }
  async function mic() {
    if (listening) {
      const said = await listening.stop()
      setListening(null); setHeard('')
      if (said) { setText(said); read(said) }
      return
    }
    setHeard('')
    setListening(listen((final, interim) => setHeard(`${final} ${interim}`.trim()), (msg) => { showToast(msg, { ms: 9000 }); setListening(null) }))
  }
  async function save() {
    if (!preview) return
    const now = new Date()
    const { saved, undo } = await saveIntents(preview.filter((i) => i.on), toLocalDate(now), now)
    showToast(saved ? `Saved ${saved} ${saved === 1 ? 'thing' : 'things'}.` : 'Nothing to save.', saved ? { actionLabel: 'Undo', onAction: () => void undo() } : {})
    setPreview(null); setText('')
  }
  const setFood = (i: number, j: number, field: 'calories' | 'protein', v: string) => setPreview((p) => p && p.map((x, k) => (k === i && x.kind === 'food' ? { ...x, items: x.items.map((f, m) => (m === j ? { ...f, [field]: v === '' ? null : Number(v) } : f)) } : x)))

  return (
    <section className="quicklog glass" aria-label="Log anything">
      <form onSubmit={(e) => { e.preventDefault(); read(text) }} className="qlrow">
        <label className="sr-only" htmlFor="quicklog">Log anything</label>
        <input id="quicklog" ref={input} value={listening ? heard : text} placeholder="Log anything: “ate 2 eggs and toast”, “spent 12 on lunch”, “bench 185 for 8”…" onChange={(e) => { setText(e.target.value); setPreview(null) }} readOnly={!!listening} />
        {speechSupported() && <button type="button" className={`btn ghost mic${listening ? ' on' : ''}`} aria-pressed={!!listening} aria-label={listening ? 'Stop listening' : 'Say it'} onClick={() => void mic()}><Icon name={listening ? 'stop' : 'mic'} /></button>}
        <button className="btn" type="submit">Log</button>
      </form>
      {listening && <p className="sub" role="status">Listening… tap ■ when you are done.</p>}
      {preview && (
        <div className="qlpreview" role="group" aria-label="Check before saving">
          {preview.map((p, i) => (
            <div key={i} className={`qlitem${p.on ? '' : ' off'}`}>
              <label><input type="checkbox" checked={p.on} onChange={() => setPreview((xs) => xs && xs.map((x, k) => (k === i ? { ...x, on: !x.on } : x)))} /> {describe(p)}</label>
              {p.kind === 'unknown' && <p className="sub">Tick it to keep it in your School inbox, or reword it.</p>}
              {p.kind === 'food' && p.items.some((f) => !f.known) && p.items.map((f, j) => !f.known && (
                <div key={j} className="inline">
                  <label>{f.name} calories<input inputMode="numeric" value={f.calories ?? ''} onChange={(e) => setFood(i, j, 'calories', e.target.value)} /></label>
                  <label>Protein (g)<input inputMode="decimal" value={f.protein ?? ''} onChange={(e) => setFood(i, j, 'protein', e.target.value)} /></label>
                </div>
              ))}
            </div>
          ))}
          <div className="actions">
            <button className="btn" type="button" onClick={() => void save()}>Save {preview.filter((p) => p.on).length === 1 ? 'it' : 'all'}</button>
            <button className="btn ghost" type="button" onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  )
}
