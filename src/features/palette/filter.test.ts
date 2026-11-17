import { describe, expect, it } from 'vitest'
import { filterCommands, type Command } from './CommandPalette'

const c = (label: string, keywords = ''): Command => ({ id: label, label, keywords, run: () => undefined })
const all = [c('Check in for today', 'mood'), c('Log a workout', 'gym lift'), c('Start focus: Lab report'), c('Mark done: Lab report')]

describe('filterCommands', () => {
  it('returns everything for an empty query', () => { expect(filterCommands(all, ' ')).toHaveLength(4) })
  it('needs every word, searching keywords too', () => {
    expect(filterCommands(all, 'gym').map((x) => x.label)).toEqual(['Log a workout'])
    expect(filterCommands(all, 'lab done').map((x) => x.label)).toEqual(['Mark done: Lab report'])
  })
  it('keeps the safe built-in order, but puts labels that start with the word first', () => {
    expect(filterCommands(all, 'lab').map((x) => x.label)).toEqual(['Start focus: Lab report', 'Mark done: Lab report'])
    expect(filterCommands(all, 'mark').map((x) => x.label)).toEqual(['Mark done: Lab report'])
    expect(filterCommands([c('Go to Life'), c('Life check-in')], 'life').map((x) => x.label)).toEqual(['Life check-in', 'Go to Life'])
  })
})
