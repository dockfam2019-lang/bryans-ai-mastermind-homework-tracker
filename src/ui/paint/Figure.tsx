// Tiny painted people seen from high up, each with a long cast shadow (the same shapes, sheared onto the ground).
// Drawn on a 40x40 grid; the feet stand at y = 30.

export type Pose = 'walk' | 'backpack' | 'surf' | 'golf' | 'read' | 'ski' | 'run' | 'wave'

export interface FigureLook { pose: Pose; skin: string; hair: string; shirt: string; shorts: string; prop: string; flip?: boolean }

// x' = x + (y - 30), y' = 30 - 0.45 (y - 30): everything above the feet falls down-left onto the ground
const SHADOW = 'matrix(1 0 1 -0.45 -30 43.5)'

type Seg = [number, number, number, number]
interface Shape { legs: [Seg, Seg]; arms: [Seg, Seg]; hip: [number, number]; lean: number; head: [number, number] }

const SHAPES: Record<Pose, Shape> = {
  walk: { legs: [[19.3, 25, 18.6, 30], [20.8, 25, 21.8, 29.6]], arms: [[18.2, 20, 17.2, 24.4], [21.8, 20, 22.9, 24]], hip: [20, 24.6], lean: 0, head: [20, 16.8] },
  backpack: { legs: [[19.3, 25, 19, 30], [20.8, 25, 21.4, 29.8]], arms: [[18.2, 20, 17.6, 24.6], [21.8, 20, 22.6, 24.4]], hip: [20, 24.6], lean: 0, head: [20, 16.8] },
  surf: { legs: [[19, 25, 16.8, 29.6], [21, 25, 23.4, 29.2]], arms: [[18.2, 20.2, 13.8, 22.6], [21.8, 20.2, 26.2, 19.2]], hip: [20, 24.8], lean: -6, head: [20.4, 17.2] },
  golf: { legs: [[19.2, 25, 18.4, 30], [20.8, 25, 21.8, 30]], arms: [[18.4, 20.2, 21.4, 23.2], [21.6, 20.2, 21.8, 23.2]], hip: [20, 24.6], lean: 8, head: [19.6, 17] },
  read: { legs: [[19, 27.6, 15.6, 29.4], [21, 27.6, 24.6, 29]], arms: [[18.2, 23.4, 19, 26.4], [21.8, 23.4, 21, 26.4]], hip: [20, 27.6], lean: 0, head: [20, 20.4] },
  ski: { legs: [[19.2, 25, 18.8, 29.6], [20.8, 25, 21.4, 29.4]], arms: [[18.2, 20.4, 15.6, 24.6], [21.8, 20.4, 24.6, 24.4]], hip: [20, 24.8], lean: -10, head: [20.4, 17.2] },
  run: { legs: [[19.4, 25, 16.4, 29.2], [20.8, 25, 23.6, 27.6]], arms: [[18.4, 20.2, 16.2, 22.8], [21.8, 20.2, 23.6, 17.8]], hip: [20.2, 24.6], lean: 10, head: [20.8, 16.8] },
  wave: { legs: [[19.3, 25, 19, 30], [20.8, 25, 21.3, 30]], arms: [[18.2, 20, 17, 24.4], [21.8, 20, 24.2, 14.8]], hip: [20, 24.6], lean: 0, head: [20, 16.8] },
}

const line = ([x1, y1, x2, y2]: Seg) => `M${x1} ${y1} L${x2} ${y2}`

