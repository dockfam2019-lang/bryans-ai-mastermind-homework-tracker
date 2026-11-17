import type { Ring } from '../../domain/rings'

const COLOR: Record<Ring['id'], string> = { focus: 'var(--accent-2)', life: 'var(--accent)', rest: 'var(--accent-3)' }
const LINK: Record<Ring['id'], string> = { focus: '#/school', life: '#/life', rest: '#/life/sleep' }

/** Today: three rings that fill as the day goes. Nothing here ever counts down. */
export function RingsTile({ rings }: { rings: Ring[] }) {
  const size = 132
  const stroke = 12
  const closed = rings.filter((r) => r.closed).length
  return (
    <section className="tile span-6 rings-tile" aria-label="Today's rings">
      <h2>Today's rings</h2>
      <div className="rings">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={rings.map((r) => `${r.label} ${Math.round(r.progress * 100)}%`).join(', ')}>
          {rings.map((r, i) => {
            const radius = size / 2 - stroke / 2 - i * (stroke + 4)
            const c = 2 * Math.PI * radius
            return (
              <g key={r.id} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--fill-strong)" strokeWidth={stroke} />
                <circle className="ring-arc" cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={COLOR[r.id]} strokeWidth={stroke} strokeLinecap="round"
                  strokeDasharray={`${c * r.progress} ${c}`} opacity={r.progress === 0 ? 0 : 1} />
              </g>
            )
          })}
        </svg>
        <ul className="ring-legend">
          {rings.map((r) => (
            <li key={r.id}>
              <i className="dot" style={{ background: COLOR[r.id] }} />
              <a href={LINK[r.id]}><b>{r.label}</b></a>
              <span className="sub">{r.text}{r.closed ? ' ✓' : ''}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="sub">{closed === 3 ? 'All three closed. That is a full day.' : closed > 0 ? `${closed} of 3 closed so far.` : 'They fill as you go. Nothing is lost if they do not.'}</p>
    </section>
  )
}
