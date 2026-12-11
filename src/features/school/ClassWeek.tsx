import { formatTime, weekday, DAY_SHORT } from '../../domain/dates'
import type { Assignment, Course } from '../../domain/types'
import { itemStatus } from '../../domain/status'

interface Slot { course: Course; start: string; end: string; room?: string }

/**
 * Your week as class tiles (one column per school day). Each tile shows how much open work that
 * class has, red when something is overdue. Tapping a tile filters the list below to that class.
 */
export function ClassWeek({ courses, assignments, now, today, selected, onSelect }: {
  courses: Course[]; assignments: Assignment[]; now: Date; today: string; selected: string; onSelect: (courseId: string) => void
}) {
  const byDay = new Map<number, Slot[]>()
  for (const course of courses) {
    for (const m of course.schedule.meetings) {
      for (const d of m.days) byDay.set(d, [...(byDay.get(d) ?? []), { course, start: m.start, end: m.end, room: m.room }])
    }
  }
  const days = [...byDay.keys()].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) // Monday first
  if (days.length === 0) return null

  const open = new Map<string, number>()
  const late = new Map<string, number>()
  for (const a of assignments) {
    if (a.status === 'done') continue
    open.set(a.courseId, (open.get(a.courseId) ?? 0) + 1)
    if (itemStatus(a, now) === 'overdue') late.set(a.courseId, (late.get(a.courseId) ?? 0) + 1)
  }
  const done = assignments.filter((a) => a.status === 'done').length
  const todayDow = weekday(today)

  return (
    <section className="classweek" aria-label="My week">
      <div className="classweek-head">
        <h2 className="mono">My week</h2>
        <span className="sub">{`${done} of ${assignments.length} done · tap a class to see its work`}</span>
      </div>
      <div className="classweek-grid" style={{ ['--cols' as string]: days.length }}>
        {days.map((d) => (
          <div key={d} className={`classweek-day${d === todayDow ? ' is-today' : ''}`}>
            <span className="mono">{DAY_SHORT[d]}{d === todayDow ? ' · today' : ''}</span>
            {byDay.get(d)!.sort((x, y) => x.start.localeCompare(y.start)).map((s) => {
              const n = open.get(s.course.id) ?? 0
              const o = late.get(s.course.id) ?? 0
              const pressed = selected === s.course.id
              return (
                <button
                  key={s.course.id + s.start} type="button" className="classtile" aria-pressed={pressed}
                  style={{ ['--c' as string]: s.course.color }}
                  onClick={() => onSelect(pressed ? '' : s.course.id)}
                  title={s.course.teacher ? `${s.course.name} with ${s.course.teacher}` : undefined}
                >
                  <small className="mono">{`${formatTime(s.start)}–${formatTime(s.end)}`}</small>
                  <b>{s.course.name}</b>
                  {(s.room || s.course.teacher) && <small className="classtile-meta">{[s.room && (/^\d/.test(s.room) ? `Rm ${s.room}` : s.room), s.course.teacher].filter(Boolean).join(' · ')}</small>}
                  {n > 0 && <span className={`classtile-n${o ? ' late' : ''}`}>{n}<span className="sr-only">{` open${o ? `, ${o} overdue` : ''}`}</span></span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