function Person({ look, shadow }: { look: FigureLook; shadow?: boolean }) {
  const s = SHAPES[look.pose]
  const c = (color: string) => (shadow ? 'currentColor' : color)
  const [hx, hy] = s.head
  const sit = look.pose === 'read'
  const top = sit ? 22 : 19.2
  const bottom = s.hip[1]
  const torso = `M${17.4} ${top + 0.6} Q20 ${top - 0.6} ${22.6} ${top + 0.6} L${22.1} ${bottom} Q20 ${bottom + 0.7} ${17.9} ${bottom} Z`
  return (
    <g>
      {/* props that lie under the person */}
      {look.pose === 'surf' && <path d="M8.6 33.6 C 12 29.6, 26 25.4, 31.6 25.8 C 30.2 28.2, 16 33.6, 8.6 33.6 Z" fill={c(look.prop)} />}
      {look.pose === 'surf' && !shadow && <path d="M10 32.6 C 16 30.4, 25 27.4, 30.4 26.4" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.5" fill="none" />}
      {look.pose === 'ski' && <g stroke={c(look.prop)} strokeWidth="0.9" strokeLinecap="round"><line x1="14.4" y1="31.6" x2="22.6" y2="27.4" /><line x1="16.8" y1="32.4" x2="25" y2="28.2" /></g>}
      {sit && <rect x="11.6" y="26.4" width="16.8" height="6.6" rx="0.8" fill={c(look.prop)} transform="rotate(-6 20 29.6)" />}
      {/* legs: shorts at the top, skin below, a dark shoe */}
      {s.legs.map((g, i) => (
        <g key={i}>
          <path d={line(g)} stroke={c(look.skin)} strokeWidth="1.55" strokeLinecap="round" />
          <path d={line([g[0], g[1], g[0] + (g[2] - g[0]) * 0.45, g[1] + (g[3] - g[1]) * 0.45])} stroke={c(look.shorts)} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx={g[2]} cy={g[3]} r="0.85" fill={c('#22262b')} />
        </g>
      ))}
      <g transform={`rotate(${s.lean} 20 ${bottom})`}>
        {look.pose === 'backpack' && <rect x="18.2" y={top + 0.2} width="3.6" height="4.6" rx="1.1" fill={c(look.prop)} />}
        <path d={torso} fill={c(look.shirt)} />
        {!shadow && <path d={torso} fill="url(#fig-shade)" />}
        {/* arms: a short sleeve, then skin */}
        {s.arms.map((g, i) => (
          <g key={i}>
            <path d={line(g)} stroke={c(look.skin)} strokeWidth="1.25" strokeLinecap="round" />
            <path d={line([g[0], g[1], g[0] + (g[2] - g[0]) * 0.3, g[1] + (g[3] - g[1]) * 0.3])} stroke={c(look.shirt)} strokeWidth="1.7" strokeLinecap="round" />
          </g>
        ))}
        {look.pose === 'golf' && <line x1="21.6" y1="23.2" x2="17.6" y2="30.4" stroke={c('#cfd4d8')} strokeWidth="0.55" strokeLinecap="round" />}
        {look.pose === 'ski' && <g stroke={c('#2a2f36')} strokeWidth="0.5"><line x1="15.6" y1="24.6" x2="14.2" y2="30.4" /><line x1="24.6" y1="24.4" x2="25.8" y2="30" /></g>}
        {/* head and hair */}
        <circle cx={hx} cy={hy} r="1.85" fill={c(look.skin)} />
        <path d={`M${hx - 1.9} ${hy + 0.1} A1.9 1.9 0 0 1 ${hx + 1.9} ${hy + 0.1} Q${hx} ${hy - 0.5} ${hx - 1.9} ${hy + 0.1} Z`} fill={c(look.hair)} />
        {look.pose === 'ski' && <path d={`M${hx - 1.95} ${hy + 0.2} A1.95 1.95 0 0 1 ${hx + 1.95} ${hy + 0.2} Z`} fill={c(look.shirt === '#e4483c' ? '#1f2a33' : '#e4483c')} />}
      </g>
    </g>
  )
}

export function Figure({ look, size = 40 }: { look: FigureLook; size?: number }) {
  return (
    <svg className={`fig fig-${look.pose}`} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={look.flip ? { transform: 'scaleX(-1)' } : undefined}>
      <defs>
        <linearGradient id="fig-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      <g transform={SHADOW} className="fig-shadow"><Person look={look} shadow /></g>
      {look.pose === 'surf' && (
        <g className="spray" fill="#fff">
          <ellipse cx="8.4" cy="34.2" rx="3.4" ry="1.5" opacity="0.85" />
          <ellipse cx="5.6" cy="35.4" rx="2.6" ry="1.1" opacity="0.6" />
          <ellipse cx="3.4" cy="36.4" rx="1.8" ry="0.8" opacity="0.4" />
          <path d="M6 32.4 q-2 -1.4 -3.6 -0.6 M7.4 36.4 q-2.2 1.2 -4 0.6" stroke="#fff" strokeWidth="0.6" fill="none" strokeLinecap="round" opacity="0.8" />
        </g>
      )}
      <Person look={look} />
    </svg>
  )
}
