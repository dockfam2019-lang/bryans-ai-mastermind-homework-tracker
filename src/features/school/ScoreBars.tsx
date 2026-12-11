import { percent } from '../../domain/grades'
import type { Assignment, Course } from '../../domain/types'

const SLOTS = 6

/** Each class's last few scores side by side: one group per round of graded work, one glowing bar per class. */
export function ScoreBars({ courses, assignments }: { courses: Course[]; assignments: Assignment[] }) {
  const series = courses.map((c) => ({
    course: c,
    scores: assignments
      .filter((a) => a.courseId === c.id && a.score !== undefined && a.maxScore)
      .sort((x, y) => x.dueDate.localeCompare(y.dueDate))
      .slice(-SLOTS)
      .map((a) => ({ a, pct: percent(a.score!, a.maxScore!) ?? 0 })),
  })).filter((s) => s.scores.length > 0)
  if (series.length === 0) return null
  const groups = Math.max(...series.map((s) => s.scores.length))

  return (
    <section className="tile span-12 scorebars" aria-label="Scores by class">
      <div className="heathead">
        <h2>Scores by class · last {groups} graded</h2>
        <div className="legendrow">{series.map((s) => <span key={s.course.id}><i className="dot" style={{ background: s.course.color }} />{s.course.name}</span>)}</div>
      </div>
      <div className="sb-chart" role="img" aria-label={series.map((s) => `${s.course.name}: ${s.scores.map((x) => `${Math.round(x.pct)}%`).join(', ')}`).join('; ')}>
        <div className="sb-axis" aria-hidden="true">{[100, 75, 50, 25, 0].map((n) => <span key={n}>{n}%</span>)}</div>
        <div className="sb-groups">
          {Array.from({ length: groups }, (_, g) => (
            <div key={g} className="sb-group">
              <div className="sb-bars">
                {series.map((s) => {
                  // right-align so the newest scores of every class sit in the last group
                  const x = s.scores[g - (groups - s.scores.length)]
                  return <span key={s.course.id} className="sb-bar" title={x ? `${s.course.name}: ${x.a.title}, ${Math.round(x.pct)}%` : undefined}>
                    {x && <i style={{ height: `${Math.min(100, x.pct)}%`, ['--c' as string]: s.course.color, animationDelay: `${g * 60}ms` }} />}
                  </span>
                })}
              </div>
              <span className="mono">{g === groups - 1 ? 'Latest' : `${groups - g} ago`}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
