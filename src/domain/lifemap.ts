// The Life Map: every part of life as a node in a graph, Obsidian style. You in the middle, an area
// for each part of life, and the things inside each area around it. Pure, so it is tested.
import { addDays } from './dates'
import { dayTotals, DEFAULT_PROTEIN } from './food'
import { goalProgress, sortGoals, upcoming } from './goals'
import { hasContent, journalStreak } from './journal'
import { dayValue, goalMet } from './metrics'
import { DEFAULT_BUDGET_CENTS, formatMoneyShort, monthSummary } from './money'
import type {
  Assignment, Course, FoodEntry, Goal, GymSession, Hobby, JournalEntry, LifeEvent, LocalDate, Log, Metric, MetricLog,
  MoneyEntry, ReadingItem, SavingsGoal, Settings, SleepLog, Subscription,
} from './types'

export type AreaId = 'school' | 'reading' | 'hobbies' | 'sleep' | 'gym' | 'food' | 'money' | 'trackers' | 'journal' | 'goals' | 'faith'

export interface MapNode {
  id: string
  label: string
  kind: 'me' | 'area' | 'item'
  area?: AreaId
  color: string
  href: string
  /** 0 to 1: how much happened here in the last 7 days. Sets the size. */
  activity: number
  /** Today's goal here is met. */
  done?: boolean
  /** A few lines for the preview panel. */
  lines: string[]
  x: number
  y: number
  vx: number
  vy: number
  /** Held in place while dragged. */
  fixed?: boolean
}

export interface MapLink { source: string; target: string; kind: 'core' | 'child' | 'cross' }

export interface MapData {
  today: LocalDate
  settings: Settings
  assignments: Assignment[]
  courses: Course[]
  reading: ReadingItem[]
  hobbies: Hobby[]
  logs: Log[]
  sleep: SleepLog[]
  gym: GymSession[]
  food: FoodEntry[]
  money: MoneyEntry[]
  metrics: Metric[]
  metricLogs: MetricLog[]
  journal: JournalEntry[]
  goals: Goal[]
  events: LifeEvent[]
  savings: SavingsGoal[]
  subscriptions: Subscription[]
}

export const AREA_META: Record<AreaId, { label: string; color: string; href: string }> = {
  school: { label: 'School', color: '#6fb4ff', href: '#/school' },
  reading: { label: 'Reading', color: '#f7d774', href: '#/school/reading' },
  hobbies: { label: 'Hobbies', color: '#ffb23e', href: '#/life' },
  sleep: { label: 'Sleep', color: '#8f9cff', href: '#/life/sleep' },
  gym: { label: 'Gym', color: '#ff9c7a', href: '#/life/gym' },
  food: { label: 'Food', color: '#7fdc7f', href: '#/life/food' },
  money: { label: 'Money', color: '#5fe1c2', href: '#/life/money' },
  trackers: { label: 'Trackers', color: '#c9a7ff', href: '#/life/trackers' },
  journal: { label: 'Journal', color: '#ff8fb1', href: '#/life/journal' },
  goals: { label: 'Goals', color: '#f3f1ec', href: '#/life/goals' },
  faith: { label: 'Faith', color: '#ffd59a', href: '#/life/trackers' },
}

/** Areas that feed each other, drawn as faint links. */
const CROSS: [AreaId, AreaId][] = [
  ['food', 'gym'], ['sleep', 'school'], ['sleep', 'gym'], ['money', 'goals'], ['reading', 'school'],
  ['journal', 'faith'], ['trackers', 'faith'], ['hobbies', 'journal'], ['goals', 'school'],
]

const GOAL_AREA: Partial<Record<Goal['area'], AreaId>> = { school: 'school', health: 'gym', money: 'money', faith: 'faith', skills: 'hobbies' }

