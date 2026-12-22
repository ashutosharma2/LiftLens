import { describe, expect, it } from 'vitest'
import { SAMPLES, sampleHistory } from '../dev/sampleHistory'
import { caption, verdict } from './words'

const NOW = new Date(2026, 11, 20, 12)
const historyOf = (rows: (typeof SAMPLES)[string]) => sampleHistory(rows, NOW)
const latest = (rows: (typeof SAMPLES)[string]) => {
  const history = historyOf(rows)
  return { history, item: history.measurements.at(-1)! }
}
const longDay = (timestamp: string, year = false) =>
  new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) })

describe('verdict', () => {
  it('names a change by its size and the date it is measured from', () => {
    const { history, item } = latest([[30, 1.6], [2, 1.72]])
    const then = longDay(history.measurements[0].timestamp)
    const { headline, detail } = verdict(history, item)
    expect(headline).toBe(`Up 7.5% since ${then}`)
    expect(detail).toBe('Your shoulders are 1.72 times as wide as your waist. Repeat photos of the same body vary by about 6.2%, so this counts as a change.')
  })

  it('says the same thing about a fall, without calling it worse', () => {
    const { history, item } = latest([[30, 1.7], [2, 1.55]])
    const { headline, detail } = verdict(history, item)
    expect(headline).toMatch(/^Down 8\.8% since /)
    expect(detail).toContain('so this counts as a change')
  })

  it('says why a small change does not count', () => {
    const { history, item } = latest([[30, 1.6], [2, 1.64]])
    const then = longDay(history.measurements[0].timestamp)
    const { headline, detail } = verdict(history, item)
    expect(headline).toBe(`No clear change since ${then}`)
    expect(detail).toBe(`Your shoulders are 1.64 times as wide as your waist, 2.5% more than on ${then}. Repeat photos of the same body vary by about 6.2%, so that's too small to count.`)
  })

  it('does not call an identical reading more or less', () => {
    const { history, item } = latest([[30, 1.6], [2, 1.6]])
    expect(verdict(history, item).detail).toMatch(/, the same as on [^.]+\.$/)
  })

  it('gives the year when the baseline is from another one', () => {
    const { history, item } = latest([[400, 1.6], [2, 1.72]])
    expect(verdict(history, item).headline).toBe(`Up 7.5% since ${longDay(history.measurements[0].timestamp, true)}`)
  })

  it("compares with the baseline of the check-in's own method, not the first check-in ever", () => {
    const { history, item } = latest([[96, 1.784, 'earlier'], [30, 1.6], [2, 1.72]])
    expect(verdict(history, item).headline).toBe(`Up 7.5% since ${longDay(history.measurements[1].timestamp)}`)
  })

  it("keeps the server's reason for a flagged check-in", () => {
    const { history, item } = latest(SAMPLES.offpose)
    expect(verdict(history, item)).toEqual({ headline: "This one isn't counted", detail: item.score.explanation })
  })

  it('explains a baseline', () => {
    const { history, item } = latest(SAMPLES.first)
    expect(verdict(history, item).headline).toBe('This is your baseline')
  })
})

describe('caption', () => {
  it('is a few neutral words for every kind of check-in', () => {
    const history = historyOf([[96, 1.784, 'earlier'], [60, 1.6], [50, 1.62], [40, 2.041, 'flagged'], [30, 1.72], [20, 1.48]])
    expect(history.measurements.map((item) => caption(history, item))).toEqual([
      'Earlier measuring method',
      'Baseline',
      'No clear change',
      'Not counted',
      'Up 7.5%',
      'Down 7.5%',
    ])
  })
})
