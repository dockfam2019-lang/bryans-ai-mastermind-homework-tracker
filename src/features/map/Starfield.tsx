import { useEffect, useRef } from 'react'

const GLYPHS = ['+', '*', '#', '%', '@', '&', '!', '·']
const PRISM = ['#6fb4ff', '#5fe1c2', '#ffb23e', '#ff8fb1', '#c9a7ff']

interface P { x: number; y: number; vx: number; vy: number; z: number; g: string | null; tw: number; hue: string }

/**
 * Drifting dust behind the life map: tiny stars, a few floating glyphs, and the odd prismatic glint.
 * Decorative only. Pauses when the tab is hidden or the map is off screen; a still frame with reduced motion.
 */
export function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    let w = 0, h = 0, raf = 0, visible = true
    let parts: P[] = []
    const make = (): P => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.12 - 0.03,
      z: 0.3 + Math.random() * 0.7,
      g: Math.random() < 0.09 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : null,
      tw: Math.random() * Math.PI * 2,
      hue: PRISM[Math.floor(Math.random() * PRISM.length)],
    })
    const size = () => {
      const r = canvas.getBoundingClientRect()
      w = r.width; h = r.height
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const want = Math.round((w * h) / 5200)
      parts = Array.from({ length: Math.min(260, want) }, make)
    }
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const p of parts) {
        p.x += p.vx * p.z; p.y += p.vy * p.z
        if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10
        if (p.y < -10) p.y = h + 10; if (p.y > h + 10) p.y = -10
        const tw = 0.5 + 0.5 * Math.sin(t / 900 + p.tw)
        if (p.g) {
          ctx.globalAlpha = 0.12 + 0.22 * tw * p.z
          ctx.fillStyle = '#f3f1ec'
          ctx.font = `600 ${Math.round(9 + p.z * 9)}px "JetBrains Mono", monospace`
          ctx.fillText(p.g, p.x, p.y)
        } else {
          const glint = tw > 0.985 && p.z > 0.8
          ctx.globalAlpha = glint ? 0.95 : 0.15 + 0.45 * tw * p.z
          ctx.fillStyle = glint ? p.hue : '#f3f1ec'
          const s = glint ? 2.6 : 0.6 + p.z
          ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill()
          if (glint) { ctx.globalAlpha = 0.35; ctx.fillRect(p.x - 7, p.y - 0.5, 14, 1); ctx.fillRect(p.x - 0.5, p.y - 7, 1, 14) }
        }
      }
      ctx.globalAlpha = 1
    }
    const loop = (t: number) => { draw(t); if (visible && !document.hidden) raf = requestAnimationFrame(loop) }
    size()
    if (still) { draw(0); return }
    raf = requestAnimationFrame(loop)
    const ro = new ResizeObserver(size); ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) raf = requestAnimationFrame(loop) })
    io.observe(canvas)
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden && visible) raf = requestAnimationFrame(loop) }
    document.addEventListener('visibilitychange', onVis)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  return <canvas ref={ref} className="starfield" aria-hidden="true" />
}
