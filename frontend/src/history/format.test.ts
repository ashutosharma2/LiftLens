import { describe, expect, it } from 'vitest'
import { daysAgo, greeting, noiseLabel } from './format'

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month - 1, day, hour)

describe('daysAgo', () => {
  const now = at(2026, 12, 12, 9)
  it.each([
    [at(2026, 12, 12, 1), 'today'],
    [at(2026, 12, 11, 23), 'yesterday'],
    [at(2026, 12, 9), '3 days ago'],
    [at(2026, 11, 28), '2 weeks ago'],
    [at(2026, 9, 1), '3 months ago'],
  ])('%s', (then, expected) => expect(daysAgo(then.toISOString(), now)).toBe(expected))

  it('never counts backwards when a clock is ahead', () => {
    expect(daysAgo(at(2026, 12, 13).toISOString(), now)).toBe('today')
  })
})

describe('greeting', () => {
  it('follows the time of day and uses a name when there is one', () => {
    expect(greeting(at(2026, 12, 12, 8), 'Ashu')).toBe('Good morning, Ashu')
    expect(greeting(at(2026, 12, 12, 15), '')).toBe('Good afternoon')
    expect(greeting(at(2026, 12, 12, 23), '')).toBe('Good evening')
    expect(greeting(at(2026, 12, 12, 3), '')).toBe('Good evening')
  })
})

describe('noiseLabel', () => {
  it('shows the server threshold as a percent', () => {
    expect(noiseLabel(0.062)).toBe('±6.2%')
    expect(noiseLabel(0.02)).toBe('±2%')
  })
})
