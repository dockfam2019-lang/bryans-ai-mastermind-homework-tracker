import { useEffect, useState } from 'react'

const KEY = 'studyboard-install-dismissed'
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Offers to install the app: a real Install button where the browser allows it, steps on iPhone. */
export function InstallBanner() {
  const [evt, setEvt] = useState<InstallEvent | null>(null)
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent)
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent) }
    window.addEventListener('beforeinstallprompt', on)
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  if (hidden || standalone || (!evt && !ios)) return null
  const dismiss = () => { setHidden(true); try { localStorage.setItem(KEY, '1') } catch { /* storage unavailable */ } }
  return (
    <aside className="installbar glass" aria-label="Install Studyboard">
      <span>{evt ? 'Put Studyboard on your home screen: it opens full screen and works offline.' : 'On iPhone: tap Share, then Add to Home Screen, to install Studyboard and get notifications.'}</span>
      {evt && <button className="btn" type="button" onClick={() => { void evt.prompt(); void evt.userChoice.then(() => setEvt(null)) }}>Install</button>}
      <button className="icon-btn" type="button" aria-label="Dismiss" onClick={dismiss}>×</button>
    </aside>
  )
}
