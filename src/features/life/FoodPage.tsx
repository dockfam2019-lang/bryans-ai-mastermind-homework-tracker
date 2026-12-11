import { useState } from 'react'
import { Gauge } from '../../ui/Gauge'
import { CountUp } from '../../ui/motion'
import { repo } from '../../data'
import { addDays, DAY_SHORT, fromLocalDate } from '../../domain/dates'
import { cleanFood, dayTotals, DEFAULT_CALORIES, DEFAULT_PROTEIN, lastSevenDays, mealForTime, MEALS, proteinStreak, recentFoods, share, type RecentFood } from '../../domain/food'
import type { FoodEntry, Meal, Settings } from '../../domain/types'
import { searchFoods } from '../../domain/foodDb'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })

export function FoodPage({ settings, today, now }: { settings: Settings; today: string; now: Date }) {
  const food = useLive(() => repo.food.all())
  if (!food) return null
  const calGoal = settings.calorieGoal ?? DEFAULT_CALORIES
  const proGoal = settings.proteinGoal ?? DEFAULT_PROTEIN
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Food</p>
        <h1>Food</h1>
        <p>Log what you eat and watch calories and protein against your goals. Foods you log once come back as one-tap buttons.</p>
      </div>
      <div className="bento">
        <TodayTile food={food} today={today} calGoal={calGoal} proGoal={proGoal} settings={settings} />
        <AddFood food={food} today={today} now={now} />
        <MealsTile food={food} today={today} />
        <WeekTile food={food} today={today} calGoal={calGoal} proGoal={proGoal} />
      </div>
    </>
  )
}

function TodayTile({ food, today, calGoal, proGoal, settings }: { food: FoodEntry[]; today: string; calGoal: number; proGoal: number; settings: Settings }) {
  const t = dayTotals(food, today)
  const streak = proteinStreak(food, today, proGoal)
  const [editing, setEditing] = useState(false)
  const set = (patch: Partial<Settings>) => void repo.settings.put({ ...settings, ...patch })
  const calLeft = calGoal - t.calories
  const proLeft = Math.max(0, proGoal - t.protein)
  return (
    <section className="tile span-12" aria-label="Today’s totals">
      <h2>Today</h2>
      <div className="gauges">
        <div className="gaugebox">
          <Gauge value={t.calories} goal={calGoal} color="var(--accent)" label={`${num(t.calories)} of ${num(calGoal)} calories`}>
            <b className="wide"><CountUp value={t.calories} format={num} /></b>
            <small>/ {num(calGoal)}</small>
          </Gauge>
          <span className="mono">Calories · {Math.round(share(t.calories, calGoal) * 100)}%</span>
        </div>
        <div className="gaugebox">
          <Gauge value={t.protein} goal={proGoal} color="var(--accent-3)" label={`${num(t.protein)} of ${num(proGoal)} grams of protein`}>
            <b className="wide"><CountUp value={t.protein} format={num} /></b>
            <small>/ {num(proGoal)} g</small>
          </Gauge>
          <span className="mono">Protein · {Math.round(share(t.protein, proGoal) * 100)}%</span>
        </div>
        <dl className="gaugefacts">
          <div><dt>{calLeft >= 0 ? 'Calories left' : 'Calories over'}</dt><dd className="wide"><CountUp value={Math.abs(calLeft)} format={num} /></dd></div>
          <div><dt>Protein to go</dt><dd className="wide"><CountUp value={proLeft} format={num} /><small> g</small></dd></div>
          <div><dt>Logged today</dt><dd className="wide">{t.count}<small>{t.count === 1 ? ' food' : ' foods'}</small></dd></div>
        </dl>
      </div>
      <p className="sub">
        {t.count === 0 ? 'Nothing logged yet today.' : proLeft === 0 ? 'Protein goal reached. ' : `${num(proLeft)} g of protein to go. `}
        {t.count > 0 && (calLeft >= 0 ? `${num(calLeft)} calories left.` : `${num(-calLeft)} calories over your goal.`)}
        {streak > 0 && ` ${streak} ${streak === 1 ? 'day' : 'days'} in a row at your protein goal.`}
      </p>
      {editing ? (
        <div className="inline">
          <label>Calorie goal<input type="number" min="800" max="6000" step="50" inputMode="numeric" defaultValue={calGoal} onChange={(e) => { const n = Number(e.target.value); if (n >= 800 && n <= 6000) set({ calorieGoal: Math.round(n) }) }} /></label>
          <label>Protein goal (g)<input type="number" min="20" max="400" inputMode="numeric" defaultValue={proGoal} onChange={(e) => { const n = Number(e.target.value); if (n >= 20 && n <= 400) set({ proteinGoal: Math.round(n) }) }} /></label>
          <button className="btn ghost" type="button" onClick={() => setEditing(false)}>Done</button>
        </div>
      ) : (
        <button className="linkbtn" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing(true)}>Change goals</button>
      )}
    </section>
  )
}

