import { useState, type FormEvent } from 'react'
import { repo } from '../../data'
import { addDays, startOfWeek } from '../../domain/dates'
import type { Intention } from '../../domain/types'
import { showToast } from '../../ui/toast'

export const MAX_INTENTIONS = 3

/** Today: up to three things you mean to do this week. Unfinished ones can come along to the next week. */
export function IntentionsTile({ intentions, today, weekStart }: { intentions: Intention[]; today: string; weekStart: 0 | 1 }) {
  const week = startOfWeek(today, weekStart)
  const mine = intentions.filter((i) => i.week === week).sort((a, b) => a.createdAt - b.createdAt)
  const lastWeekOpen = intentions.filter((i) => i.week === addDays(week, -7) && !i.done)
  const [text, setText] = useState('')
  const done = mine.filter((i) => i.done).length

  async function add(e: FormEvent) {
    e.preventDefault()
    const t = text.trim()
    if (!t || mine.length >= MAX_INTENTIONS) return
    await repo.intentions.put({ week, text: t.slice(0, 80), done: false })
    setText('')
  }
  async function toggle(i: Intention) {
    await repo.intentions.put({ ...i, done: !i.done })
    if (!i.done && done + 1 === mine.length) showToast(mine.length === 1 ? 'Done. That was the one.' : `All ${mine.length} done this week.`)
  }
  async function remove(i: Intention) {
    await repo.intentions.remove(i.id)
    showToast('Removed.', { actionLabel: 'Undo', onAction: () => void repo.intentions.put(i) })
  }
  async function carryOver() {
    const room = MAX_INTENTIONS - mine.length
    for (const i of lastWeekOpen.slice(0, room)) await repo.intentions.put({ week, text: i.text, done: false })
  }

  return (
    <section className="tile span-6" aria-label="This week's intentions">
      <h2>This week, I want to…</h2>
      {mine.length > 0 && (
        <ul className="list">
          {mine.map((i) => (
            <li key={i.id} className={i.done ? 'is-done' : ''}>
              <button className="check" type="button" aria-pressed={i.done} aria-label={`${i.text} done`} onClick={() => toggle(i)} />
              <span className="title"><b>{i.text}</b></span>
              <button className="icon-btn" type="button" aria-label={`Remove ${i.text}`} onClick={() => remove(i)}>×</button>
            </li>
          ))}
        </ul>
      )}
      {mine.length < MAX_INTENTIONS && (
        <form className="inline" onSubmit={add}>
          <label className="sr-only" htmlFor="intention">New intention</label>
          <input id="intention" value={text} maxLength={80} placeholder={mine.length === 0 ? 'Finish the lab report early' : 'Another one (optional)'} onChange={(e) => setText(e.target.value)} />
          <button className="btn ghost" type="submit" disabled={!text.trim()}>Add</button>
        </form>
      )}
      {mine.length === 0 && lastWeekOpen.length > 0 && <p className="sub"><button className="linkbtn" type="button" onClick={carryOver}>Bring last week's unfinished {lastWeekOpen.length === 1 ? 'one' : 'ones'} along</button></p>}
      <p className="sub">{mine.length === 0 ? 'Up to three. Small and specific works best.' : `${done} of ${mine.length} done. A fresh list starts each week.`}</p>
    </section>
  )
}
