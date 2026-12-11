import { useMemo } from 'react'
import { Figure, type FigureLook, type Pose } from './Figure'
import { PaintCanvas, type SwathSpec } from './PaintCanvas'

// The painted ground behind every page: thick paint (texture comes from CSS), a few raised slabs of a
// second color, and a scatter of tiny people suited to the place. Decorative; only shown in the Paint theme.

interface Place { angle: number; poses: Pose[]; props: string[]; slabs: { color: string; x: number; y: number; w: number; h: number; r: number }[]; count: number; drift?: boolean }

const PLACES: Record<string, Place> = {
  today: { angle: -28, poses: ['surf', 'surf', 'surf', 'wave'], props: ['#ffd23f', '#ffffff', '#ff6b4a', '#2f6fb8', '#ff8fb1'], count: 22, drift: true,
    slabs: [{ color: 'var(--ground-2)', x: 70, y: -10, w: 45, h: 60, r: -12 }] },
  map: { angle: -20, poses: ['surf', 'surf', 'wave'], props: ['#ffd23f', '#ffffff', '#ff6b4a'], count: 16, drift: true,
    slabs: [{ color: 'var(--ground-2)', x: -15, y: 55, w: 50, h: 60, r: 18 }] },
  week: { angle: -12, poses: ['walk', 'read', 'read', 'wave', 'run'], props: ['#ff6b4a', '#2f6fb8', '#ffd23f', '#5fc3a8', '#ffffff'], count: 20,
    slabs: [{ color: 'var(--ground-2)', x: 62, y: 40, w: 60, h: 70, r: -20 }] },
  school: { angle: 78, poses: ['backpack', 'backpack', 'walk', 'run', 'golf'], props: ['#e4483c', '#2f6fb8', '#ffd23f', '#1f2a33'], count: 22,
    slabs: [{ color: 'var(--ground-2)', x: 66, y: -12, w: 40, h: 75, r: 4 }, { color: 'var(--ground-3)', x: -12, y: 48, w: 26, h: 55, r: -4 }] },
  life: { angle: 72, poses: ['golf', 'golf', 'walk', 'run', 'read'], props: ['#ffffff', '#e4483c', '#ffd23f', '#2f6fb8'], count: 20,
    slabs: [{ color: 'var(--ground-2)', x: 70, y: -8, w: 40, h: 70, r: 3 }, { color: 'var(--ground-3)', x: -14, y: 50, w: 24, h: 60, r: -3 }] },
  insights: { angle: -35, poses: ['ski', 'ski', 'ski', 'walk'], props: ['#e4483c', '#2f6fb8', '#ffd23f', '#1f2a33'], count: 20,
    slabs: [{ color: 'var(--ground-2)', x: -10, y: 30, w: 50, h: 60, r: -25 }] },
  settings: { angle: -15, poses: ['read', 'walk', 'wave'], props: ['#ff6b4a', '#2f6fb8', '#5fc3a8'], count: 10, slabs: [] },
}

const SKIN = ['#f1c7a5', '#d9a27c', '#a86b47', '#6e4a33', '#e8b896']
const SHIRT = ['#e4483c', '#ffffff', '#1f2a33', '#ffd23f', '#2f6fb8', '#ff8a3d', '#5fc3a8', '#ff8fb1']
const HAIR = ['#1b1512', '#3b2516', '#6b4424', '#c9a063', '#2b2b2b', '#8a3b1d']
const SHORTS = ['#1f2a33', '#2f6fb8', '#e4483c', '#f2efe6', '#3a3f45', '#ff8a3d']

function rng(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 }
}

function layersFor(place: Place): SwathSpec[] {
  return [
    { color: 'var(--ground)', count: 16, angle: 0 },
    ...place.slabs.map((sl) => ({ color: sl.color, count: 1, angle: sl.r })),
  ]
}

export function PaintScene({ route }: { route: string }) {
  const place = PLACES[route] ?? PLACES.settings
  const people = useMemo(() => {
    const r = rng(route)
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
    return Array.from({ length: place.count }, (_, i) => {
      const look: FigureLook = { pose: pick(place.poses), skin: pick(SKIN), shirt: pick(SHIRT), hair: pick(HAIR), shorts: pick(SHORTS), prop: pick(place.props), flip: r() < 0.5 }
      // spread over a loose grid so nobody stacks on someone else
      const cols = 5
      const x = ((i % cols) + 0.15 + r() * 0.7) * (100 / cols)
      const y = (Math.floor(i / cols) + 0.1 + r() * 0.8) * (100 / Math.ceil(place.count / cols))
      return { look, x, y, size: 74 + Math.round(r() * 22), rot: Math.round((r() - 0.5) * 50), delay: -Math.round(r() * 40) }
    })
  }, [route, place])

  const layers = useMemo(() => layersFor(place), [place])
  return (
    <div className={`paintscene place-${route in PLACES ? route : 'settings'}`} aria-hidden="true">
      <PaintCanvas seed={route} angle={place.angle} layers={layers} />
      {people.map((p, i) => (
        <div key={i} className={`paint-person${place.drift && p.look.pose === 'surf' ? ' drifts' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%`, transform: `rotate(${p.rot}deg)`, animationDelay: `${p.delay}s` }}>
          <Figure look={p.look} size={p.size} />
        </div>
      ))}
    </div>
  )
}
