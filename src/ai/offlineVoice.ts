// Offline reading of a voice note: no network, no key. Spoken English is loose, so this tidies the
// transcript into something the quick-add parser understands, then picks out the requirements.
// Less clever than Claude, but private and always there.
import { addDays, weekday } from '../domain/dates'
import { parseQuickAdd } from '../domain/quickAdd'
import type { Course, LocalDate } from '../domain/types'
import type { VoiceAssignment, VoiceInput } from './types'

const NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', fifteen: '15', twenty: '20', thirty: '30', forty: '40', 'forty-five': '45', sixty: '60', ninety: '90', a: '1', an: '1' }
const DAY_WORDS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const FILLER = /^(?:(?:so|okay|ok|um+|uh+|like|alright|and|well)[,\s]+)*(?:(?:i|we)(?:'ve)?\s+(?:have|got|need)\s+(?:to\s+(?:do\s+)?)?(?:a|an|the|my|this)?\s*|there(?:'s| is)\s+(?:a|an)\s+|(?:my|the)\s+)?/i
const REQUIREMENT = /\b(?:need(?:s)? to|has to|have to|must|should|required?|include|at least|no more than|minimum|maximum|pages?|words?|sources?|citations?|slides?|graphs?|font|double[- ]spaced|mla|apa|cite)\b/i

/** Makes speech look like typing: "about two hours" → "~2h", "next Friday" → "fri", "due on" → "due". */
export function tidySpeech(t: string): string {
  return ` ${t} `
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty-five|forty|sixty|ninety)\b/gi, (w) => NUMBERS[w.toLowerCase()])
    .replace(/\b(?:about|around|maybe|like|roughly)?\s*(?:an?|1)\s+hour and a half\b/gi, ' ~90m ')
    .replace(/\b(?:about|around|maybe|like|roughly|takes?|take)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?)\b/gi, ' ~$1h ')
    .replace(/\b(?:about|around|maybe|like|roughly|takes?|take)\s+(\d+)\s*(minutes?|mins?)\b/gi, ' ~$1m ')
    .replace(/\b(?:about|around|maybe|like|roughly|takes?|take)\s+(?:an?|1)\s+hour\b/gi, ' ~1h ')
    .replace(/\b(due|by)\s+(?:on|this|next|this coming|the)\s+/gi, '$1 ')
    .replace(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi, (d) => d.slice(0, 3).toLowerCase())
    .replace(/\s+/g, ' ')
}

function sentences(t: string): string[] {
  return t.split(/(?<=[.!?])\s+|\s+(?:and then|also|plus|oh and)\s+|,\s+(?=(?:it|we|you|i)\s)/i).map((s) => s.trim()).filter(Boolean)
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** "For chemistry I have a lab report" → "Lab report": drops the course name, "for …", and filler. */
function cleanTitle(raw: string, courseNames: string[]): string {
  let t = raw
  for (const c of courseNames) t = t.replace(new RegExp(`\\b(?:for|in|from)?\\s*${escape(c)}(?:\\s+class)?\\b[,:]?`, 'gi'), ' ')
  t = t.replace(/^\s*(?:for|in)\s+(?:my\s+)?\w+\s+class[,\s]+/i, '').trim()
  const words = t.replace(FILLER, '').replace(FILLER, '').replace(/\b(?:it'?s|it is|that is|which is|for|in)\s*$/i, '').trim().split(/\s+/)
  const title = words.slice(0, 8).join(' ').replace(/[.,;:]+$/, '').trim()
  return title ? title[0].toUpperCase() + title.slice(1) : 'Voice note'
}

export function offlineVoice({ transcript, today, courseNames }: VoiceInput): VoiceAssignment {
  const courses: Course[] = courseNames.map((name, i) => ({ id: String(i), name, color: '', createdAt: 0, updatedAt: 0, schedule: { kind: 'weekly', meetings: [] } }))
  const tidy = tidySpeech(transcript)
  const parts = sentences(tidy)
  const whole = parseQuickAdd(tidy, today, courses)
  // the title comes from the first sentence, with dates and estimates already stripped by the parser
  const first = parseQuickAdd(parts[0] ?? tidy, today, courses)
  // "due tomorrow" etc. is handled by the parser; a bare weekday ("it's due fri" without "due") is caught here
  let dueDate: LocalDate | undefined = whole.dueDate
  if (!dueDate) {
    const m = tidy.match(/\b(sun|mon|tue|wed|thu|fri|sat)\b/i)
    if (m && /\bdue\b/i.test(tidy)) {
      const target = DAY_WORDS.findIndex((d) => d.startsWith(m[1].toLowerCase()))
      const diff = (target - weekday(today) + 7) % 7 || 7
      dueDate = addDays(today, diff)
    }
  }
  return {
    title: cleanTitle(first.title || whole.title, courseNames),
    course: whole.courseId ? courseNames[Number(whole.courseId)] : undefined,
    dueDate,
    dueTime: whole.dueTime,
    type: whole.type,
    estimatedMinutes: whole.estimatedMinutes,
    requirements: sentences(transcript).filter((s) => REQUIREMENT.test(s)).map((s) => s.replace(/^(?:and|so|also|plus)\s+/i, '').replace(/[.]+$/, '')).slice(0, 12),
    steps: [],
  }
}
