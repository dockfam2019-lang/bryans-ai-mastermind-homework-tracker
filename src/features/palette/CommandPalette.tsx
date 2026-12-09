import { useEffect, useMemo, useRef, useState } from 'react'
import { repo } from '../../data'
import { bucketize } from '../../domain/status'
import type { Assignment, Hobby, Settings } from '../../domain/types'
import { Modal } from '../../ui/Modal'
import { showToast } from '../../ui/toast'
import { openCheckIn } from '../checkin/actions'
import { startFocus } from '../focus/focusStore'
import { checkIn } from '../life/actions'

export const OPEN_PALETTE_EVENT = 'studyboard:palette'
export const openPalette = () => window.dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT))

export interface Command { id: string; label: string; hint?: string; keywords?: string; run: () => void | Promise<unknown> }

const go = (hash: string) => () => { window.location.hash = hash }

/**
 * Every word typed must appear somewhere in the label, hint or keywords. Labels that start with the
 * first word come first; otherwise the built-in order stands, so "Start focus" stays above "Mark done".
 */
export function filterCommands(all: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return all
  return all
    .map((c, i) => ({ c, i, hay: `${c.label} ${c.hint ?? ''} ${c.keywords ?? ''}`.toLowerCase(), starts: c.label.toLowerCase().startsWith(words[0]) }))
    .filter((x) => words.every((w) => x.hay.includes(w)))
    .sort((a, b) => Number(b.starts) - Number(a.starts) || a.i - b.i)
    .map((x) => x.c)
}

function buildCommands(assignments: Assignment[], hobbies: Hobby[], settings: Settings | undefined): Command[] {
  const { overdue, dueToday, upcoming } = bucketize(assignments, new Date())
  const open = [...overdue, ...dueToday, ...upcoming]
  const next = open[0]
  const cmds: Command[] = [
    { id: 'checkin', label: 'Check in for today', hint: 'about 30 seconds', keywords: 'log day evening mood attendance', run: openCheckIn },
    ...(next ? [{ id: 'focus-next', label: `Start focus: ${next.title}`, hint: 'next up, 25 minutes', keywords: 'pomodoro timer study', run: () => startFocus({ type: 'assignment', id: next.id, title: next.title }) }] : []),
    { id: 'speak', label: 'Speak an assignment', hint: 'voice', keywords: 'talk dictate microphone record homework project requirements', run: go('#/school/voice') },
    { id: 'new', label: 'New assignment', keywords: 'add homework task', run: () => { window.location.hash = '#/school'; setTimeout(() => window.dispatchEvent(new CustomEvent('studyboard:new-assignment')), 60) } },
    { id: 'gym', label: 'Log a workout', keywords: 'gym lift exercise sets', run: go('#/life/gym') },
    { id: 'sleep', label: "Log last night's sleep", keywords: 'bed wake rest', run: go('#/life/sleep') },
    { id: 'food', label: 'Log food', keywords: 'eat meal calories protein', run: go('#/life/food') },
    { id: 'money', label: 'Add spending or income', keywords: 'money budget spent paid expense savings subscriptions', run: go('#/life/money') },
    { id: 'trackers', label: 'Trackers', hint: 'water, steps, weight…', keywords: 'log count water steps weight screen time scripture', run: go('#/life/trackers') },
    { id: 'journal', label: 'Write in my journal', keywords: 'diary gratitude reflect', run: go('#/life/journal') },
    { id: 'goals', label: 'Goals and countdowns', keywords: 'goal bucket list countdown birthday trip', run: go('#/life/goals') },
    { id: 'academy', label: 'Academy leaderboard', keywords: 'rank friends class school', run: go('#/insights/academy') },
    { id: 'quicklog', label: 'Log anything', hint: 'type or say it', keywords: 'quick capture voice say type', run: () => { window.location.hash = '#/map'; setTimeout(() => window.dispatchEvent(new CustomEvent('studyboard:quicklog')), 80) } },
    { id: 'map', label: 'Open the Life map', keywords: 'graph obsidian overview everything', run: go('#/map') },
    { id: 'today', label: 'Go to Today', run: go('#/today') },
    { id: 'week', label: 'Go to Week', keywords: 'calendar plan', run: go('#/week') },
    { id: 'plan', label: 'Plan my week', keywords: 'study blocks schedule', run: go('#/week/plan') },
    { id: 'school', label: 'Go to School', keywords: 'assignments courses', run: go('#/school') },
    { id: 'grades', label: 'Grades', keywords: 'scores final', run: go('#/school/grades') },
    { id: 'cards', label: 'Review flashcards', keywords: 'cards study', run: go('#/school/cards') },
    { id: 'life', label: 'Go to Life', keywords: 'hobbies habits', run: go('#/life') },
    { id: 'insights', label: 'Go to Insights', keywords: 'charts balance mood', run: go('#/insights') },
    { id: 'settings', label: 'Settings', keywords: 'preferences backup reminders', run: go('#/settings') },
  ]
  if (settings) {
    const dark = settings.theme !== 'light'
    cmds.push({ id: 'theme', label: `Switch to ${dark ? 'light' : 'dark'} theme`, keywords: 'appearance mode', run: () => repo.settings.put({ ...settings, theme: dark ? 'light' : 'dark' }) })
  }
  for (const h of hobbies.filter((x) => !x.archived)) cmds.push({ id: `hobby:${h.id}`, label: `Check in: ${h.name}`, hint: 'hobby', run: () => checkIn(h) })
  for (const a of open.slice(0, 30)) {
    cmds.push({ id: `focus:${a.id}`, label: `Start focus: ${a.title}`, hint: 'assignment', keywords: 'pomodoro timer', run: () => startFocus({ type: 'assignment', id: a.id, title: a.title }) })
    cmds.push({ id: `done:${a.id}`, label: `Mark done: ${a.title}`, hint: 'assignment', keywords: 'finish complete', run: async () => {
      const before = a
      await repo.assignments.put({ ...a, status: 'done', progress: 1, completedAt: Date.now() })
      showToast(`Done: ${a.title}.`, { actionLabel: 'Undo', onAction: () => void repo.assignments.put(before) })
    } })
  }
  // the "next up" focus command already covers the first assignment
  return cmds.filter((c, i, all) => all.findIndex((x) => x.label === c.label) === i)
}

