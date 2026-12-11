import { repo } from '../../data'
import { formatTime, relativeDay, relativeDayInline } from '../../domain/dates'
import { dayTotals, DEFAULT_CALORIES, DEFAULT_PROTEIN } from '../../domain/food'
import { DEFAULT_BUDGET_CENTS, formatMoneyShort, monthSummary } from '../../domain/money'
import { DEFAULT_GYM_PER_WEEK, gymHabit, hoursMinutes, latestFor, nextSleepGoal, splitLabel } from '../../domain/health'
import type { Settings } from '../../domain/types'
import { useLive } from '../../ui/hooks'

/** Life screen: Sleep, Gym, Food and Money at a glance, each opening its own page. */
export function HealthTiles({ settings, today, now }: { settings: Settings; today: string; now: Date }) {
  const gym = useLive(() => repo.gym.all())
  const sleep = useLive(() => repo.sleep.all())
  const courses = useLive(() => repo.courses.all())
  const pauses = useLive(() => repo.pauses.all())
  const food = useLive(() => repo.food.all())
  const money = useLive(() => repo.money.all())
  if (!gym || !sleep || !courses || !pauses || !food || !money) return null

  const night = latestFor(sleep, today)
  const goal = nextSleepGoal(now, today, courses, settings)
  const h = gymHabit(gym, pauses, today, settings.weekStart, settings.gymPerWeek ?? DEFAULT_GYM_PER_WEEK)
  const eaten = dayTotals(food, today)
  const proGoal = settings.proteinGoal ?? DEFAULT_PROTEIN
  const m = monthSummary(money, today, settings.monthlyBudgetCents ?? DEFAULT_BUDGET_CENTS)
  const last = [...gym].sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt)[0]

  return (
    <div className="bento" style={{ marginBottom: 12 }}>
      <section className="tile span-6 material mat-sleep" aria-label="Sleep">
        <div className="matpane">
          <h2>Sleep</h2>
          <div className="statline"><span className="wide stat">{night ? hoursMinutes(night.minutes) : '–'}</span><span className="mono">{night ? 'last night' : 'last night not logged'}</span></div>
          <p className="sub">Bed by {formatTime(goal.bedtime)} {relativeDay(goal.wakeDate, today) === 'Today' ? 'this morning' : 'tonight'}, wind down at {formatTime(goal.windDown)}.</p>
          <div className="actions"><a className="btn" href="#/life/sleep">{night ? 'Open sleep' : 'Log last night'}</a></div>
        </div>
      </section>
      <section className="tile span-6 material mat-gym" aria-label="Gym">
        <div className="matpane">
          <h2>Gym</h2>
          <div className="statline"><span className="wide stat">{h.week.value}<small> / {h.week.target}</small></span><span className="mono">this week · {h.streak.current} {h.streak.current === 1 ? 'week' : 'weeks'} in a row</span></div>
          <p className="sub">{last ? `Last: ${splitLabel(last)}, ${relativeDayInline(last.localDate, today)}.` : 'No workouts yet.'}</p>
          <div className="actions"><a className="btn" href="#/life/gym">Log a workout</a></div>
        </div>
      </section>
      <section className="tile span-6 material mat-food" aria-label="Food">
        <div className="matpane">
          <h2>Food</h2>
          <div className="statline"><span className="wide stat">{Math.round(eaten.protein)}<small className="u"> / {proGoal} g</small></span><span className="mono">protein today</span></div>
          <p className="sub">{eaten.count ? `${eaten.calories.toLocaleString('en-US')} of ${(settings.calorieGoal ?? DEFAULT_CALORIES).toLocaleString('en-US')} calories so far.` : 'Nothing logged yet today.'}</p>
          <div className="actions"><a className="btn" href="#/life/food">Log food</a></div>
        </div>
      </section>
      <section className="tile span-6 material mat-money" aria-label="Money">
        <div className="matpane">
          <h2>Money</h2>
          <div className="statline"><span className="wide stat">{formatMoneyShort(Math.abs(m.left))}</span><span className="mono">{m.left < 0 ? 'over budget this month' : 'left this month'}</span></div>
          <p className="sub">{m.spent ? `Spent ${formatMoneyShort(m.spent)} of ${formatMoneyShort(m.budget)}.` : `Budget ${formatMoneyShort(m.budget)}. Nothing spent yet this month.`}</p>
          <div className="actions"><a className="btn" href="#/life/money">Add spending</a></div>
        </div>
      </section>
    </div>
  )
}
