import { useState } from 'react'
import { Donut } from '../../ui/Donut'

const PALETTE = ['#ffb23e', '#6fb4ff', '#5fe1c2', '#ff8fb1', '#c9a7ff', '#ff9c7a', '#f3e27a', '#a7abb7']
import { repo } from '../../data'
import { addDays, relativeDay } from '../../domain/dates'
import { CATEGORIES, DEFAULT_BUDGET_CENTS, formatMoney, formatMoneyShort, monthLabel, monthSummary, newestFirst, parseCents, spendingByCategory } from '../../domain/money'
import type { MoneyEntry, MoneyKind, Settings } from '../../domain/types'
import { useLive } from '../../ui/hooks'
import { showToast } from '../../ui/toast'
import { SavingsTile, SubscriptionsTile } from './MoneyExtras'
import { MoneyImport } from './MoneyImport'

export function MoneyPage({ settings, today }: { settings: Settings; today: string }) {
  const money = useLive(() => repo.money.all())
  if (!money) return null
  const budget = settings.monthlyBudgetCents ?? DEFAULT_BUDGET_CENTS
  return (
    <>
      <div className="pagehead">
        <p className="mono"><a href="#/life">Life</a> · Money</p>
        <h1>Money</h1>
        <p>Log what you spend and what you earn, and see how much of this month’s budget is left. It all stays on this device.</p>
      </div>
      <div className="bento">
        <MonthTile money={money} today={today} budget={budget} settings={settings} />
        <AddMoney today={today} />
        <CategoryTile money={money} today={today} />
        <SavingsTile today={today} />
        <SubscriptionsTile today={today} />
        <RecentTile money={money} today={today} />
        <MoneyImport money={money} />
      </div>
    </>
  )
}

function MonthTile({ money, today, budget, settings }: { money: MoneyEntry[]; today: string; budget: number; settings: Settings }) {
  const s = monthSummary(money, today, budget)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(budget / 100))
  const spentShare = budget > 0 ? Math.min(1, s.spent / budget) : 0
  function saveBudget() {
    const cents = parseCents(draft)
    if (cents === null) { showToast('Enter a budget like 300 or 250.50.'); return }
    void repo.settings.put({ ...settings, monthlyBudgetCents: cents })
    setEditing(false)
  }
  const message = s.left < 0
    ? `${formatMoney(-s.left)} over this month’s budget.`
    : s.daysLeft === 1 ? `${formatMoney(s.left)} left for today, the last day of the month.`
      : `About ${formatMoneyShort(s.perDay)} a day for the next ${s.daysLeft} days keeps you on budget.`
  return (
    <section className="tile span-12" aria-label={`${monthLabel(s.month)} budget`}>
      <h2>{monthLabel(s.month)}</h2>
      <div className="statline">
        <span className="wide stat">{formatMoneyShort(Math.abs(s.left))}<small className="u">{s.left < 0 ? ' over' : ' left'}</small></span>
        <span className="mono">{`of ${formatMoneyShort(budget)} · spent ${formatMoneyShort(s.spent)}${s.income ? ` · earned ${formatMoneyShort(s.income)}` : ''}`}</span>
      </div>
      <div className="moneybar" role="img" aria-label={`Spent ${Math.round(spentShare * 100)}% of the budget, ${Math.round(s.monthShare * 100)}% of the month gone`}>
        <i className={s.pace === 'over' ? 'over' : ''} style={{ width: `${spentShare * 100}%` }} />
        <b style={{ left: `${s.monthShare * 100}%` }} title="Where you would be spending evenly" />
      </div>
      <p className="sub">{message} {s.pace === 'under' && s.left >= 0 ? 'You’re spending slower than the month is going.' : s.pace === 'over' && s.left >= 0 ? 'You’re spending faster than the month is going.' : ''}</p>
      {s.income > 0 && <p className="sub">{s.net >= 0 ? `You’ve kept ${formatMoney(s.net)} of what came in this month.` : `You’ve spent ${formatMoney(-s.net)} more than came in this month.`}</p>}
      {editing ? (
        <div className="inline">
          <label>Monthly budget ($)<input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <button className="btn" type="button" onClick={saveBudget}>Save</button>
          <button className="btn ghost" type="button" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      ) : (
        <button className="linkbtn" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => { setDraft(String(budget / 100)); setEditing(true) }}>Change budget</button>
      )}
    </section>
  )
}