const inLast7 = (d: LocalDate, today: LocalDate) => d > addDays(today, -7) && d <= today
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function buildLifeMap(d: MapData): { nodes: MapNode[]; links: MapLink[] } {
  const { today } = d
  const nodes: MapNode[] = []
  const links: MapLink[] = []
  const node = (n: Omit<MapNode, 'x' | 'y' | 'vx' | 'vy'>) => { nodes.push({ ...n, x: 0, y: 0, vx: 0, vy: 0 }); return n.id }
  const area = (id: AreaId, activity: number, lines: string[], done?: boolean) => {
    const m = AREA_META[id]
    node({ id, label: m.label, kind: 'area', area: id, color: m.color, href: m.href, activity: clamp01(activity), lines, done })
    links.push({ source: 'me', target: id, kind: 'core' })
  }
  const item = (a: AreaId, id: string, label: string, href: string, lines: string[], activity = 0, color?: string, done?: boolean) => {
    node({ id, label, kind: 'item', area: a, color: color ?? AREA_META[a].color, href, activity: clamp01(activity), lines, done })
    links.push({ source: a, target: id, kind: 'child' })
  }

  const open = d.assignments.filter((a) => a.status !== 'done')
  const dueWeek = open.filter((a) => a.dueDate >= today && a.dueDate <= addDays(today, 7))
  const overdue = open.filter((a) => a.dueDate < today)
  const nextDue = [...open].filter((a) => a.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const metToday = d.metrics.filter((m) => !m.archived && m.direction !== 'none' && m.goal !== undefined)
  const metCount = metToday.filter((m) => goalMet(m, dayValue(m, d.metricLogs, today))).length
  const wroteToday = d.journal.some((e) => e.localDate === today && hasContent(e))
  // a night is filed under the morning you woke up, so last night is today's entry
  const lastNight = [...d.sleep].filter((s) => s.localDate === today).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const gymWeek = d.gym.filter((g) => inLast7(g.localDate, today)).length
  const gymTarget = d.settings.gymPerWeek ?? 3
  const eaten = dayTotals(d.food, today)
  const proGoal = d.settings.proteinGoal ?? DEFAULT_PROTEIN
  const month = monthSummary(d.money, today, d.settings.monthlyBudgetCents ?? DEFAULT_BUDGET_CENTS)
  const openGoals = sortGoals(d.goals.filter((g) => !g.doneAt))
  const next = upcoming(d.events, today)[0]
  const scripture = d.metrics.find((m) => m.preset === 'scripture' && !m.archived)
  const scriptureToday = scripture ? dayValue(scripture, d.metricLogs, today) : null
  const activeHobbies = d.hobbies.filter((h) => !h.archived)
  const hobbyWeek = d.logs.filter((l) => inLast7(l.localDate, today)).length

  node({
    id: 'me', label: 'You', kind: 'me', color: '#f3f1ec', href: '#/today', activity: 1,
    lines: [`${open.length} assignments open`, `${metCount} of ${metToday.length} tracker goals met today`, wroteToday ? 'Journal written today' : 'Journal not written yet today'],
  })

  area('school', (d.assignments.filter((a) => inLast7(a.dueDate, today)).length + dueWeek.length) / 12,
    [plural(open.length, 'assignment') + ' open', `${dueWeek.length} due in the next 7 days`, overdue.length ? `${overdue.length} overdue` : 'Nothing overdue', ...(nextDue ? [`Next: ${nextDue.title} (${nextDue.dueDate})`] : [])],
    open.length > 0 && overdue.length === 0 && dueWeek.length === 0)
  for (const c of d.courses) {
    const mine = open.filter((a) => a.courseId === c.id)
    item('school', `course:${c.id}`, c.name, '#/school', [plural(mine.length, 'assignment') + ' open', ...(c.teacher ? [c.teacher] : [])], mine.length / 5, c.color)
  }

  const readingOpen = d.reading.filter((r) => r.pagesRead < r.totalPages)
  const funReading = d.metrics.find((m) => m.preset === 'reading' && !m.archived)
  area('reading', readingOpen.length / 4 + (funReading ? d.metricLogs.filter((l) => l.metricId === funReading.id && inLast7(l.localDate, today)).length / 7 : 0),
    [plural(readingOpen.length, 'book') + ' in progress', ...readingOpen.slice(0, 2).map((r) => `${r.title}: ${r.totalPages - r.pagesRead} pages left`)])
  for (const r of readingOpen) item('reading', `reading:${r.id}`, r.title, '#/school/reading', [`${r.pagesRead} of ${r.totalPages} pages`, `Due ${r.deadline}`], r.pagesRead / Math.max(1, r.totalPages))

  area('hobbies', hobbyWeek / 10, [plural(activeHobbies.length, 'hobby', 'hobbies'), plural(hobbyWeek, 'check-in') + ' this week'])
  for (const h of activeHobbies) {
    const n = d.logs.filter((l) => l.hobbyId === h.id && inLast7(l.localDate, today)).length
    item('hobbies', `hobby:${h.id}`, h.name, `#/life/${h.id}`, [plural(n, 'session') + ' this week', ...(h.goal ? [h.goal] : [])], n / 5, h.color, d.logs.some((l) => l.hobbyId === h.id && l.localDate === today))
  }

  area('sleep', d.sleep.filter((s) => inLast7(s.localDate, today)).length / 7,
    [lastNight ? `Last night: ${Math.floor(lastNight.minutes / 60)}h ${lastNight.minutes % 60}m` : 'Last night not logged', `${d.sleep.filter((s) => inLast7(s.localDate, today)).length} of 7 nights logged`],
    !!lastNight && lastNight.minutes >= (d.settings.sleepHours ?? 8) * 60 - 30)

  area('gym', gymWeek / Math.max(1, gymTarget), [`${gymWeek} of ${gymTarget} workouts this week`], gymWeek >= gymTarget)

  area('food', d.food.filter((f) => inLast7(f.localDate, today)).length / 14,
    [eaten.count ? `${eaten.calories.toLocaleString('en-US')} calories today` : 'Nothing logged today', `${Math.round(eaten.protein)} of ${proGoal} g protein`],
    eaten.protein >= proGoal)

  area('money', d.money.filter((m) => inLast7(m.localDate, today)).length / 8,
    [`${formatMoneyShort(Math.abs(month.left))} ${month.left < 0 ? 'over budget' : 'left this month'}`, `Spent ${formatMoneyShort(month.spent)}`, ...(d.subscriptions.length ? [plural(d.subscriptions.length, 'subscription')] : [])],
    month.left >= 0 && month.pace !== 'over')
  for (const s of d.savings) {
    const got = s.deposits.reduce((a, x) => a + x.cents, 0)
    item('money', `saving:${s.id}`, s.name, '#/life/money', [`${formatMoneyShort(got)} of ${formatMoneyShort(s.targetCents)} saved`], got / Math.max(1, s.targetCents), undefined, got >= s.targetCents)
  }

  area('trackers', d.metricLogs.filter((l) => inLast7(l.localDate, today)).length / 20,
    [metToday.length ? `${metCount} of ${metToday.length} goals met today` : 'No trackers yet'], metToday.length > 0 && metCount === metToday.length)
  for (const m of d.metrics.filter((x) => !x.archived && x.preset !== 'scripture')) {
    const v = dayValue(m, d.metricLogs, today)
    item('trackers', `metric:${m.id}`, m.name, '#/life/trackers', [v === null ? 'Not logged today' : `${v} ${m.unit} today`], d.metricLogs.filter((l) => l.metricId === m.id && inLast7(l.localDate, today)).length / 7, m.color, goalMet(m, v))
  }

  const jStreak = journalStreak(d.journal, today)
  area('journal', d.journal.filter((e) => inLast7(e.localDate, today) && hasContent(e)).length / 7,
    [wroteToday ? 'Written today' : 'Not written yet today', jStreak ? `${jStreak}-day streak` : 'Start a streak'], wroteToday)

  area('goals', openGoals.length / 5, [plural(openGoals.length, 'open goal'), ...(next ? [`Next up: ${next.event.title} in ${next.days} days`] : [])])
  for (const g of openGoals.slice(0, 12)) {
    item('goals', `goal:${g.id}`, g.title, '#/life/goals', [`${Math.round(goalProgress(g) * 100)}% done`, ...(g.targetDate ? [`By ${g.targetDate}`] : [])], goalProgress(g))
    const home = GOAL_AREA[g.area]
    if (home) links.push({ source: `goal:${g.id}`, target: home, kind: 'cross' })
  }
  for (const u of upcoming(d.events, today).slice(0, 6)) item('goals', `event:${u.event.id}`, u.event.title, '#/life/goals', [u.days === 0 ? 'Today!' : `${u.days} days away`], clamp01(1 - u.days / 60))

  area('faith', scripture ? d.metricLogs.filter((l) => l.metricId === scripture.id && inLast7(l.localDate, today)).length / 7 : 0,
    [scripture ? (scriptureToday === null ? 'Scripture study not logged today' : `${scriptureToday} min of scripture study today`) : 'Add a scripture study tracker', 'Devotional on-time is in School › Attendance'],
    scripture ? goalMet(scripture, scriptureToday) : false)

  for (const [a, b] of CROSS) links.push({ source: a, target: b, kind: 'cross' })
  return { nodes, links }
}

/** Ball radius in map units. */
export function radius(n: Pick<MapNode, 'kind' | 'activity'>): number {
  if (n.kind === 'me') return 34
  if (n.kind === 'area') return 17 + n.activity * 13
  return 6 + n.activity * 5
}

const LINK_LENGTH = { core: 190, child: 64, cross: 260 } as const
const LINK_PULL = { core: 0.05, child: 0.12, cross: 0.004 } as const

/** Starting places: areas on a ring around you, items in a small ring around their area. Deterministic. */
export function seedPositions(nodes: MapNode[]): void {
  const areas = nodes.filter((n) => n.kind === 'area')
  areas.forEach((a, i) => { const t = (i / areas.length) * Math.PI * 2 - Math.PI / 2; a.x = Math.cos(t) * 170; a.y = Math.sin(t) * 170 })
  const byArea = new Map<string, MapNode[]>()
  for (const n of nodes) if (n.kind === 'item' && n.area) byArea.set(n.area, [...(byArea.get(n.area) ?? []), n])
  for (const [id, kids] of byArea) {
    const a = nodes.find((n) => n.id === id)!
    const base = Math.atan2(a.y, a.x)
    kids.forEach((k, i) => { const t = base + ((i - (kids.length - 1) / 2) * 0.55); k.x = a.x + Math.cos(t) * 62; k.y = a.y + Math.sin(t) * 62 })
  }
}

/** One step of a small force layout: links pull, balls push apart, everything drifts to the middle. */
export function tick(nodes: MapNode[], links: MapLink[], alpha: number): void {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const l of links) {
    const a = byId.get(l.source), b = byId.get(l.target)
    if (!a || !b) continue
    const dx = b.x - a.x, dy = b.y - a.y
    const dist = Math.hypot(dx, dy) || 1
    const f = ((dist - LINK_LENGTH[l.kind]) / dist) * LINK_PULL[l.kind] * alpha
    a.vx += dx * f; a.vy += dy * f
    b.vx -= dx * f; b.vy -= dy * f
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j]
      let dx = b.x - a.x, dy = b.y - a.y
      let d2 = dx * dx + dy * dy
      if (d2 < 0.01) { dx = 0.1 * (i - j); dy = 0.1; d2 = dx * dx + dy * dy }
      const minD = radius(a) + radius(b) + 14
      const strength = (a.kind === 'item' && b.kind === 'item' ? 900 : a.kind === 'area' && b.kind === 'area' ? 5200 : 2600) * alpha
      const f = strength / d2 + (d2 < minD * minD ? 0.5 * alpha : 0)
      const d = Math.sqrt(d2)
      a.vx -= (dx / d) * f; a.vy -= (dy / d) * f
      b.vx += (dx / d) * f; b.vy += (dy / d) * f
    }
  }
  for (const n of nodes) {
    if (n.kind === 'me' && !n.fixed) { n.vx += -n.x * 0.1 * alpha; n.vy += -n.y * 0.1 * alpha }
    else { n.vx += -n.x * 0.004 * alpha; n.vy += -n.y * 0.004 * alpha }
    if (n.fixed) { n.vx = 0; n.vy = 0; continue }
    n.vx *= 0.6; n.vy *= 0.6
    n.x += n.vx; n.y += n.vy
  }
}

/** Runs the layout to rest. */
export function settle(nodes: MapNode[], links: MapLink[], ticks = 260): void {
  for (let i = 0; i < ticks; i++) tick(nodes, links, Math.max(0.05, 1 - i / ticks))
}

/** The ids linked to a node, for highlighting its neighbourhood. */
export function neighbours(id: string, links: MapLink[]): Set<string> {
  const out = new Set([id])
  for (const l of links) { if (l.source === id) out.add(l.target); if (l.target === id) out.add(l.source) }
  return out
}
