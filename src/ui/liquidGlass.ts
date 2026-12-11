import { useLayoutEffect, useEffect, type RefObject } from 'react'

/**
 * Liquid glass, part 1: a glass "lens" that slides to the active nav item.
 * Sets --lens-x / --lens-w / --lens-y / --lens-h on the nav; CSS draws and animates the lens.
 */
export function useNavLens(nav: RefObject<HTMLElement | null>, active: string) {
  useLayoutEffect(() => {
    const el = nav.current
    if (!el) return
    const place = () => {
      const cur = el.querySelector<HTMLElement>('[aria-current="page"]')
      if (!cur) { el.style.setProperty('--lens-o', '0'); return }
      el.style.setProperty('--lens-x', `${cur.offsetLeft}px`)
      el.style.setProperty('--lens-y', `${cur.offsetTop}px`)
      el.style.setProperty('--lens-w', `${cur.offsetWidth}px`)
      el.style.setProperty('--lens-h', `${cur.offsetHeight}px`)
      el.style.setProperty('--lens-o', '1')
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [nav, active])
}

/**
 * Liquid glass, part 2: glass panels pick up light where the pointer is.
 * One passive listener for the whole page; it writes --mx / --my on the glass element under the pointer.
 */
export function useGlassLight() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let last: PointerEvent | null = null
    const paint = () => {
      frame = 0
      const e = last
      if (!e) return
      const glass = (e.target as Element | null)?.closest?.<HTMLElement>('.glass')
      if (!glass) return
      const r = glass.getBoundingClientRect()
      glass.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
      glass.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`)
    }
    const onMove = (e: PointerEvent) => { last = e; if (!frame) frame = requestAnimationFrame(paint) }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(frame) }
  }, [])
}
