import { useEffect } from 'react'
import { repo } from '../data'
import { useLive } from '../ui/hooks'
import { syncPush } from './push'

/** Keeps the server's reminder times in step with settings and classes, when push is on. */
export function usePushSync() {
  const settings = useLive(() => repo.settings.get('main'))
  const courses = useLive(() => repo.courses.all())
  useEffect(() => {
    if (!settings || !courses) return
    const t = setTimeout(() => void syncPush(settings, courses), 1500)
    return () => clearTimeout(t)
  }, [settings, courses])
}
