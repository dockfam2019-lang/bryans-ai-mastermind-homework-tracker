/** Tabs across every Life page, so each tracker is one tap from the others. */
const TABS = [
  ['', 'Overview'], ['trackers', 'Trackers'], ['food', 'Food'], ['money', 'Money'], ['sleep', 'Sleep'],
  ['gym', 'Gym'], ['journal', 'Journal'], ['goals', 'Goals'],
] as const

export function LifeTabs({ sub }: { sub: string }) {
  const current = TABS.some(([id]) => id === sub) ? sub : ''
  return (
    <nav className="tabs lifetabs" aria-label="Life">
      {TABS.map(([id, label]) => <a key={id} href={id ? `#/life/${id}` : '#/life'} aria-current={current === id ? 'page' : undefined}>{label}</a>)}
    </nav>
  )
}
