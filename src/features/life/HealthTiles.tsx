import { repo } from '../../data'
import { formatTime, relativeDay, relativeDayInline } from '../../domain/dates'
import { DEFAULT_GYM_PER_WEEK, gymHabit, hoursMinutes, latestFor, nextSleepGoal, splitLabel } from '../../domain/health'
import type { Settings } from '../../domain/types'
import { useLive } from '../../ui/hooks'

/** Life screen: Sleep and Gym at a glance, each opening its own page. */
export function HealthTiles({ settings, today, now }: { settings: Settings; today: string; now: Date }) {
  const gym = useLive(() => repo.gym.all())
  const sleep = useLive(() => repo.sleep.all())
  const courses = useLive(() => repo.courses.all())
  const pauses = useLive(() => repo.pauses.all())
  if (!gym || !sleep || !courses || !pauses) return null

  const night = latestFor(sleep, today)
  const goal = nextSleepGoal(now, today, courses, settings)
  const h = gymHabit(gym, pauses, today, settings.weekStart, settings.gymPerWeek ?? DEFAULT_GYM_PER_WEEK)
  const last = [...gym].sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt)[0]

  return (
    <div className="bento" style={{ marginBottom: 12 }}>
      <section className="tile span-6" aria-label="Sleep">
        <h2>Sleep</h2>
        <div className="statline"><span className="wide stat">{night ? hoursMinutes(night.minutes) : '–'}</span><span className="mono">{night ? 'last night' : 'last night not logged'}</span></div>
        <p className="sub">Bed by {formatTime(goal.bedtime)} {relativeDay(goal.wakeDate, today) === 'Today' ? 'this morning' : 'tonight'}, wind down at {formatTime(goal.windDown)}.</p>
        <div className="actions"><a className="btn" href="#/life/sleep">{night ? 'Open sleep' : 'Log last night'}</a></div>
      </section>
      <section className="tile span-6" aria-label="Gym">
        <h2>Gym</h2>
        <div className="statline"><span className="wide stat">{h.week.value}<small> / {h.week.target}</small></span><span className="mono">this week · {h.streak.current} {h.streak.current === 1 ? 'week' : 'weeks'} in a row</span></div>
        <p className="sub">{last ? `Last: ${splitLabel(last)}, ${relativeDayInline(last.localDate, today)}.` : 'No workouts yet.'}</p>
        <div className="actions"><a className="btn" href="#/life/gym">Log a workout</a></div>
      </section>
    </div>
  )
}
