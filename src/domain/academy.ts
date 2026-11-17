// Academy leaderboard rules, shared by the app (which computes a week's score from local data)
// and the server (which checks it). Only these four numbers ever leave the device.
import { addDays, startOfWeek, toLocalDate } from './dates'
import { computeXp, type GameInput } from './game'
import type { LocalDate } from './types'

export interface WeeklyScore {
  week: LocalDate
  xp: number
  focusMin: number
  onTime: number
  streak: number
}

/** Leaderboard weeks run Monday to Sunday for everyone, whatever each person's week-start setting is. */
export const academyWeek = (date: LocalDate) => startOfWeek(date, 1)

/** The most anyone could believably log in a week. Anything above is capped, not rejected. */
export const WEEK_CAPS = {
  focusMin: 60 * 60, // 60 hours
  onTime: 40,
  streak: 520,
  // every on-time assignment early, the focus cap, and daily hobby, gym and sleep logs
  xp: 40 * 25 + (60 * 60 / 25) * 10 + 7 * (8 * 10 + 12 * 3 + 4),
} as const

const clampInt = (n: unknown, max: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0)

export function capScore(s: Omit<WeeklyScore, 'week'>): Omit<WeeklyScore, 'week'> {
  return { xp: clampInt(s.xp, WEEK_CAPS.xp), focusMin: clampInt(s.focusMin, WEEK_CAPS.focusMin), onTime: clampInt(s.onTime, WEEK_CAPS.onTime), streak: clampInt(s.streak, WEEK_CAPS.streak) }
}

/** This week's score from local records: XP earned in the week, focus minutes, on-time finishes, best current streak. */
export function weeklyScore(game: GameInput & { bestCurrentStreak: number }, week: LocalDate): WeeklyScore {
  const end = addDays(week, 6)
  const inWeek = (d: LocalDate) => d >= week && d <= end
  const doneIn = game.assignments.filter((a) => a.status === 'done' && a.completedAt && inWeek(toLocalDate(new Date(a.completedAt))))
  const focus = game.focusSessions.filter((f) => inWeek(f.localDate))
  const xp = computeXp({
    ...game,
    assignments: doneIn,
    focusSessions: focus,
    logs: game.logs.filter((l) => inWeek(l.localDate)),
    gym: (game.gym ?? []).filter((g) => inWeek(g.localDate)),
    sleep: (game.sleep ?? []).filter((s) => inWeek(s.localDate)),
  })
  const onTime = doneIn.filter((a) => toLocalDate(new Date(a.completedAt!)) <= a.dueDate).length
  return { week, ...capScore({ xp, focusMin: focus.reduce((s, f) => s + f.minutes, 0), onTime, streak: game.bestCurrentStreak }) }
}

// ---------- display names ----------

// Blocked anywhere in a word (no real name contains these) and at the start of a word (to avoid
// catching names like "Ishita" or "Dickinson" by accident). A light filter, not a moderation system.
const BLOCK_ANYWHERE = ['fuck', 'cunt', 'nigg', 'hitler']
const BLOCK_WORD_START = ['shit', 'bitch', 'slut', 'whore', 'pussy', 'nazi', 'retard', 'porn']
// whole words only: "Dickinson" and "Cockburn" are real names
const BLOCK_WORD = ['fag', 'fags', 'rape', 'cock', 'dick', 'penis']

/** 2 to 24 characters: letters, numbers, spaces and . _ -. Returns an error message, or null when fine. */
export function displayNameProblem(name: string): string | null {
  const n = name.trim()
  if (n.length < 2 || n.length > 24) return 'Use 2 to 24 characters.'
  if (!/^[\p{L}\p{N} ._-]+$/u.test(n)) return 'Use letters, numbers, spaces, dots, dashes or underscores.'
  const words = n.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/5/g, 's').split(/[\s._-]+/).map((w) => w.replace(/[^a-z]/g, ''))
  const joined = words.join('')
  if (BLOCK_ANYWHERE.some((b) => joined.includes(b)) || words.some((w) => BLOCK_WORD.includes(w) || BLOCK_WORD_START.some((b) => w.startsWith(b)))) return 'Please pick a different name.'
  return null
}
