import { useEffect, useMemo, useState } from 'react'

// Thick palette-knife paint, drawn as SVG: every swath is a raised shape whose edges are bevelled and
// whose surface is combed with fine grooves running along the stroke, lit from the top left. Rendered once
// per page and size (it sits in a fixed layer, so scrolling does not redraw it).

export interface SwathSpec { color: string; count: number; angle: number }

function rng(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 }
}

/** A knife swath: long and soft-edged, with a ragged trailing end and a rounded leading lip. */
function swathPath(r: () => number, w: number, h: number) {
  const pts: [number, number][] = []
  const steps = 10
  for (let i = 0; i <= steps; i++) pts.push([(w * i) / steps, (r() - 0.5) * h * 0.08])
  pts.push([w + h * 0.18, h * 0.2], [w + h * 0.26, h * 0.55], [w + h * 0.1, h * 0.92])
  for (let i = steps; i >= 0; i--) pts.push([(w * i) / steps, h + (r() - 0.5) * h * 0.08])
  for (let i = 1; i < 4; i++) pts.push([-h * (0.08 + r() * 0.22), h - (h * i) / 4])
  // smooth: quadratic curves through the midpoints
  const mid = (p: [number, number], q: [number, number]) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`
  let d = `M${mid(pts[pts.length - 1], pts[0])}`
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length]
    d += ` Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, q)}`
  }
  return d + ' Z'
}

export function PaintCanvas({ seed, layers, angle }: { seed: string; layers: SwathSpec[]; angle: number }) {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    let t = 0
    const onResize = () => { clearTimeout(t); t = window.setTimeout(() => setSize({ w: window.innerWidth, h: window.innerHeight }), 250) }
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); clearTimeout(t) }
  }, [])
  const { w, h } = size
  const swaths = useMemo(() => {
    const r = rng(`${seed}:${Math.round(w / 200)}:${Math.round(h / 200)}`)
    const out: { d: string; x: number; y: number; a: number; color: string; shade: number; big: boolean }[] = []
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const big = layer.count <= 3
        const sw = big ? Math.max(w, h) * (0.45 + r() * 0.35) : 260 + r() * Math.max(w, h) * 0.38
        const sh = big ? Math.max(w, h) * (0.22 + r() * 0.16) : 70 + r() * 150
        out.push({
          d: swathPath(r, sw, sh),
          x: r() * w * 1.2 - w * 0.2, y: r() * h * 1.1 - h * 0.1,
          a: angle + layer.angle + (r() - 0.5) * (big ? 16 : 30),
          color: layer.color, shade: (r() - 0.5) * 10, big,
        })
      }
    }
    return out
  }, [seed, layers, angle, w, h])

  return (
    <svg className="paintcanvas" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        {/* the base coat: grooves only, no edges */}
        <filter id="pc-base" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.003 0.03" numOctaves={4} seed={3} result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="hgt" />
          <feDiffuseLighting in="hgt" surfaceScale={1.6} lightingColor="#fff" result="lit"><feDistantLight azimuth={235} elevation={55} /></feDiffuseLighting>
          <feComposite in="lit" in2="SourceGraphic" operator="arithmetic" k1={1.22} k2={0} k3={0} k4={0} />
        </filter>
        {/* a swath: bevelled rim from the blurred outline plus combed grooves, with a little gloss */}
        <filter id="pc-swath" x="-10%" y="-25%" width="120%" height="150%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation="7" result="rim" />
          <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.045" numOctaves={3} seed={7} result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="grooves" />
          <feComposite in="rim" in2="grooves" operator="arithmetic" k1={0} k2={0.62} k3={0.38} k4={0} result="hgt" />
          <feDiffuseLighting in="hgt" surfaceScale={4.5} lightingColor="#fff" result="lit"><feDistantLight azimuth={235} elevation={42} /></feDiffuseLighting>
          <feSpecularLighting in="hgt" surfaceScale={4.5} specularConstant={0.5} specularExponent={22} lightingColor="#fff" result="spec"><feDistantLight azimuth={235} elevation={42} /></feSpecularLighting>
          <feComposite in="lit" in2="SourceGraphic" operator="arithmetic" k1={1.42} k2={0} k3={0} k4={0} result="shaded" />
          <feComposite in="spec" in2="SourceAlpha" operator="in" result="gloss" />
          <feComposite in="shaded" in2="gloss" operator="arithmetic" k1={0} k2={1} k3={0.35} k4={0} result="paint" />
          <feComposite in="paint" in2="SourceAlpha" operator="in" result="body" />
          {/* the swath stands up off the ground: a soft shadow on the lower right */}
          <feOffset in="SourceAlpha" dx="5" dy="7" result="off" />
          <feGaussianBlur in="off" stdDeviation="6" result="sb" />
          <feColorMatrix in="sb" type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.15  0 0 0 0 0.2  0 0 0 0.28 0" result="drop" />
          <feMerge><feMergeNode in="drop" /><feMergeNode in="body" /></feMerge>
        </filter>
      </defs>
      <rect width={w} height={h} style={{ fill: 'var(--ground)' }} filter="url(#pc-base)" />
      {swaths.map((s, i) => (
        <g key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.a})`}>
          <path d={s.d} filter="url(#pc-swath)" style={{ fill: `color-mix(in oklab, ${s.color}, ${s.shade > 0 ? 'white' : 'black'} ${Math.abs(s.shade).toFixed(1)}%)` }} />
        </g>
      ))}
    </svg>
  )
}
