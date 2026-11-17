import { useEffect } from 'react'
import { syncScores } from './academy'

export const SCORES_CHANGED = 'studyboard:scores-changed'

/** Keeps the Academy score current: on open, after a check-in, when back online, and every 10 minutes. Does nothing unless joined. */
export function useScoreSync() {
  useEffect(() => {
    const run = () => void syncScores()
    run()
    const id = setInterval(run, 10 * 60 * 1000)
    window.addEventListener(SCORES_CHANGED, run)
    window.addEventListener('online', run)
    return () => { clearInterval(id); window.removeEventListener(SCORES_CHANGED, run); window.removeEventListener('online', run) }
  }, [])
}
