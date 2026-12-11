// Data model for Studyboard. See docs/SPEC.md.
// Dates are local YYYY-MM-DD strings; timestamps are epoch milliseconds.
// Streaks and daily completions never derive from UTC timestamps.

export type ID = string
export type LocalDate = string // YYYY-MM-DD in the user's local time
export type TimeOfDay = string // HH:mm, 24 hour

export interface Base {
  id: ID
  createdAt: number
  updatedAt: number
}

export interface Meeting {
  days: number[] // 0 = Sunday
  start: TimeOfDay
  end: TimeOfDay
  room?: string
  rotation?: 'A' | 'B' | 'both'
}

export interface Schedule {
  kind: 'weekly' | 'block' | 'rotating'
  meetings: Meeting[]
}

export interface Course extends Base {
  name: string
  color: string
  teacher?: string
  schedule: Schedule
  allowedAbsences?: number
  gradingScaleId?: ID
}

export type AssignmentType = 'homework' | 'quiz' | 'exam' | 'project' | 'reading'
export type AssignmentStatus = 'todo' | 'doing' | 'done'

export interface Subtask {
  id: ID
  title: string
  done: boolean
}

export interface Assignment extends Base {
  courseId: ID
  title: string
  dueDate: LocalDate
  dueTime?: TimeOfDay
  type: AssignmentType
  priority: 1 | 2 | 3
  estimatedMinutes?: number
  actualMinutes?: number
  difficulty?: 1 | 2 | 3 | 4 | 5
  status: AssignmentStatus
  progress?: number // 0 to 1, used when there are no subtasks
  notes?: string
  subtasks: Subtask[]
  tags: string[]
  score?: number
  maxScore?: number
  attachmentIds: ID[]
  completedAt?: number
}

export interface Milestone extends Base {
  assignmentId: ID
  title: string
  date: LocalDate
  done?: boolean
}

export interface StudyBlock extends Base {
  assignmentId: ID
  date: LocalDate
  start?: TimeOfDay
  minutes: number
  state: 'suggested' | 'accepted' | 'dismissed' | 'done'
  examPrep?: boolean
  label?: string
}

export interface InboxItem extends Base {
  text: string
  capturedAt: number
  sorted: boolean
}

export interface GradingScale extends Base {
  name: string
  ranges: { min: number; letter: string }[]
}

export type Cadence =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }
  | { kind: 'perWeek'; times: number }
  | { kind: 'minutesPerWeek'; minutes: number }

export interface Hobby extends Base {
  name: string
  icon: string
  color: string
  goal?: string
  cadence: Cadence
  archived?: boolean
}

export interface Log extends Base {
  hobbyId: ID
  localDate: LocalDate
  at: number
  durationMin?: number
  note?: string
  photoId?: ID
  metric?: { label: string; value: number }
  /** A moment worth remembering, such as finishing a first song. */
  milestone?: boolean
}

export interface Pause extends Base {
  hobbyId: ID | '*'
  kind: 'freeze' | 'pause'
  start: LocalDate
  end?: LocalDate
}

export interface FocusSession extends Base {
  targetType: 'assignment' | 'hobby' | 'course'
  targetId: ID
  localDate: LocalDate
  startedAt: number
  minutes: number
}

export interface Attendance extends Base {
  eventType: 'class' | 'devotional' | 'school'
  courseId?: ID
  localDate: LocalDate
  status: 'on-time' | 'late' | 'absent'
}

export interface ClassNote extends Base {
  courseId: ID
  localDate: LocalDate
  text: string
}

export interface EnergyWindow extends Base {
  startHour: number
  endHour: number
  rating: 'best' | 'ok' | 'worst'
}

export interface MoodCheckin extends Base {
  localDate: LocalDate
  mood: 1 | 2 | 3 | 4 | 5
  note?: string
}

export type GymSplit = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full' | 'custom'

export interface GymSet {
  reps: number
  /** In the unit chosen in settings (lb by default). 0 for bodyweight. */
  weight: number
}

export interface GymExercise {
  name: string
  sets: GymSet[]
}

export interface GymSession extends Base {
  localDate: LocalDate
  split: GymSplit
  /** Name for a custom split, such as "Arms" or "Run". */
  label?: string
  minutes?: number
  exercises: GymExercise[]
  note?: string
}

