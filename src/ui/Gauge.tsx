import { useId, type ReactNode } from 'react'
import { useCountUp } from './motion'

/** A glowing ring gauge: the arc fills toward the goal and turns warm when it goes past it. */
export function Gauge({ value, goal, color, label, children, size = 168 }: {
  value: number; goal: number; color: string; label: string; children: ReactNode; size?: number
}) {
  const id = useId()
  const shown = useCountUp(value)
  const r = 42
  const c = 2 * Math.PI * r
  const pct = goal > 0 ? Math.min(1, shown / goal) : 0
  const over = value > goal * 1.05
  return (
    <div className="gauge" style={{ ['--g' as string]: over ? 'var(--warm)' : color, width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--g)" stopOpacity="0.55" />
            <stop offset="1" stopColor="var(--g)" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} className="gauge-track" />
        <circle cx="50" cy="50" r={r} className="gauge-arc" stroke={`url(#${id})`} strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 50 50)" />
      </svg>
      <div className="gauge-mid">{children}</div>
    </div>
  )
}