function AddFood({ food, today, now }: { food: FoodEntry[]; today: string; now: Date }) {
  const [day, setDay] = useState<'today' | 'yesterday'>('today')
  const [meal, setMeal] = useState<Meal>(() => mealForTime(now))
  const [name, setName] = useState('')
  const [calories, setCalories] = useState('')
  const [protein, setProtein] = useState('')
  const recent = recentFoods(food)
  const date = day === 'today' ? today : addDays(today, -1)
  const mine = recentFoods(food, 50).map((f) => ({ name: f.name, serving: 'your usual', calories: f.calories, protein: f.protein }))
  const matches = name.trim().length >= 2 && !recent.some((f) => f.name.toLowerCase() === name.trim().toLowerCase()) ? searchFoods(name, mine, 6) : []

  async function add(entry: { name: string; calories: number; protein: number }) {
    const saved = await repo.food.put({ localDate: date, meal, ...entry })
    showToast(`Logged ${saved.name}: ${num(saved.calories)} cal, ${num(saved.protein)} g protein.`, { actionLabel: 'Undo', onAction: () => void repo.food.remove(saved.id) })
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const clean = cleanFood({ name, calories, protein })
    if ('error' in clean) { showToast(clean.error); return }
    await add(clean)
    setName(''); setCalories(''); setProtein('')
  }
  function pickName(v: string) {
    setName(v)
    const known = recent.find((f) => f.name.toLowerCase() === v.trim().toLowerCase())
    if (known && !calories && !protein) { setCalories(String(known.calories)); setProtein(String(known.protein)) }
  }

  return (
    <section className="tile span-7" aria-label="Log food">
      <h2>Log food</h2>
      <div className="inline" style={{ alignItems: 'center' }}>
        <div className="respond" role="group" aria-label="Meal">
          {MEALS.map((m) => <button key={m.id} type="button" aria-pressed={meal === m.id} onClick={() => setMeal(m.id)}>{m.label}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Day">
          <button type="button" aria-pressed={day === 'today'} onClick={() => setDay('today')}>Today</button>
          <button type="button" aria-pressed={day === 'yesterday'} onClick={() => setDay('yesterday')}>Yesterday</button>
        </div>
      </div>
      {recent.length > 0 && (
        <div className="quickfoods" role="group" aria-label="Your foods, one tap to log">
          {recent.map((f: RecentFood) => (
            <button key={f.name} type="button" className="quickfood" onClick={() => void add({ name: f.name, calories: f.calories, protein: f.protein })}>
              <b>{f.name}</b><span>{num(f.calories)} cal · {num(f.protein)} g</span>
            </button>
          ))}
        </div>
      )}
      <form className="inline" onSubmit={save}>
        <label style={{ flex: 3 }}>Food<input value={name} autoComplete="off" placeholder="Chicken burrito" maxLength={60} onChange={(e) => pickName(e.target.value)} /></label>
        <label>Calories<input type="number" min="0" max="5000" inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} /></label>
        <label>Protein (g)<input type="number" min="0" max="500" step="any" inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} /></label>
        <button className="btn" type="submit">Add</button>
      </form>
      {matches.length > 0 && (
        <div className="quickfoods" role="group" aria-label="Matching foods">
          {matches.map((f) => (
            <button key={f.name} type="button" className="quickfood" onClick={() => { setName(f.name); setCalories(String(f.calories)); setProtein(String(f.protein)) }}>
              <b>{f.name}</b><span>{f.serving} · {num(f.calories)} cal · {num(f.protein)} g</span>
            </button>
          ))}
        </div>
      )}
      <p className="sub">Type a food to search about 100 common ones, or enter your own numbers. Built-in numbers are typical servings; change them to match yours.</p>
    </section>
  )
}

function MealsTile({ food, today }: { food: FoodEntry[]; today: string }) {
  const todays = food.filter((f) => f.localDate === today).sort((a, b) => a.createdAt - b.createdAt)
  async function remove(f: FoodEntry) {
    await repo.food.remove(f.id)
    showToast(`Removed ${f.name}.`, { actionLabel: 'Undo', onAction: () => void repo.food.put(f) })
  }
  return (
    <section className="tile span-5" aria-label="Eaten today">
      <h2>Eaten today</h2>
      {todays.length === 0 ? <p className="sub">Your meals show up here as you log them.</p> : MEALS.filter((m) => todays.some((f) => f.meal === m.id)).map((m) => {
        const items = todays.filter((f) => f.meal === m.id)
        const t = dayTotals(items, today)
        return (
          <div key={m.id}>
            <p className="mono" style={{ marginTop: 6 }}>{m.label} · {num(t.calories)} cal · {num(t.protein)} g</p>
            <ul className="list">
              {items.map((f) => (
                <li key={f.id}>
                  <span className="title"><b>{f.name}</b><span className="sub">{num(f.calories)} cal · {num(f.protein)} g protein</span></span>
                  <button className="icon-btn" type="button" aria-label={`Remove ${f.name}`} onClick={() => void remove(f)}>×</button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function WeekTile({ food, today, calGoal, proGoal }: { food: FoodEntry[]; today: string; calGoal: number; proGoal: number }) {
  const days = lastSevenDays(food, today)
  const logged = days.filter((d) => d.count > 0)
  const max = Math.max(proGoal, ...days.map((d) => d.protein))
  const avgCal = logged.length ? Math.round(logged.reduce((s, d) => s + d.calories, 0) / logged.length) : null
  const hit = days.filter((d) => d.protein >= proGoal).length
  return (
    <section className="tile span-12" aria-label="Last 7 days">
      <h2>Last 7 days</h2>
      <div className="statline">
        <span className="wide stat">{hit}<small className="u"> / 7</small></span>
        <span className="mono">{`days at your protein goal${avgCal !== null ? ` · about ${num(avgCal)} cal a day (goal ${num(calGoal)})` : ''}`}</span>
      </div>
      <div className="sleepbars" role="img" aria-label="Grams of protein for each of the last 7 days">
        {days.map((d) => (
          <div key={d.date} title={`${d.date}: ${num(d.protein)} g protein, ${num(d.calories)} cal`}>
            <span className="barval">{d.count ? `${num(Math.round(d.protein))}g` : ''}</span>
            <i className={d.count ? (d.protein >= proGoal ? 'on' : 'part') : 'none'} style={{ height: d.count ? `${Math.max(4, (d.protein / max) * 100)}%` : '4px' }} />
            <span className="mono">{DAY_SHORT[fromLocalDate(d.date).getDay()][0]}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
