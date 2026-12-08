import { useEffect, useRef, useState } from 'react'
import { repo } from '../../data'
import { relativeDay } from '../../domain/dates'
import { hasContent, journalStreak, memories, promptFor, wordCount, yearPixels } from '../../domain/journal'
import type { JournalEntry, MoodCheckin } from '../../domain/types'
import { useLive } from '../../ui/hooks'

const MOOD_WORDS = ['', 'Rough', 'Low', 'Okay', 'Good', 'Great']

export function JournalPage({ today }: { today: string }) {
  const entries = useLive(() => repo.journal.all())
  const moods = useLive(() => repo.moods.all())
  if (!entries || !moods) return null
  const streak = journalStreak(entries, today)
  const past = entries.filter((e) => e.localDate < today && hasContent(e)).sort((a, b) => b.localDate.localeCompare(a.localDate))
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Journal</p>
        <h1>Journal</h1>
        <p>{streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row. ` : ''}A few lines a day. Only you can see it: it never leaves this device.</p>
      </div>
      <div className="bento">
        <TodayPage key={today} entries={entries} today={today} />
        <Memories entries={entries} today={today} />
        <Pixels moods={moods} today={today} />
        {past.length > 0 && <PastEntries entries={past} today={today} />}
      </div>
    </>
  )
}

function TodayPage({ entries, today }: { entries: JournalEntry[]; today: string }) {
  const existing = entries.find((e) => e.localDate === today)
  const [text, setText] = useState(existing?.text ?? '')
  const [grat, setGrat] = useState<string[]>(() => [0, 1, 2].map((i) => existing?.gratitude[i] ?? ''))
  const [status, setStatus] = useState<'saved' | 'saving' | 'idle'>(existing ? 'saved' : 'idle')
  const id = useRef(existing?.id)
  const prompt = existing?.prompt ?? promptFor(today)

  // save a moment after typing stops, so nothing is ever lost
  useEffect(() => {
    if (!id.current && !text.trim() && !grat.some((g) => g.trim())) return
    setStatus('saving')
    const t = setTimeout(() => {
      void repo.journal.put({ id: id.current, localDate: today, text, gratitude: grat.map((g) => g.trim()).filter(Boolean), prompt }).then((s) => { id.current = s.id; setStatus('saved') })
    }, 600)
    return () => clearTimeout(t)
  }, [text, grat, today, prompt])

  return (
    <section className="tile span-7 journal" aria-label="Today’s page">
      <h2>Today · {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
      <p className="prompt">{prompt}</p>
      <label className="sr-only" htmlFor="journal-text">Today’s journal</label>
      <textarea id="journal-text" rows={8} value={text} placeholder="Write as much or as little as you want…" onChange={(e) => setText(e.target.value)} />
      <p className="mono">{wordCount(text)} words · {status === 'saving' ? 'saving…' : status === 'saved' ? 'saved' : 'starts saving when you type'}</p>
      <fieldset className="grat">
        <legend className="mono">Three good things</legend>
        {grat.map((g, i) => (
          <label key={i}><span className="sr-only">Good thing {i + 1}</span><input value={g} maxLength={140} placeholder={['Something that went well', 'Someone you are thankful for', 'Something small you enjoyed'][i]} onChange={(e) => setGrat((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))} /></label>
        ))}
      </fieldset>
    </section>
  )
}

function Memories({ entries, today }: { entries: JournalEntry[]; today: string }) {
  const list = memories(entries, today)
  return (
    <section className="tile span-5" aria-label="Memories">
      <h2>On this day</h2>
      {list.length === 0 ? <p className="sub">Keep writing: entries from a week, a month and a year ago come back here.</p> : list.map((m) => (
        <div key={m.entry.id} className="memory">
          <p className="mono">{m.label} · {m.entry.localDate}</p>
          {m.entry.text && <p>{m.entry.text.length > 280 ? `${m.entry.text.slice(0, 280)}…` : m.entry.text}</p>}
          {m.entry.gratitude.length > 0 && <p className="sub">Thankful for: {m.entry.gratitude.join(', ')}</p>}
        </div>
      ))}
    </section>
  )
}

function Pixels({ moods, today }: { moods: MoodCheckin[]; today: string }) {
  const year = Number(today.slice(0, 4))
  const px = yearPixels(moods, year)
  const logged = px.filter((p) => p.mood !== null)
  return (
    <section className="tile span-12" aria-label="Year in pixels">
      <h2>{year} in pixels</h2>
      <p className="sub">{logged.length === 0 ? 'Each day’s mood from your check-in fills one square.' : `${logged.length} days with a mood. Each square is a day; brighter is a better day.`}</p>
      <div className="pixels" role="img" aria-label={`Mood for each day of ${year}: ${[1, 2, 3, 4, 5].map((m) => `${logged.filter((p) => p.mood === m).length} ${MOOD_WORDS[m].toLowerCase()}`).join(', ')}`}>
        {px.map((p) => <i key={p.date} className={p.date > today ? 'future' : p.mood ? `m${p.mood}` : ''} title={`${p.date}: ${p.mood ? MOOD_WORDS[p.mood] : 'no mood logged'}`} />)}
      </div>
      <div className="pixelkey">{[1, 2, 3, 4, 5].map((m) => <span key={m}><i className={`m${m}`} />{MOOD_WORDS[m]}</span>)}</div>
    </section>
  )
}

function PastEntries({ entries, today }: { entries: JournalEntry[]; today: string }) {
  const [shown, setShown] = useState(5)
  return (
    <section className="tile span-12" aria-label="Past entries">
      <h2>Past entries</h2>
      {entries.slice(0, shown).map((e) => (
        <details key={e.id} className="entry">
          <summary><b>{relativeDay(e.localDate, today)}</b> <span className="sub">{e.text ? `${e.text.slice(0, 80)}${e.text.length > 80 ? '…' : ''}` : e.gratitude.join(', ')}</span></summary>
          {e.prompt && <p className="mono">{e.prompt}</p>}
          <p style={{ whiteSpace: 'pre-wrap' }}>{e.text}</p>
          {e.gratitude.length > 0 && <ul>{e.gratitude.map((g, i) => <li key={i}>{g}</li>)}</ul>}
        </details>
      ))}
      {entries.length > shown && <button className="linkbtn" type="button" onClick={() => setShown((n) => n + 10)}>Show more</button>}
    </section>
  )
}
