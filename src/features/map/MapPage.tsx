import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../../ui/icons'
import { Starfield } from './Starfield'
import { repo } from '../../data'
import { toLocalDate } from '../../domain/dates'
import { AREA_META, buildLifeMap, neighbours, radius, seedPositions, settle, tick, type MapData, type MapLink, type MapNode } from '../../domain/lifemap'
import { useLive, useNow } from '../../ui/hooks'
import { InstallBanner } from '../../ui/InstallBanner'
import { QuickLog } from '../quicklog/QuickLog'

interface View { x: number; y: number; w: number; h: number }
const VIEW_KEY = 'studyboard-map-view'

function useMapData(): MapData | undefined {
  const now = useNow(60000)
  const today = toLocalDate(now)
  const settings = useLive(() => repo.settings.get('main'))
  const tables = useLive(async () => {
    const [assignments, courses, reading, hobbies, logs, sleep, gym, food, money, metrics, metricLogs, journal, goals, events, savings, subscriptions] = await Promise.all([
      repo.assignments.all(), repo.courses.all(), repo.readingItems.all(), repo.hobbies.all(), repo.logs.all(), repo.sleep.all(), repo.gym.all(),
      repo.food.all(), repo.money.all(), repo.metrics.all(), repo.metricLogs.all(), repo.journal.all(), repo.goals.all(), repo.events.all(),
      repo.savings.all(), repo.subscriptions.all(),
    ])
    return { assignments, courses, reading, hobbies, logs, sleep, gym, food, money, metrics, metricLogs, journal, goals, events, savings, subscriptions }
  })
  return settings && tables ? { today, settings, ...tables } : undefined
}

export function MapPage() {
  const data = useMapData()
  const [mode, setMode] = useState<'map' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'map' } catch { return 'map' } })
  const graph = useMemo(() => (data ? buildLifeMap(data) : null), [data])
  const pick = (m: 'map' | 'list') => { setMode(m); try { localStorage.setItem(VIEW_KEY, m) } catch { /* storage unavailable */ } }
  if (!graph) return null
  return (
    <div className="mapwrap">
      <div className="maphead">
        <div>
          <p className="mono">{greeting(data!.settings.name)}</p>
          <h1>Everything, connected</h1>
        </div>
        <div className="seg" role="group" aria-label="View">
          <button type="button" aria-pressed={mode === 'map'} onClick={() => pick('map')}>Map</button>
          <button type="button" aria-pressed={mode === 'list'} onClick={() => pick('list')}>List</button>
        </div>
      </div>
      <InstallBanner />
      <QuickLog />
      {mode === 'map' ? <Graph nodes={graph.nodes} links={graph.links} /> : <AreaList nodes={graph.nodes} links={graph.links} />}
    </div>
  )
}

/** The same map as cards, for small screens, screen readers and anyone who prefers it. */
function AreaList({ nodes, links }: { nodes: MapNode[]; links: MapLink[] }) {
  const areas = nodes.filter((n) => n.kind === 'area')
  return (
    <div className="bento">
      {areas.map((a) => {
        const kids = links.filter((l) => l.source === a.id && l.kind === 'child').map((l) => nodes.find((n) => n.id === l.target)!).filter(Boolean)
        return (
          <section key={a.id} className="tile span-4 areacard" aria-label={a.label} style={{ ['--c' as string]: a.color }}>
            <h2><span className="dot" style={{ background: a.color }} />{a.label}{a.done && <span className="donetag"> ✓ on track</span>}</h2>
            {a.lines.map((l) => <p key={l} className="sub">{l}</p>)}
            {kids.length > 0 && <div className="chips">{kids.slice(0, 8).map((k) => <a key={k.id} className="chip" href={k.href}>{k.label}</a>)}</div>}
            <div className="actions"><a className="btn" href={a.href}>Open {a.label}</a></div>
          </section>
        )
      })}
    </div>
  )
}

