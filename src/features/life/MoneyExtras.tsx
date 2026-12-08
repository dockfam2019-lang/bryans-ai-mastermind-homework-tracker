import { useState } from 'react'
import { repo } from '../../data'
import { chargesSoon, monthlyCost, nextCharge, savingsPlan } from '../../domain/goals'
import { formatMoney, formatMoneyShort, parseCents } from '../../domain/money'
import type { SavingsGoal, Subscription } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'

const shortDate = (d: string) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** Savings goals: a target, an optional date, and deposits along the way. */
export function SavingsTile({ today }: { today: string }) {
  const goals = useLive(() => repo.savings.all())
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [date, setDate] = useState('')
  if (!goals) return null
  async function add(e: React.FormEvent) {
    e.preventDefault()
    const cents = parseCents(target)
    if (!name.trim() || cents === null) { showToast('Add a name and a target like 500.'); return }
    await repo.savings.put({ name: name.trim().slice(0, 60), targetCents: cents, targetDate: date || undefined, deposits: [] })
    setName(''); setTarget(''); setDate('')
  }
  return (
    <section className="tile span-7" aria-label="Savings goals">
      <h2>Savings goals</h2>
      {goals.length === 0 && <p className="sub">Saving for a car, a mission, a trip? Set a target and add to it as you go.</p>}
      {goals.map((g) => <SavingsGoalRow key={g.id} goal={g} today={today} />)}
      <form className="inline" onSubmit={add}>
        <label style={{ flex: 2 }}>Saving for<input value={name} maxLength={60} placeholder="Car" onChange={(e) => setName(e.target.value)} /></label>
        <label>Target ($)<input inputMode="decimal" value={target} placeholder="2000" onChange={(e) => setTarget(e.target.value)} /></label>
        <label>By (optional)<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="btn" type="submit">Add</button>
      </form>
    </section>
  )
}

function SavingsGoalRow({ goal: g, today }: { goal: SavingsGoal; today: string }) {
  const [amount, setAmount] = useState('')
  const p = savingsPlan(g, today)
  async function deposit(sign: 1 | -1) {
    const cents = parseCents(amount)
    if (cents === null) { showToast('Enter an amount like 25.'); return }
    if (sign < 0 && cents > p.saved) { showToast('That is more than is saved.'); return }
    const before = g
    await repo.savings.put({ ...g, deposits: [...g.deposits, { localDate: today, cents: sign * cents }] })
    setAmount('')
    const reached = sign > 0 && p.saved + cents >= g.targetCents && p.saved < g.targetCents
    showToast(reached ? `You reached ${g.name}! 🎉` : `${sign > 0 ? 'Added' : 'Took out'} ${formatMoney(cents)}.`, { actionLabel: 'Undo', onAction: () => void repo.savings.put(before) })
  }
  async function remove() {
    await repo.savings.remove(g.id)
    showToast('Savings goal deleted.', { actionLabel: 'Undo', onAction: () => void repo.savings.put(g) })
  }
  return (
    <div className="saving">
      <div className="statline"><b>{g.name}</b><span className="mono">{formatMoneyShort(p.saved)} of {formatMoneyShort(g.targetCents)}{g.targetDate ? ` · by ${shortDate(g.targetDate)}` : ''}</span></div>
      <span className="bar thick teal"><i style={{ width: `${p.share * 100}%` }} /></span>
      <p className="sub">{p.left === 0 ? 'Reached!' : p.perWeek !== null ? (p.weeksLeft === 0 ? `The date has passed; ${formatMoney(p.left)} to go.` : `Put away about ${formatMoneyShort(p.perWeek)} a week for ${p.weeksLeft} ${p.weeksLeft === 1 ? 'week' : 'weeks'} to make it.`) : `${formatMoney(p.left)} to go.`}</p>
      <div className="inline">
        <label>Amount ($)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={`Amount for ${g.name}`} /></label>
        <button className="btn ghost" type="button" onClick={() => void deposit(1)}>Add</button>
        <button className="btn ghost" type="button" onClick={() => void deposit(-1)}>Take out</button>
        <button className="icon-btn" type="button" aria-label={`Delete ${g.name}`} onClick={() => void remove()}>×</button>
      </div>
    </div>
  )
}

/** Subscriptions: what they cost a month together, and what charges soon. */
export function SubscriptionsTile({ today }: { today: string }) {
  const subs = useLive(() => repo.subscriptions.all())
  const [name, setName] = useState('')
  const [cost, setCost] = useState('')
  const [cycle, setCycle] = useState<Subscription['cycle']>('monthly')
  const [date, setDate] = useState('')
  if (!subs) return null
  const soon = chargesSoon(subs, today, 7)
  async function add(e: React.FormEvent) {
    e.preventDefault()
    const cents = parseCents(cost)
    if (!name.trim() || cents === null || !date) { showToast('Add a name, a price and the next charge date.'); return }
    await repo.subscriptions.put({ name: name.trim().slice(0, 60), cents, cycle, nextDate: date })
    setName(''); setCost(''); setDate('')
  }
  async function remove(s: Subscription) {
    await repo.subscriptions.remove(s.id)
    showToast(`Removed ${s.name}.`, { actionLabel: 'Undo', onAction: () => void repo.subscriptions.put(s) })
  }
  const sorted = [...subs].sort((a, b) => nextCharge(a, today).localeCompare(nextCharge(b, today)))
  return (
    <section className="tile span-5" aria-label="Subscriptions">
      <h2>Subscriptions</h2>
      <div className="statline"><span className="wide stat">{formatMoneyShort(monthlyCost(subs))}</span><span className="mono">a month · {formatMoneyShort(monthlyCost(subs) * 12)} a year</span></div>
      {soon.length > 0 && <p className="sub">Charging this week: {soon.map((c) => `${c.sub.name} (${shortDate(c.date)})`).join(', ')}.</p>}
      <ul className="list">
        {sorted.map((s) => (
          <li key={s.id}>
            <span className="title"><b>{s.name}</b><span className="sub">next {shortDate(nextCharge(s, today))} · {s.cycle}</span></span>
            <span className="right">{formatMoney(s.cents)}</span>
            <button className="icon-btn" type="button" aria-label={`Remove ${s.name}`} onClick={() => void remove(s)}>×</button>
          </li>
        ))}
      </ul>
      <form className="inline" onSubmit={add}>
        <label style={{ flex: 2 }}>Name<input value={name} maxLength={60} placeholder="Spotify" onChange={(e) => setName(e.target.value)} /></label>
        <label>Price ($)<input inputMode="decimal" value={cost} placeholder="11.99" onChange={(e) => setCost(e.target.value)} /></label>
        <label>Every<select value={cycle} onChange={(e) => setCycle(e.target.value as Subscription['cycle'])}><option value="monthly">month</option><option value="yearly">year</option></select></label>
        <label>Next charge<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="btn" type="submit">Add</button>
      </form>
    </section>
  )
}
