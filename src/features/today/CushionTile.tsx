import { relativeDay, relativeDayInline } from '../../domain/dates'
import { windowLabel, type CapacityResult } from '../../domain/capacity'
import { hoursMinutes } from '../../domain/health'

const DOT = { green: 'var(--accent-3)', yellow: 'var(--accent)', red: 'var(--warm)' } as const
const WORD = { green: 'Fits', yellow: 'Tight', red: 'Over' } as const

/** Today: "Can I get it all done?" One line per upcoming deadline, and the exact day that does not fit. */
export function CushionTile({ result, today }: { result: CapacityResult; today: string }) {
  const { cushions, firstProblem } = result
  const shown = cushions.slice(0, 5)
  const p = firstProblem
  const headline = cushions.length === 0
    ? 'Nothing open in the next two weeks.'
    : p ? `Not enough time before ${relativeDayInline(p.dueDate, today)}.`
    : cushions.some((c) => c.status === 'yellow') ? 'It fits, but it is tight.'
    : 'Yes, with room to spare.'
  return (
    <section className="tile span-6" aria-label="Can I get it all done?">
      <h2>Can I get it all done?</h2>
      <h3>{headline}</h3>
      {p && <p className="sub">{p.titles.join(', ')} needs about {hoursMinutes(-p.cushion)} more than you have free {windowLabel(p.from, p.to, today)}. Start something now, ask for more time, or trim a hobby block.</p>}
      {shown.length > 0 && (
        <ul className="list cushions">
          {shown.map((c) => (
            <li key={c.dueDate}>
              <i className="dot big" style={{ background: DOT[c.status] }} aria-hidden="true" />
              <span className="title"><b>{relativeDay(c.dueDate, today)}</b><span className="sub">{c.titles.slice(0, 2).join(', ')}{c.titles.length > 2 ? ` +${c.titles.length - 2}` : ''}</span></span>
              <span className="sub right"><span className="sr-only">{WORD[c.status]}: </span>{hoursMinutes(c.needed)} of work · {c.cushion >= 0 ? `${hoursMinutes(c.cushion)} to spare` : `${hoursMinutes(-c.cushion)} short`}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="sub">Free time is your waking hours minus classes, getting ready, your usual gym and hobby time, and 2 hours for meals, travel and rest. <a href="#/week/plan">Plan it</a></p>
    </section>
  )
}
