import { describe, expect, it } from 'vitest'
import { labelled, ratioAxis } from './chartScale'

describe('ratioAxis', () => {
  it('shows the whole noise band even when every value is inside it', () => {
    const { min, max } = ratioAxis([1.6, 1.61, 1.59], 1.6, 0.062)
    expect(min).toBeLessThan(1.6 * (1 - 0.062))
    expect(max).toBeGreaterThan(1.6 * (1 + 0.062))
    // The wobble takes up a small part of the axis.
    expect((1.61 - 1.59) / (max - min)).toBeLessThan(0.1)
  })

  it('has a few round ticks inside the axis', () => {
    for (const values of [[1.6], [1.2, 2.6], [1.6, 1.9]]) {
      const { min, max, ticks } = ratioAxis(values, values[0], 0.062)
      expect(ticks.length).toBeGreaterThanOrEqual(2)
      expect(ticks.length).toBeLessThanOrEqual(6)
      for (const tick of ticks) {
        expect(tick).toBeGreaterThanOrEqual(min)
        expect(tick).toBeLessThanOrEqual(max)
      }
    }
  })
})

describe('labelled', () => {
  it('keeps the ends and drops labels that would touch', () => {
    expect(labelled([0, 20, 100, 190, 200], 60)).toEqual([0, 2, 4])
    expect(labelled([0, 30], 60)).toEqual([1])
    expect(labelled([50], 60)).toEqual([0])
  })
})
