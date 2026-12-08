import { useEffect } from 'react'
import { repo } from '../data'
import { checkInDue } from '../domain/checkin'
import { formatTime, toLocalDate } from '../domain/dates'
import { nextSleepGoal } from '../domain/health'
import { classAlerts, dueReminders, type Reminder } from '../domain/reminders'
import { withTone } from '../domain/tone'
import { pushActive } from '../net/push'
import { showToast } from './toast'

const KEY = 'studyboard-fired-reminders'

function loadFired(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) } catch { return new Set() }
}
function saveFired(fired: Set<string>) {
  try { localStorage.setItem(KEY, JSON.stringify([...fired].slice(-200))) } catch { /* storage unavailable */ }
}

export function notify(title: string, body: string) { deliver({ key: '', title, body }) }

function deliver(r: Reminder) {
  // System notification when the user has allowed it; otherwise an in-app toast
  // (Safari and many mobile browsers do not deliver background notifications reliably).
  // With push on, the check-in and wind-down already arrive as push notifications, so only a toast here.
  const pushed = pushActive() && (r.key.startsWith('checkin:') || r.key.startsWith('winddown:'))
  if (!pushed && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try { new Notification(r.title, { body: r.body, icon: `${import.meta.env.BASE_URL}icon-192.png` }); return } catch { /* fall through */ }
  }
  showToast(`${r.title}: ${r.body}`, { ms: 9000 })
}

/** Checks for due reminders every 30 seconds while the app is open. */
export function useReminders() {
  useEffect(() => {
    const fired = loadFired()
    async function tick() {
      const settings = await repo.settings.get('main')
      if (!settings?.notifications) return
      const now = new Date()
      const [assignments, courses] = await Promise.all([repo.assignments.all(), repo.courses.all()])
      const due = [...dueReminders(assignments, now, fired), ...classAlerts(courses, now, fired, settings.rotationStart)]
      const checkInKey = `checkin:${toLocalDate(now)}`
      if (checkInDue(now, settings) && !fired.has(checkInKey)) due.push({ key: checkInKey, title: 'Daily check-in', body: 'How did today go? About 30 seconds.' })
      if (settings.windDownReminder !== false) {
        const goal = nextSleepGoal(now, toLocalDate(now), courses, settings)
        const key = `winddown:${goal.wakeDate}`
        // only inside the wind-down window, so opening the app at 3 am does not announce it late
        if (now >= goal.windDownAt && now < goal.bedAt && !fired.has(key)) {
          due.push({ key, title: 'Time to wind down', body: `Aim for bed around ${formatTime(goal.bedtime)}. You wake at ${formatTime(goal.wake)} for ${goal.reason}.` })
        }
      }
      if (due.length === 0) return
      for (const r of due) {
        fired.add(r.key)
        const kind = r.key.startsWith('lead:') ? 'due' : r.key.startsWith('digest:') ? 'digest' : null
        deliver(kind ? { ...r, body: withTone(kind, settings.aiTone, r.body) } : r)
      }
      saveFired(fired)
    }
    void tick()
    const id = setInterval(() => void tick(), 30000)
    return () => clearInterval(id)
  }, [])
}
