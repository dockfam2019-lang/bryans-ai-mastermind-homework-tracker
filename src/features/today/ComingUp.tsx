import { addDays, DAY_SHORT, formatTime, fromLocalDate, MONTH_SHORT, relativeDay, toLocalDate } from '../../domain/dates'
import { countdownLabel, upcoming } from '../../domain/goals'
import type { Assignment, Course, LifeEvent } from '../../domain/types'
import { Icon } from '../../ui/icons'

interface Item { key: string; date: string; title: string; sub: string; color: string; href: string }

/** A small month calendar with dots on busy days, and the next few things coming up (work and life events). */
export function ComingUp({ today, assignments, courses, events }: { today: string; assignments: Assignment[]; courses: Course[]; events: LifeEvent[] }) {
  const t = fromLocalDate(today)
  const first = toLocalDate(new Date(t.getFullYear(), t.getMonth(), 1))
  const lead = fromLocalDate(first).getDay()
  const daysIn = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: daysIn }, (_, i) => addDays(first, i))]

  const open = assignments.filter((a) => a.status !== 'done')
  const color = (a: Assignment) => courses.find((c) => c.id === a.courseId)?.color ?? 'var(--accent)'
  const kind = (t: string) => t[0].toUpperCase() + t.slice(1)
  const big = open.filter((a) => a.dueDate >= today && (a.type === 'exam' || a.type === 'project' || a.type === 'quiz'))
  const life = upcoming(events, today).filter((u) => u.days <= 60)
  const items: Item[] = [
    ...big.map((a) => ({ key: a.id, date: a.dueDate, title: a.title, sub: `${relativeDay(a.dueDate, today)}${a.dueTime ? ` · ${formatTime(a.dueTime)}` : ''} · ${kind(a.type)}`, color: color(a), href: '#/school' })),
    ...life.map((u) => ({ key: u.event.id, date: u.date, title: `${u.event.title}${u.age ? ` turns ${u.age}` : ''}`, sub: `${countdownLabel(u.days)} · ${kind(u.event.kind)}`, color: 'var(--warm)', href: '#/life/goals' })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)

  const dueOn = new Map<string, string[]>()
  for (const a of open) dueOn.set(a.dueDate, [...(dueOn.get(a.dueDate) ?? []), color(a)])
  for (const u of life) dueOn.set(u.date, [...(dueOn.get(u.date) ?? []), 'var(--warm)'])

  return (
    <section className="tile span-6 comingup" aria-label="Coming up">
      <div className="cu-head"><h2>Coming up</h2><span className="mono">{`${MONTH_SHORT[t.getMonth()]} ${t.getFullYear()}`}</span></div>
      <div className="cu-body">
        <div className="minical" role="group" aria-label="This month">
          {DAY_SHORT.map((d) => <span key={d} className="mc-h" aria-hidden="true">{d[0]}</span>)}
          {cells.map((d, i) => d === null ? <span key={`x${i}`} /> : (
            <a key={d} href={`#/week`} className={`mc-d${d === today ? ' is-today' : ''}${d < today ? ' is-past' : ''}`} aria-label={`${fromLocalDate(d).getDate()} ${MONTH_SHORT[t.getMonth()]}${d === today ? ', today' : ''}${dueOn.has(d) ? `, ${dueOn.get(d)!.length} due` : ''}`}>
              {fromLocalDate(d).getDate()}
              {dueOn.has(d) && <span className="mc-dots" aria-hidden="true">{dueOn.get(d)!.slice(0, 3).map((c, j) => <i key={j} style={{ background: c }} />)}</span>}
            </a>
          ))}
        </div>
        <ul className="cu-list">
          {items.length === 0 ? <li className="sub">No exams, projects or events in the next two months.</li> : items.map((x) => (
            <li key={x.key}>
              <a href={x.href} style={{ ['--c' as string]: x.color }}>
                <span className="grow"><b>{x.title}</b><span className="sub">{x.sub}</span></span>
                <Icon name="chevron" size={16} />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