function AddMoney({ today }: { today: string }) {
  const [kind, setKind] = useState<MoneyKind>('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(CATEGORIES.expense[0])
  const [note, setNote] = useState('')
  const [day, setDay] = useState<'today' | 'yesterday'>('today')

  function pickKind(k: MoneyKind) { setKind(k); setCategory(CATEGORIES[k][0]) }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const cents = parseCents(amount)
    if (cents === null) { showToast('Enter an amount like 12 or 4.50.'); return }
    const saved = await repo.money.put({ localDate: day === 'today' ? today : addDays(today, -1), kind, cents, category, note: note.trim().slice(0, 80) || undefined })
    showToast(`${kind === 'expense' ? 'Spent' : 'Got'} ${formatMoney(cents)} · ${category}.`, { actionLabel: 'Undo', onAction: () => void repo.money.remove(saved.id) })
    setAmount(''); setNote('')
  }

  return (
    <section className="tile span-7" aria-label="Add money">
      <h2>Add</h2>
      <form className="moneyform" onSubmit={save}>
        <div className="inline" style={{ alignItems: 'center' }}>
          <div className="seg" role="group" aria-label="Spent or got">
            <button type="button" aria-pressed={kind === 'expense'} onClick={() => pickKind('expense')}>Spent</button>
            <button type="button" aria-pressed={kind === 'income'} onClick={() => pickKind('income')}>Got</button>
          </div>
          <div className="seg" role="group" aria-label="Day">
            <button type="button" aria-pressed={day === 'today'} onClick={() => setDay('today')}>Today</button>
            <button type="button" aria-pressed={day === 'yesterday'} onClick={() => setDay('yesterday')}>Yesterday</button>
          </div>
        </div>
        <div className="respond" role="group" aria-label="Category">
          {CATEGORIES[kind].map((c) => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
        <div className="inline">
          <label>Amount ($)<input inputMode="decimal" placeholder="12.50" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label style={{ flex: 2 }}>Note (optional)<input value={note} maxLength={80} placeholder={kind === 'expense' ? 'Chipotle with friends' : 'Paycheck'} onChange={(e) => setNote(e.target.value)} /></label>
          <button className="btn" type="submit">Save</button>
        </div>
      </form>
    </section>
  )
}

function CategoryTile({ money, today }: { money: MoneyEntry[]; today: string }) {
  const rows = spendingByCategory(money, today)
  const max = rows[0]?.cents ?? 0
  return (
    <section className="tile span-5" aria-label="Where it went this month">
      <h2>Where it went</h2>
      {rows.length === 0 ? <p className="sub">Your spending by category shows up here this month.</p> : (
        <div className="donutrow">
          <Donut
            parts={rows.map((r, i) => ({ key: r.category, value: r.cents, color: PALETTE[i % PALETTE.length] }))}
            label={`Spending this month: ${rows.map((r) => `${r.category} ${formatMoney(r.cents)}`).join(', ')}`}
            center={<><b className="wide">{formatMoney(rows.reduce((s, r) => s + r.cents, 0)).replace(/\.00$/, '')}</b><small>spent</small></>}
          />
          <ul className="list">
            {rows.map((r, i) => (
              <li key={r.category}>
                <i className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />
                <span className="title"><b>{r.category}</b><span className="bar" style={{ marginTop: 6, display: 'block' }}><i style={{ width: `${(r.cents / max) * 100}%`, background: PALETTE[i % PALETTE.length] }} /></span></span>
                <span className="right">{formatMoney(r.cents)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function RecentTile({ money, today }: { money: MoneyEntry[]; today: string }) {
  const rows = newestFirst(money).slice(0, 12)
  if (rows.length === 0) return null
  async function remove(m: MoneyEntry) {
    await repo.money.remove(m.id)
    showToast('Deleted.', { actionLabel: 'Undo', onAction: () => void repo.money.put(m) })
  }
  return (
    <section className="tile span-12" aria-label="Recent">
      <h2>Recent</h2>
      <ul className="list">
        {rows.map((m) => (
          <li key={m.id}>
            <span className="title"><b>{m.note || m.category}</b><span className="sub">{relativeDay(m.localDate, today)}{m.note ? ` · ${m.category}` : ''}</span></span>
            <span className={`right money ${m.kind}`}>{m.kind === 'expense' ? '−' : '+'}{formatMoney(m.cents)}</span>
            <button className="icon-btn" type="button" aria-label={`Delete ${m.note || m.category}, ${formatMoney(m.cents)}`} onClick={() => void remove(m)}>×</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
