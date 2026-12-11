// Tiny painted people, seen from high up, each with a long cast shadow (the same shapes, sheared onto the ground).
// Drawn on a 40x40 grid; the feet stand at y = 30.

export type Pose = 'walk' | 'backpack' | 'surf' | 'golf' | 'read' | 'ski' | 'run' | 'wave'

export interface FigureLook { pose: Pose; skin: string; shirt: string; shorts: string; prop: string; flip?: boolean }

// x' = x + (y - 30), y' = 30 - 0.45 (y - 30): everything above the feet falls down-left onto the ground
const SHADOW = 'matrix(1 0 1 -0.45 -30 43.5)'

function Body({ look, shadow }: { look: FigureLook; shadow?: boolean }) {
  const c = (color: string) => (shadow ? 'currentColor' : color)
  const { pose } = look
  const limb = { stroke: c(look.skin), strokeWidth: 1.5, strokeLinecap: 'round' as const, fill: 'none' }
  const leg = { stroke: c(look.shorts), strokeWidth: 1.9, strokeLinecap: 'round' as const }
  switch (pose) {
    case 'surf':
      return (
        <g>
          {!shadow && <ellipse cx="20" cy="30" rx="10" ry="2.3" transform="rotate(-18 20 30)" fill={look.prop} />}
          <line x1="17" y1="29.5" x2="18.6" y2="24.5" {...leg} /><line x1="23" y1="29" x2="21.4" y2="24.5" {...leg} />
          <rect x="18" y="19" width="4" height="6" rx="1.6" fill={c(look.shirt)} />
          <path d="M18 20.5 L13.5 23 M22 20.5 L26.5 18.5" {...limb} />
          <circle cx="20" cy="17.2" r="2" fill={c(look.skin)} />
        </g>
      )
    case 'golf':
      return (
        <g>
          <line x1="19" y1="30" x2="19.4" y2="24.5" {...leg} /><line x1="21.4" y1="30" x2="20.8" y2="24.5" {...leg} />
          <rect x="18.2" y="18.5" width="3.8" height="6.4" rx="1.5" fill={c(look.shirt)} />
          <path d="M18.6 20 L23.5 15.5 M21.6 20 L23.8 15.8" {...limb} />
          <line x1="23.6" y1="15.6" x2="29" y2="10" stroke={c('#d9dde0')} strokeWidth="0.8" strokeLinecap="round" />
          <circle cx="20.1" cy="16.6" r="1.9" fill={c(look.skin)} />
        </g>
      )
    case 'read':
      return (
        <g>
          {!shadow && <rect x="12" y="23" width="16" height="9" rx="1" fill={look.prop} transform="rotate(-8 20 27)" />}
          <path d="M18 28.5 L14.5 29.5 M22 28.5 L25.5 29.2" {...leg} />
          <rect x="17.8" y="22.5" width="4.4" height="6" rx="1.8" fill={c(look.shirt)} />
          <rect x="18.4" y="24.6" width="3.4" height="2.4" rx="0.4" fill={c('#ffffff')} />
          <circle cx="20" cy="20.6" r="2" fill={c(look.skin)} />
        </g>
      )
    case 'ski':
      return (
        <g>
          <line x1="15" y1="31" x2="23" y2="27" stroke={c(look.prop)} strokeWidth="1" strokeLinecap="round" />
          <line x1="17.5" y1="32" x2="25.5" y2="28" stroke={c(look.prop)} strokeWidth="1" strokeLinecap="round" />
          <line x1="19" y1="29.5" x2="19.6" y2="24.5" {...leg} /><line x1="21.4" y1="30" x2="21" y2="24.5" {...leg} />
          <rect x="18.2" y="18.6" width="4" height="6.4" rx="1.6" fill={c(look.shirt)} />
          <path d="M18.4 20.5 L15.5 25 M22 20.5 L25 25" {...limb} />
          <line x1="15.5" y1="25" x2="14.6" y2="30" stroke={c('#2a2f36')} strokeWidth="0.6" /><line x1="25" y1="25" x2="25.8" y2="30" stroke={c('#2a2f36')} strokeWidth="0.6" />
          <circle cx="20.2" cy="16.8" r="2" fill={c(look.shirt === '#ffffff' ? '#e4483c' : look.skin)} />
        </g>
      )
    case 'run':
      return (
        <g>
          <line x1="20" y1="24.5" x2="16.5" y2="29.5" {...leg} /><line x1="20.8" y1="24.5" x2="24" y2="28" {...leg} />
          <rect x="18.3" y="18.6" width="3.8" height="6.2" rx="1.5" fill={c(look.shirt)} transform="rotate(8 20 22)" />
          <path d="M18.6 20.4 L16 23.5 M22 20.2 L24.2 17.6" {...limb} />
          <circle cx="20.8" cy="16.6" r="1.9" fill={c(look.skin)} />
        </g>
      )
    case 'wave':
      return (
        <g>
          <line x1="19" y1="30" x2="19.4" y2="24.5" {...leg} /><line x1="21.4" y1="30" x2="20.9" y2="24.5" {...leg} />
          <rect x="18.1" y="18.6" width="4" height="6.4" rx="1.6" fill={c(look.shirt)} />
          <path d="M18.4 20.4 L16.6 24.6 M22 20 L24.4 14.6" {...limb} />
          <circle cx="20.1" cy="16.6" r="2" fill={c(look.skin)} />
        </g>
      )
    default: // walk, backpack
      return (
        <g>
          <line x1="19.2" y1="30" x2="19.6" y2="24.5" {...leg} /><line x1="21.6" y1="29.2" x2="20.8" y2="24.5" {...leg} />
          <rect x="18.1" y="18.6" width="4" height="6.4" rx="1.6" fill={c(look.shirt)} />
          {pose === 'backpack' && <rect x="18.6" y="19.4" width="3" height="4" rx="0.8" fill={c(look.prop)} />}
          <path d="M18.3 20.4 L17.4 25 M22 20.4 L23 24.6" {...limb} />
          <circle cx="20.1" cy="16.6" r="2" fill={c(look.skin)} />
        </g>
      )
  }
}

export function Figure({ look, size = 40 }: { look: FigureLook; size?: number }) {
  return (
    <svg className={`fig fig-${look.pose}`} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={look.flip ? { transform: 'scaleX(-1)' } : undefined}>
      <g transform={SHADOW} className="fig-shadow"><Body look={look} shadow /></g>
      {look.pose === 'surf' && <path d="M8 34 q3 -2 5 -1 M7 31.5 q2.5 -1.6 4.5 -0.8" stroke="#fff" strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.9" />}
      <Body look={look} />
    </svg>
  )
}
