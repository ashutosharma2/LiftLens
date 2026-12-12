import { describe, expect, it } from 'vitest'
import { SAMPLES, sampleHistory } from '../dev/sampleHistory'
import { baselineOf, checkInAt, checkInNumber, comparable, inputRows, previousScored, scoreBetween } from './report'

// Earlier method, then: baseline, 2 scored, flagged, then 6 more scored.
const history = sampleHistory(SAMPLES.full, new Date('2026-12-12T12:00:00Z'))
const [earlier, baseline, second, third, flagged, afterFlagged] = history.measurements

describe('check-in numbers', () => {
  it('count from 1, oldest first, and lead back to the same check-in', () => {
    expect(checkInNumber(history, earlier)).toBe(1)
    for (const item of history.measurements) {
      expect(checkInAt(history, String(checkInNumber(history, item)))).toBe(item)
    }
  })

  it.each([undefined, '0', '-1', '1.5', 'abc', '99'])('has nothing at %s', (number) => {
    expect(checkInAt(history, number)).toBeNull()
  })
})

describe('what a check-in is compared with', () => {
  it('skips flagged check-ins and earlier methods', () => {
    expect(previousScored(history, afterFlagged)).toBe(third)
    expect(previousScored(history, baseline)).toBeNull()
    expect(previousScored(history, flagged)).toBeNull()
    expect(baselineOf(history, third)).toBe(baseline)
    expect(baselineOf(history, earlier)).toBe(earlier)
    expect(comparable(history)).not.toContain(earlier)
    expect(comparable(history)).not.toContain(flagged)
  })
})

describe('scoreBetween', () => {
  it("returns the server's own score against the baseline or the previous check-in", () => {
    expect(scoreBetween(history, baseline, third)).toBe(third.score)
    expect(scoreBetween(history, third, afterFlagged)).toBe(afterFlagged.sinceLast)
  })

  it('has no score for any other pair, instead of working one out', () => {
    expect(scoreBetween(history, second, afterFlagged)).toBeNull()
    expect(scoreBetween(history, third, third)).toBeNull()
    expect(scoreBetween(history, afterFlagged, second)).toBeNull()
  })
})

describe('inputRows', () => {
  it('names every input and keeps enough decimals to check the sum by hand', () => {
    expect(inputRows(third.score)).toEqual([
      { label: 'This check-in', value: '1.5912' },
      { label: 'Baseline', value: '1.6043' },
      { label: 'Noise band', value: '±6.2%' },
    ])
  })
})
