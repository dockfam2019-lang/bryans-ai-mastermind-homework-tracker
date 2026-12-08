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
  const rows: { href: string; label: string; value: string; done?: boolean }[] = [
    { href: '#/life/trackers', label: 'Trackers', value: active.length ? `${met.length} of ${active.length} goals met${active.length > met.length ? ` · next: ${active.find((m) => !met.includes(m))!.name}` : ''}` : 'Add water, steps, scripture study…', done: active.length > 0 && met.length === active.length },
    { href: '#/life/journal', label: 'Journal', value: written ? `Written today${jStreak > 1 ? ` · ${jStreak} days in a row` : ''}` : jStreak ? `Not yet today · ${jStreak}-day streak to keep` : 'A few lines about today', done: written },
    { href: '#/life/goals', label: 'Goal', value: goal ? `${goal.title} · ${Math.round(goalProgress(goal) * 100)}%` : 'Set a goal and break it into steps' },
    { href: '#/life/goals', label: 'Next up', value: next ? `${next.event.title}${next.age ? ` turns ${next.age}` : ''} · ${countdownLabel(next.days).toLowerCase()}` : 'Count down to a trip, game or birthday' },
  ]
  return (
    <section className="tile glass glance" aria-label="Life at a glance" style={{ marginBottom: 12 }}>
      <h2>Today in life</h2>
      <ul className="list">
        {rows.map((r) => (
          <li key={r.label}><a href={r.href} className="glancerow"><span className="mono">{r.label}</span><span className="title">{r.value}</span><span aria-hidden="true">{r.done ? '✓' : '›'}</span>{r.done && <span className="sr-only">done</span>}</a></li>
        ))}
      </ul>
    </section>
  )
}
