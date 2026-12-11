import { useEffect, useRef, useState } from 'react'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Eases a number toward its target (on first show and whenever it changes). Instant with reduced motion. */
export function useCountUp(target: number, ms = 700): number {
  const [shown, setShown] = useState(() => (reduced() ? target : 0))
  const from = useRef(shown)
  useEffect(() => {
    if (reduced()) { setShown(target); return }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      const v = a + (target - a) * e
      from.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return shown
}

export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-US') }: { value: number; format?: (n: number) => string }) {
  const n = useCountUp(value)
  // the final value is what assistive tech and tests read; the animation is visual only
  return <><span aria-hidden="true">{format(n)}</span><span className="sr-only">{format(value)}</span></>
}