/** One night of sleep, filed under the date you woke up. */
export interface SleepLog extends Base {
  localDate: LocalDate
  bedtime: TimeOfDay
  wake: TimeOfDay
  minutes: number
  /** How rested you felt, 1 (very tired) to 5 (very rested). */
  rested?: 1 | 2 | 3 | 4 | 5
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

/** One thing eaten, filed under the day it was eaten. Calories and protein are whatever the person enters. */
export interface FoodEntry extends Base {
  localDate: LocalDate
  name: string
  meal: Meal
  calories: number
  /** Grams of protein. */
  protein: number
}

export type MoneyKind = 'expense' | 'income'

/** One purchase or one bit of money coming in. Amounts are whole cents, always positive; kind says which way. */
export interface MoneyEntry extends Base {
  localDate: LocalDate
  kind: MoneyKind
  cents: number
  category: string
  note?: string
}

/** How a tracker's day is read: add up every entry (water, steps), or keep the latest (weight). */
export type MetricMode = 'sum' | 'last'
/** Whether the goal is a floor (8 cups of water) or a ceiling (2 hours of screen time). */
export type MetricDirection = 'atLeast' | 'atMost' | 'none'

/** Anything counted each day: water, steps, weight, screen time, scripture study, or your own. */
export interface Metric extends Base {
  name: string
  unit: string
  mode: MetricMode
  direction: MetricDirection
  goal?: number
  /** Size of one tap on the + button. */
  step: number
  color: string
  preset?: string
  archived?: boolean
  order?: number
}

export interface MetricLog extends Base {
  metricId: ID
  localDate: LocalDate
  value: number
}

/** One journal page per day. */
export interface JournalEntry extends Base {
  localDate: LocalDate
  text: string
  gratitude: string[]
  prompt?: string
}

export type GoalArea = 'school' | 'health' | 'money' | 'faith' | 'skills' | 'people' | 'someday' | 'other'

export interface GoalStep { id: ID; title: string; done: boolean }

/** A bigger goal broken into steps, with an optional date to reach it by. */
export interface Goal extends Base {
  title: string
  why?: string
  area: GoalArea
  targetDate?: LocalDate
  steps: GoalStep[]
  doneAt?: LocalDate
}

export type LifeEventKind = 'birthday' | 'event' | 'trip' | 'game' | 'deadline'

/** Something to count down to. Birthdays and anything marked yearly come back every year. */
export interface LifeEvent extends Base {
  title: string
  date: LocalDate
  kind: LifeEventKind
  yearly: boolean
}

export interface SavingsGoal extends Base {
  name: string
  targetCents: number
  targetDate?: LocalDate
  deposits: { localDate: LocalDate; cents: number }[]
}

export interface Subscription extends Base {
  name: string
  cents: number
  cycle: 'monthly' | 'yearly'
  /** The next date it charges. */
  nextDate: LocalDate
}

/** One of up to three things you mean to do this week. `week` is the first day of the week (your week-start setting). */
export interface Intention extends Base {
  week: LocalDate
  text: string
  done: boolean
}

export interface ReadingItem extends Base {
  title: string
  totalPages: number
  pagesRead: number
  deadline: LocalDate
  courseId?: ID
}

export interface Deck extends Base {
  name: string
  courseId?: ID
  examId?: ID
}

export interface Card extends Base {
  deckId: ID
  front: string
  back: string
  due: LocalDate
  intervalDays: number
  ease: number
  reps: number
}

export interface Review extends Base {
  cardId: ID
  localDate: LocalDate
  grade: 0 | 1 | 2 | 3
}

export interface GameState extends Base {
  xp: number
  level: number
  badges: string[]
  quests: { id: string; title: string; target: number; progress: number; weekOf: LocalDate }[]
}

export type ThemeSetting = 'paint' | 'dark' | 'light' | 'system'

export interface Settings extends Base {
  theme: ThemeSetting
  /** Set once the painted look has been switched on for an existing user, so it only happens one time. */
  paintIntroduced?: boolean
  weekStart: 0 | 1
  gameEnabled: boolean
  aiEnabled: boolean
  aiTone: 'gentle' | 'balanced' | 'strict'
  notifications: boolean
  /** An "A" day, used to place A/B rotating classes. */
  rotationStart?: LocalDate
  /** Minutes per day set aside for study blocks. Default 120. */
  studyMinutesPerDay?: number
  /** When the daily check-in is offered, HH:mm. Default 20:00. */
  checkInTime?: TimeOfDay
  /** The last day the daily check-in was saved. */
  lastCheckIn?: LocalDate
  /** A day the check-in was put off with "Not tonight", so it is not offered again that day. */
  checkInSkipped?: LocalDate
  /** Hours of sleep to aim for. Default 8. */
  sleepHours?: number
  /** Minutes between waking and the first class (getting ready, travel). Default 60. */
  morningPrepMin?: number
  /** Minutes of wind-down before bed. Default 30. */
  windDownMin?: number
  /** Wake time on days without class. Default 07:00. */
  sleepWake?: TimeOfDay
  /** Wind-down reminder. Default on. */
  windDownReminder?: boolean
  /** Workouts a week to aim for. Default 3. */
  gymPerWeek?: number
  weightUnit?: 'lb' | 'kg'
  /** What to call you in greetings. */
  name?: string
  /** Daily calorie goal. Default 2200. */
  calorieGoal?: number
  /** Daily protein goal in grams. Default 120. */
  proteinGoal?: number
  /** Monthly spending budget in whole cents. Default 30000 ($300). */
  monthlyBudgetCents?: number
  /** Push notifications even when the app is closed (this device). */
  pushCheckIn?: boolean
  pushWindDown?: boolean
  seeded: boolean
}

export interface BlobRecord extends Base {
  name: string
  type: string
  blob: Blob
}
