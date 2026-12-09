import { useEffect } from 'react'
import { repo } from '../data'
import { DailyCheckIn } from '../features/checkin/DailyCheckIn'
import { CommandPalette, openPalette } from '../features/palette/CommandPalette'
import { FocusDock } from '../features/focus/FocusDock'
import { InsightsPage } from '../features/insights/InsightsPage'
import { LifePage } from '../features/life/LifePage'
import { SchoolPage } from '../features/school/SchoolPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { TodayPage } from '../features/today/TodayPage'
import { WeekPage } from '../features/week/WeekPage'
import { MapPage } from '../features/map/MapPage'
import { useHashRoute, useLive } from '../ui/hooks'
import { ToastHost } from '../ui/ToastHost'
import { useReminders } from '../ui/useReminders'
import { useScoreSync } from '../net/useScoreSync'
import { usePushSync } from '../net/usePushSync'
import { DEFAULT_ROUTE, ROUTES } from './routes'

function useTheme() {
  const settings = useLive(() => repo.settings.get('main'))
  useEffect(() => {
    const apply = () => {
      const pref = settings?.theme ?? 'dark'
      const dark = pref === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : pref === 'dark'
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings?.theme])
}

/** n = new assignment, t = today, m = map, l = log anything, / = search or quick add. Ignored while typing. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (document.querySelector('dialog[open]')) return
      if (e.key === 't') window.location.hash = '#/today'
      else if (e.key === 'm') window.location.hash = '#/map'
      else if (e.key === 'l') {
        e.preventDefault()
        window.location.hash = '#/map'
        setTimeout(() => window.dispatchEvent(new CustomEvent('studyboard:quicklog')), 80)
      }
      else if (e.key === 'n') {
        window.location.hash = '#/school'
        setTimeout(() => window.dispatchEvent(new CustomEvent('studyboard:new-assignment')), 60)
      } else if (e.key === '/') {
        const target = document.getElementById('search') ?? document.getElementById('quick-add')
        if (target) { e.preventDefault(); target.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function Page({ route }: { route: string }) {
  const [head, tab = ''] = route.split('/')
  switch (head) {
    case 'map': return <MapPage />
    case 'today': return <TodayPage />
    case 'settings': return <SettingsPage />
    case 'week': return <WeekPage tab={tab} />
    case 'school': return <SchoolPage tab={tab} />
    case 'life': return <LifePage sub={tab} />
    case 'insights': return <InsightsPage tab={tab} />
    default: return <TodayPage />
  }
}

export function App() {
  useTheme()
  useShortcuts()
  useReminders()
  useScoreSync()
  usePushSync()
  const route = useHashRoute(DEFAULT_ROUTE)
  const head = route.split('/')[0]
  return (
    <div className="shell">
      <header className="topbar">
        <nav className="navpill glass" aria-label="Main">
          {ROUTES.filter((r) => r.nav).map((r) => (
            <a key={r.path} href={`#/${r.path}`} aria-current={head === r.path ? 'page' : undefined}>{r.label}</a>
          ))}
          <button className="gear" type="button" onClick={openPalette} aria-label="Quick actions" title="Quick actions (Ctrl+K)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
          </button>
          <a className="gear" href="#/settings" aria-label="Settings" aria-current={head === 'settings' ? 'page' : undefined}>⚙</a>
        </nav>
      </header>
      <main>
        <Page route={route} />
      </main>
      <FocusDock />
      <DailyCheckIn route={route} />
      <CommandPalette />
      <ToastHost />
    </div>
  )
}
