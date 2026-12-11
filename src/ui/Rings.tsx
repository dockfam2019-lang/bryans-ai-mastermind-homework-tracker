import { useCountUp } from './motion'

export interface RingDatum { key: string; value: number | null; color: string }

/** Rings inside rings (outer first), each filling to its share. Values are 0..1; null draws an empty track. */
export function ConcentricRings({ rings, label, size = 132, children }: { rings: RingDatum[]; label: string; size?: number; children?: React.ReactNode }) {
  return (
    <div className="crings" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {rings.map((r, i) => <Ring key={r.key} r={44 - i * 13} value={r.value} color={r.color} />)}
      </svg>
      {children && <div className="gauge-mid">{children}</div>}
    </div>
  )
}

function Ring({ r, value, color }: { r: number; value: number | null; color: string }) {
  const shown = useCountUp(value ?? 0, 900)
  const c = 2 * Math.PI * r
  return (
    <g style={{ ['--g' as string]: color }}>
      <circle cx="50" cy="50" r={r} className="gauge-track" style={{ strokeWidth: 7 }} />
      {value !== null && <circle cx="50" cy="50" r={r} className="gauge-arc" style={{ strokeWidth: 7 }} stroke={color} strokeDasharray={`${Math.min(1, shown) * c} ${c}`} transform="rotate(-90 50 50)" />}
      {value !== null && shown > 0.02 && (
        <circle cx={50 + r * Math.sin(2 * Math.PI * Math.min(1, shown))} cy={50 - r * Math.cos(2 * Math.PI * Math.min(1, shown))} r="3.2" fill="var(--bg)" stroke={color} strokeWidth="2" />
      )}
    </g>
  )
}
