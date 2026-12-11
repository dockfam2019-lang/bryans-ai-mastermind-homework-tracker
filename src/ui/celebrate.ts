import { useEffect } from 'react'

const COLORS = ['#ffb23e', '#5fe1c2', '#6fb4ff', '#ff8fb1', '#f3f1ec']

/** A small burst of sparks from a point on screen. Purely visual; skipped with reduced motion. */
export function burst(x: number, y: number, count = 14) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const host = document.createElement('div')
  host.className = 'burst'
  host.setAttribute('aria-hidden', 'true')
  host.style.left = `${x}px`
  host.style.top = `${y}px`
  for (let i = 0; i < count; i++) {
    const s = document.createElement('i')
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5
    const dist = 28 + Math.random() * 34
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`)
    s.style.setProperty('--dy', `${Math.sin(angle) * dist}px`)
    s.style.background = COLORS[i % COLORS.length]
    s.style.animationDelay = `${Math.random() * 60}ms`
    host.appendChild(s)
  }
  document.body.appendChild(host)
  setTimeout(() => host.remove(), 900)
}

/** Celebrates finishing things anywhere in the app: ticking a check circle on, or pressing "Mark done". */
export function useCelebrate() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('button')
      if (!el) return
      const finishing = (el.classList.contains('check') && el.getAttribute('aria-pressed') !== 'true') || /^mark done$/i.test(el.textContent?.trim() ?? '')
      if (!finishing) return
      const r = el.getBoundingClientRect()
      burst(r.left + r.width / 2, r.top + r.height / 2)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}
