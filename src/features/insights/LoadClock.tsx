import { DAY_SHORT, fromLocalDate } from '../../domain/dates'
import type { DayLoad } from '../../domain/load'

/**
 * The next weeks as a clock face: each day is a glowing spoke whose length is its work compared with the
 * study time set aside. Spokes past 100% turn warm. Today is the first spoke at the top.
 */
export function LoadClock({ load, today, capacity }: { load: DayLoad[]; today: string; capacity: (date: string) => number }) {
  const n = load.length
  const R0 = 46, R1 = 96
  const total = load.reduce((s, d) => s + d.minutes, 0)
  const over = load.filter((d) => d.minutes > capacity(d.date) * 1.1).length
  const hm = (m: number) => `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`
  return (
    <div className="loadclock">
      <svg viewBox="-110 -110 220 220" role="img" aria-label={`Work over the next ${n} days: about ${hm(total)} in all, ${over} ${over === 1 ? 'day' : 'days'} over your study time`}>
        <circle r={R0 - 6} className="lc-core" />
        {[0.5, 1].map((k) => <circle key={k} r={R0 + (R1 - R0) * k} className="lc-ring" />)}
        {load.map((d, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2
          const ratio = Math.min(1.25, d.minutes / Math.max(1, capacity(d.date)))
          const r = R0 + (R1 - R0) * Math.min(1, ratio) + (ratio > 1 ? 8 : 0)
          const cls = d.minutes === 0 ? 'none' : ratio > 1.1 ? 'over' : ratio > 0.6 ? 'busy' : 'light'
          const weekStart = fromLocalDate(d.date).getDay() === 1
          return (
            <g key={d.date}>
              {weekStart && <line x1={Math.cos(a) * (R0 - 4)} y1={Math.sin(a) * (R0 - 4)} x2={Math.cos(a) * (R1 + 10)} y2={Math.sin(a) * (R1 + 10)} className="lc-week" />}
              <line x1={Math.cos(a) * R0} y1={Math.sin(a) * R0} x2={Math.cos(a) * (d.minutes ? r : R0 + 2)} y2={Math.sin(a) * (d.minutes ? r : R0 + 2)} className={`lc-spoke ${cls}${d.date === today ? ' today' : ''}`} style={{ animationDelay: `${i * 18}ms` }}>
                <title>{`${DAY_SHORT[fromLocalDate(d.date).getDay()]} ${d.date}: ${Math.round(d.minutes)} min of ${capacity(d.date)}`}</title>
              </line>
            </g>
          )
        })}
        <text y="-4" className="lc-big">{hm(total)}</text>
        <text y="14" className="lc-small">{`NEXT ${n} DAYS`}</text>
      </svg>
      <ul className="lc-key" aria-hidden="true">
        <li><i className="light" />light</li><li><i className="busy" />busy</li><li><i className="over" />over your time</li>
      </ul>
    </div>
  )
}