function Graph({ nodes: fresh, links }: { nodes: MapNode[]; links: MapLink[] }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const nodesRef = useRef<MapNode[]>([])
  const [, setFrame] = useState(0)
  const [view, setView] = useState<View>({ x: -400, y: -300, w: 800, h: 600 })
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const anim = useRef<{ alpha: number; raf: number }>({ alpha: 0, raf: 0 })
  const fitted = useRef(false)

  // keep positions when the data changes, place new nodes, and settle
  useEffect(() => {
    const old = new Map(nodesRef.current.map((n) => [n.id, n]))
    const next = fresh.map((n) => ({ ...n, ...(old.get(n.id) ? { x: old.get(n.id)!.x, y: old.get(n.id)!.y, vx: 0, vy: 0 } : {}) }))
    if (old.size === 0) { seedPositions(next); settle(next, links) } else { for (let i = 0; i < 80; i++) tick(next, links, 0.3) }
    nodesRef.current = next
    if (!fitted.current) { fitted.current = true; setView(fit(next)) }
    setFrame((f) => f + 1)
  }, [fresh, links])

  function kick(alpha = 0.6) {
    anim.current.alpha = Math.max(anim.current.alpha, alpha)
    if (anim.current.raf) return
    const step = () => {
      tick(nodesRef.current, links, anim.current.alpha)
      anim.current.alpha *= 0.94
      setFrame((f) => f + 1)
      anim.current.raf = anim.current.alpha > 0.02 ? requestAnimationFrame(step) : 0
    }
    anim.current.raf = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(anim.current.raf), [])

  // ---- pointer handling: drag a ball, drag the background to pan, pinch or wheel to zoom ----
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<{ id: string | null; startX: number; startY: number; moved: boolean; view: View; pinch?: number } | null>(null)
  const toMap = (cx: number, cy: number) => {
    const svg = svgRef.current!
    const r = svg.getBoundingClientRect()
    return { x: view.x + ((cx - r.left) / r.width) * view.w, y: view.y + ((cy - r.top) / r.height) * view.h }
  }
  function down(e: React.PointerEvent, id: string | null) {
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      drag.current = { id: null, startX: 0, startY: 0, moved: true, view, pinch: Math.hypot(a.x - b.x, a.y - b.y) }
      return
    }
    drag.current = { id, startX: e.clientX, startY: e.clientY, moved: false, view }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || !pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (d.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const scale = d.pinch / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      setView(zoomAt(d.view, scale, d.view.x + d.view.w / 2, d.view.y + d.view.h / 2))
      return
    }
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 4) d.moved = true
    if (!d.moved) return
    if (d.id) {
      const n = nodesRef.current.find((x) => x.id === d.id)
      if (!n) return
      const p = toMap(e.clientX, e.clientY)
      n.x = p.x; n.y = p.y; n.fixed = true
      kick(0.3)
    } else {
      const r = svgRef.current!.getBoundingClientRect()
      setView({ ...d.view, x: d.view.x - ((e.clientX - d.startX) / r.width) * d.view.w, y: d.view.y - ((e.clientY - d.startY) / r.height) * d.view.h })
    }
  }
  function up(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    const d = drag.current
    if (!d) return
    if (pointers.current.size > 0) return
    drag.current = null
    if (d.id) {
      const n = nodesRef.current.find((x) => x.id === d.id)
      if (n) n.fixed = n.kind === 'me' ? false : n.fixed && d.moved
      if (!d.moved) choose(d.id)
      kick(0.4)
    } else if (!d.moved && !d.pinch) setSelected(null)
  }
  function choose(id: string) {
    if (selected === id) { const n = nodesRef.current.find((x) => x.id === id); if (n) window.location.hash = n.href; return }
    setSelected(id)
  }
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = svg.getBoundingClientRect()
      setView((v) => zoomAt(v, Math.exp(e.deltaY * 0.0015), v.x + ((e.clientX - r.left) / r.width) * v.w, v.y + ((e.clientY - r.top) / r.height) * v.h))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  const nodes = nodesRef.current
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const focus = hover ?? selected
  const near = focus ? neighbours(focus, links) : null
  const q = query.trim().toLowerCase()
  const matches = q ? new Set(nodes.filter((n) => n.label.toLowerCase().includes(q)).map((n) => n.id)) : null
  const zoomedIn = view.w < 620
  const sel = selected ? byId.get(selected) : undefined
  const selKids = sel ? [...neighbours(sel.id, links)].filter((id) => id !== sel.id).map((id) => byId.get(id)!).filter(Boolean) : []

  function search(e: React.FormEvent) {
    e.preventDefault()
    const hit = nodes.find((n) => matches?.has(n.id))
    if (hit) { setSelected(hit.id); setView((v) => ({ ...v, x: hit.x - v.w / 2, y: hit.y - v.h / 2 })) }
  }

  return (
    <div className="graph">
      <Starfield />
      <form className="graphtools" onSubmit={search}>
        <label className="sr-only" htmlFor="map-search">Find on the map</label>
        <input id="map-search" type="search" placeholder="Find…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="btn ghost" aria-label="Zoom in" title="Zoom in" onClick={() => setView((v) => zoomAt(v, 0.8, v.x + v.w / 2, v.y + v.h / 2))}><Icon name="plus" /></button>
        <button type="button" className="btn ghost" aria-label="Zoom out" title="Zoom out" onClick={() => setView((v) => zoomAt(v, 1.25, v.x + v.w / 2, v.y + v.h / 2))}><Icon name="minus" /></button>
        <button type="button" className="btn ghost" aria-label="Fit" title="Fit everything in view" onClick={() => { setView(fit(nodes)) }}><Icon name="fit" /></button>
        <button type="button" className="btn ghost" onClick={() => { for (const n of nodes) n.fixed = false; seedPositions(nodes); settle(nodes, links); setView(fit(nodes)); setFrame((f) => f + 1) }}>Tidy</button>
      </form>
      <svg
        ref={svgRef} className="graphsvg" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet"
        onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        role="group" aria-label="Life map. Each ball is a part of your life; select one to see its summary."
      >
        <defs>
          <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7" /></filter>
          <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="rgba(255,255,255,0.06)" /></pattern>
        </defs>
        <rect x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#dots)" />
        <g>
          {links.map((l, i) => {
            const a = byId.get(l.source), b = byId.get(l.target)
            if (!a || !b) return null
            const lit = near ? near.has(l.source) && near.has(l.target) && (l.source === focus || l.target === focus) : false
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`edge ${l.kind}${lit ? ' lit' : ''}${near && !lit ? ' dim' : ''}`} />
          })}
        </g>
        <g>
          {nodes.map((n) => {
            const r = radius(n)
            const dim = (near && !near.has(n.id)) || (matches && !matches.has(n.id))
            const showLabel = n.kind !== 'item' || zoomedIn || near?.has(n.id) || matches?.has(n.id)
            return (
              <g
                key={n.id} transform={`translate(${n.x},${n.y})`} className={`node ${n.kind}${dim ? ' dim' : ''}${selected === n.id ? ' sel' : ''}`}
                tabIndex={0} role="button" aria-label={`${n.label}. ${n.lines.join('. ')}`}
                onPointerDown={(e) => down(e, n.id)} onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)}
                onDoubleClick={() => { window.location.hash = n.href }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(n.id) } }}
                onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
              >
                {n.kind !== 'item' && <circle r={r * 1.25} fill={n.color} opacity={0.18 + n.activity * 0.3} filter="url(#glow)" />}
                <circle r={r} fill={n.kind === 'me' ? '#f3f1ec' : n.color} className="ball" />
                {n.done && <circle r={r + 5} className="ring" />}
                {showLabel && <text y={r + (n.kind === 'item' ? 13 : 18)} className="label">{n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}</text>}
              </g>
            )
          })}
        </g>
      </svg>
      {sel && (
        <aside className="mappanel glass" aria-label={`${sel.label} summary`} aria-live="polite">
          <div className="statline"><span className="dot" style={{ background: sel.color }} /><b className="panelname">{sel.label}</b>{sel.done && <span className="donetag">✓ on track</span>}</div>
          {sel.area && sel.kind === 'item' && <p className="mono">in {AREA_META[sel.area].label}</p>}
          {sel.lines.map((l) => <p key={l} className="sub">{l}</p>)}
          {selKids.length > 0 && (
            <div className="chips" aria-label="Connected">
              {selKids.slice(0, 12).map((k) => <button key={k.id} type="button" className="chip" onClick={() => setSelected(k.id)}>{k.label}</button>)}
            </div>
          )}
          <div className="actions">
            <a className="btn" href={sel.href}>Open {sel.kind === 'me' ? 'Today' : sel.label}</a>
            <button className="btn ghost" type="button" onClick={() => setSelected(null)}>Close</button>
          </div>
        </aside>
      )}
      <p className="sub maphint">Drag balls, scroll or pinch to zoom, drag the background to move. Tap a ball for its summary; tap again to open it.</p>
    </div>
  )
}

function greeting(name?: string): string {
  const h = new Date().getHours()
  const part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  return name?.trim() ? `${part}, ${name.trim()}` : `${part} · Life map`
}

function fit(nodes: MapNode[]): View {
  if (nodes.length === 0) return { x: -400, y: -300, w: 800, h: 600 }
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y)
  const pad = 60
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad
  return { x, y, w: Math.max(300, Math.max(...xs) - x + pad), h: Math.max(300, Math.max(...ys) - y + pad) }
}

function zoomAt(v: View, scale: number, cx: number, cy: number): View {
  const s = Math.min(Math.max(scale, 0.2), 5)
  const w = Math.min(Math.max(v.w * s, 160), 4000)
  const k = w / v.w
  const h = v.h * k
  return { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h }
}
