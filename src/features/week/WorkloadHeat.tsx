import { addDays, DAY_SHORT, fromLocalDate } from '../../domain/dates'
import { hoursMinutes } from '../../domain/health'
import { loadByCourse } from '../../domain/load'
import type { Assignment, Course } from '../../domain/types'

const DAYS = 14

/** Classes down the side, the next two weeks across: each cell glows with how much work lands that day. */
export function WorkloadHeat({ assignments, courses, today }: { assignments: Assignment[]; courses: Course[]; today: string }) {
  const rows = loadByCourse(assignments, courses, today, DAYS)
  if (rows.every((r) => r.total === 0)) return null
  const max = Math.max(30, ...rows.flatMap((r) => r.days.map((d) => d.minutes)))
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(today, i))
  const perDay = dates.map((_, i) => rows.reduce((s, r) => s + r.days[i].minutes, 0))
  const busiest = perDay.indexOf(Math.max(...perDay))

  return (
    <section className="tile heatmap-tile" aria-label="Workload heat map">
      <div className="heathead">
        <h2>Workload · next 2 weeks</h2>
        <span className="sub">{`Busiest: ${DAY_SHORT[fromLocalDate(dates[busiest]).getDay()]} ${fromLocalDate(dates[busiest]).getDate()} · about ${hoursMinutes(Math.round(perDay[busiest]))}`}</span>
      </div>
      <div className="scroll-x" tabIndex={0} role="group" aria-label="Workload by class and day (scrolls sideways)">
        <table className="whm">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Class</span></th>
              {dates.map((d, i) => {
                const fd = fromLocalDate(d)
                return <th key={d} scope="col" className={i === 0 ? 'is-today' : fd.getDay() === 0 || fd.getDay() === 6 ? 'is-weekend' : ''}><span>{DAY_SHORT[fd.getDay()].slice(0, 2)}</span><b>{fd.getDate()}</b></th>
              })}
              <th scope="col" className="tot">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.course.id} style={{ ['--c' as string]: r.course.color }}>
                <th scope="row"><i className="dot" style={{ background: r.course.color }} />{r.course.name}</th>
                {r.days.map((d) => {
                  const level = d.minutes / max
                  return (
                    <td key={d.date} title={`${r.course.name}, ${d.date}: ${d.minutes ? `about ${hoursMinutes(Math.round(d.minutes))}` : 'nothing'}`}>
                      <i style={{ opacity: d.minutes ? 0.18 + level * 0.82 : undefined }} className={d.minutes ? 'on' : ''} />
                      <span className="sr-only">{d.minutes ? `${Math.round(d.minutes)} minutes` : 'none'}</span>
                    </td>
                  )
                })}
                <td className="tot mono">{r.total ? hoursMinutes(Math.round(r.total)) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