/** Quick actions: Ctrl+K or Cmd+K anywhere, or the button in the top bar. */
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(OPEN_PALETTE_EVENT, onOpen) }
  }, [])
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Quick actions">
      <Body onClose={() => setOpen(false)} />
    </Modal>
  )
}

function Body({ onClose }: { onClose: () => void }) {
  const [cmds, setCmds] = useState<Command[] | null>(null)
  // Enter pressed before the list has loaded runs as soon as it arrives
  const [pendingEnter, setPendingEnter] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    void Promise.all([repo.assignments.all(), repo.hobbies.all(), repo.settings.get('main')]).then(([a, h, s]) => setCmds(buildCommands(a, h, s)))
  }, [])
  const shown = useMemo(() => filterCommands(cmds ?? [], query).slice(0, 40), [cmds, query])
  const current = Math.min(active, Math.max(0, shown.length - 1))

  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [current])

  useEffect(() => {
    if (pendingEnter && cmds) { setPendingEnter(false); run(shown[0]) }
  })

  function run(c: Command | undefined) {
    if (!c) return
    onClose()
    void Promise.resolve(c.run()).catch(() => showToast('That did not work. Try again.'))
  }

  return (
    <div className="palette">
      <input
        autoFocus role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" aria-label="Type a command"
        aria-activedescendant={shown[current] ? `cmd-${shown[current].id}` : undefined}
        placeholder="Type to search: focus, check in, gym, grades…" value={query}
        onChange={(e) => { setQuery(e.target.value); setActive(0) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % Math.max(1, shown.length)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + shown.length) % Math.max(1, shown.length)) }
          else if (e.key === 'Enter') { e.preventDefault(); if (cmds) run(shown[current]); else setPendingEnter(true) }
        }}
      />
      <ul id="palette-list" role="listbox" aria-label="Commands" ref={listRef}>
        {cmds && shown.length === 0 && <li className="sub" role="presentation">Nothing matches.</li>}
        {shown.map((c, i) => (
          <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === current} onMouseEnter={() => setActive(i)} onClick={() => run(c)}>
            <span>{c.label}</span>{c.hint && <span className="sub">{c.hint}</span>}
          </li>
        ))}
      </ul>
      <p className="sub palette-keys">↑ ↓ to move · Enter to run · Esc to close</p>
    </div>
  )
}
