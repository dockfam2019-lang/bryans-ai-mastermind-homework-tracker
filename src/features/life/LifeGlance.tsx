import { repo } from '../../data'
import { countdownLabel, goalProgress, sortGoals, upcoming } from '../../domain/goals'
import { hasContent, journalStreak } from '../../domain/journal'
import { dayValue, goalMet } from '../../domain/metrics'
import { useLive } from '../../ui/hooks'

/** One line per part of life, so the Life page says how today is going before anything else. */
export function LifeGlance({ today }: { today: string }) {
  const metrics = useLive(() => repo.metrics.all())
  const logs = useLive(() => repo.metricLogs.all())
  const journal = useLive(() => repo.journal.all())
  const goals = useLive(() => repo.goals.all())
  const events = useLive(() => repo.events.all())
  if (!metrics || !logs || !journal || !goals || !events) return null
  const active = metrics.filter((m) => !m.archived && m.direction !== 'none' && m.goal !== undefined)
  const met = active.filter((m) => goalMet(m, dayValue(m, logs, today)))
  const written = journal.some((e) => e.localDate === today && hasContent(e))
  const jStreak = journalStreak(journal, today)
  const next = upcoming(events, today)[0]
  const goal = sortGoals(goals.filter((g) => !g.doneAt && g.area !== 'someday'))[0]
  const rows: { href: string; label: string; value: string; done?: boolean; pct?: number; c: string }[] = [
    { href: '#/life/trackers', label: 'Trackers', c: '#c9a7ff', pct: active.length ? met.length / active.length : undefined, value: active.length ? `${met.length} of ${active.length} goals met${active.length > met.length ? ` · next: ${active.find((m) => !met.includes(m))!.name}` : ''}` : 'Add water, steps, scripture study…', done: active.length > 0 && met.length === active.length },
    { href: '#/life/journal', label: 'Journal', c: '#ff8fb1', value: written ? `Written today${jStreak > 1 ? ` · ${jStreak} days in a row` : ''}` : jStreak ? `Not yet today · ${jStreak}-day streak to keep` : 'A few lines about today', done: written },
    { href: '#/life/goals', label: 'Goal', c: '#f3f1ec', pct: goal ? goalProgress(goal) : undefined, value: goal ? `${goal.title} · ${Math.round(goalProgress(goal) * 100)}%` : 'Set a goal and break it into steps' },
    { href: '#/life/goals', label: 'Next up', c: '#ffb23e', value: next ? `${next.event.title}${next.age ? ` turns ${next.age}` : ''} · ${countdownLabel(next.days).toLowerCase()}` : 'Count down to a trip, game or birthday' },
  ]
  return (
    <section className="glance" aria-label="Life at a glance">
      <h2 className="mono">Today in life</h2>
      <ul className="glancegrid">
        {rows.map((r) => (
          <li key={r.label}>
            <a href={r.href} className={`glancecard${r.done ? ' is-done' : ''}`} style={{ ['--c' as string]: r.c }}>
              <span className="mono">{r.label}{r.done && <span className="donetag"> ✓<span className="sr-only">done</span></span>}</span>
              <span className="title">{r.value}</span>
              {r.pct !== undefined && <span className="bar" aria-hidden="true"><i style={{ width: `${Math.round(r.pct * 100)}%`, background: 'var(--c)' }} /></span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
