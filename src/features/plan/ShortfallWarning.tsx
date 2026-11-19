import { formatHM, formatTime, relativeDay } from '../../domain/dates'
import type { LivePlan } from '../../domain/livePlan'
import type { Assignment } from '../../domain/types'

/** "Sat 8am": the deadline, short. */
function dueLabel(a: Assignment, today: string): string {
  const day = relativeDay(a.dueDate, today)
  return `${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : day}${a.dueTime ? ` ${formatTime(a.dueTime).replace(' ', '')}` : ''}`
}

/** Names each item that cannot get all its time before it is due, so minutes are never dropped silently. */
export function ShortfallWarning({ shortfalls, assignments, today, perDay }: { shortfalls: LivePlan['shortfalls']; assignments: Assignment[]; today: string; perDay: number }) {
  const items = shortfalls.flatMap((s) => {
    const a = assignments.find((x) => x.id === s.assignmentId)
    return a ? [{ a, minutes: s.minutes }] : []
  })
  if (items.length === 0) return null
  return (
    <div className="warn" role="status" style={{ marginBottom: 16 }}>
      <ul className="plain">
        {items.map(({ a, minutes }) => (
          <li key={a.id}><b>{a.title}:</b> {formatHM(minutes)} won’t fit before {dueLabel(a, today)} in the {formatHM(perDay)} a day you set aside for study. Raise the daily study time below, or start now.</li>
        ))}
      </ul>
    </div>
  )
}
