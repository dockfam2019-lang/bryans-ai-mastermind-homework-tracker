/** A donut chart with a value in the middle. Segments are drawn as stroked arcs so they glow like the gauges. */
export function Donut({ parts, center, label, size = 150 }: {
  parts: { key: string; value: number; color: string }[]; center: React.ReactNode; label: string; size?: number
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  const r = 40
  const c = 2 * Math.PI * r
  const gap = parts.length > 1 ? 1.6 : 0
  let at = 0
  return (
    <div className="donut" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="gauge-track" />
        {parts.map((p) => {
          const len = (p.value / total) * c
          const seg = <circle key={p.key} cx="50" cy="50" r={r} className="donut-seg" stroke={p.color} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-at} transform="rotate(-90 50 50)" style={{ ['--glow' as string]: p.color }} />
          at += len
          return seg
        })}
      </svg>
      <div className="gauge-mid">{center}</div>
    </div>
  )
}
