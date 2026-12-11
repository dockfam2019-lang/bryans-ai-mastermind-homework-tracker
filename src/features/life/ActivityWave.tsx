import { useId } from 'react'
import { MONTH_SHORT, fromLocalDate } from '../../domain/dates'
import type { HeatCell } from '../../domain/hobbies'
import { smoothPath, type Pt } from '../../ui/chart'

const W = 1000
const H = 200
const PAD = 14

/**
 * Activity as a glowing wave: one capsule per week (stacked from that week's active days), a smooth
 * curve over the weekly totals, a marker on the best week, and a row of stats underneath.
 */
export function ActivityWave({ cells, today, label, color = 'var(--accent)', compact = false }: { cells: HeatCell[]; today: string; label: string; color?: string; compact?: boolean }) {
  const gid = useId()
  const weeks: HeatCell[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  const totals = weeks.map((w) => w.reduce((s, c) => s + c.minutes, 0))
  const max = Math.max(30, ...totals)
  const n = weeks.length
  const slot = W / n
  const barW = Math.max(4, Math.min(26, slot * 0.56))
  const y = (m: number) => H - PAD - (m / max) * (H - PAD * 2)
  const pts: Pt[] = totals.map((t, i) => [slot * i + slot / 2, y(t)])
  const line = smoothPath(pts)
  const best = totals.indexOf(Math.max(...totals))
  const thisWeek = weeks.findIndex((w) => w.some((c) => c.date === today))

  const past = cells.filter((c) => c.date <= today)
  const activeDays = past.filter((c) => c.count > 0).length
  let run = 0, longest = 0
  for (const c of past) { run = c.count > 0 ? run + 1 : 0; longest = Math.max(longest, run) }
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)
  const firstMonth = (i: number) => { const d = fromLocalDate(weeks[i][0].date); return d.getDate() <= 7 }

  return (
    <div className={`wave${compact ? ' compact' : ''}`} style={{ ['--w' as string]: color }}>
      <svg viewBox={`0 0 ${W} ${H + (compact ? 0 : 22)}`} role="img" aria-label={`${label}: ${activeDays} active days`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${gid}a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--w)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--w)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${gid}b`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--w)" />
            <stop offset="1" stopColor="var(--w)" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        {weeks.map((w, i) => {
          const x = slot * i + slot / 2 - barW / 2
          let top = H - PAD
          const future = w[0].date > today
          return (
            <g key={w[0].date} className={`wk${i === thisWeek ? ' now' : ''}${future ? ' future' : ''}`}>
              <rect x={x} y={PAD} width={barW} height={H - PAD * 2} rx={barW / 2} className="wk-track" />
              {w.filter((c) => c.minutes > 0).map((c) => {
                const h = (c.minutes / max) * (H - PAD * 2)
                top -= h
                return <rect key={c.date} x={x} y={top} width={barW} height={Math.max(2, h - 1.5)} rx={Math.min(barW / 2, 5)} fill={`url(#${gid}b)`} className="wk-day"><title>{`${c.date}: ${c.count} ${c.count === 1 ? 'session' : 'sessions'}, ${c.minutes} min`}</title></rect>
              })}
              {!compact && firstMonth(i) && <text x={slot * i + slot / 2} y={H + 18} textAnchor="middle">{MONTH_SHORT[fromLocalDate(w[0].date).getMonth()].toUpperCase()}</text>}
            </g>
          )
        })}
        {line && <path d={`${line} L${pts[n - 1][0]} ${H} L${pts[0][0]} ${H} Z`} fill={`url(#${gid}a)`} className="wave-area" />}
        {line && <path d={line} className="wave-line" />}
        {totals[best] > 0 && <circle cx={pts[best][0]} cy={pts[best][1]} r={compact ? 5 : 6} className="wave-peak" />}
      </svg>
      {!compact && (
        <dl className="wavestats">
          <div><dt>Active days</dt><dd>{activeDays}</dd></div>
          <div><dt>Best week</dt><dd>{hm(totals[best])}</dd></div>
          <div><dt>This week</dt><dd>{thisWeek >= 0 ? hm(totals[thisWeek]) : '–'}</dd></div>
          <div><dt>Longest run</dt><dd>{longest}<small> {longest === 1 ? 'day' : 'days'}</small></dd></div>
        </dl>
      )}
    </div>
  )
}
