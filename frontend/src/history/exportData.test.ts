import { describe, expect, it } from 'vitest'
import { sampleHistory } from '../dev/sampleHistory'
import { toCsv, toJson } from './exportData'

const history = sampleHistory(
  [
    [14, 1.6],
    [7, 1.68],
    [0, 2.1, 'flagged'],
  ],
  new Date('2026-12-12T12:00:00Z'),
)

describe('export', () => {
  it('writes one CSV line per check-in, with changes only where the server scored one', () => {
    const [header, baseline, scored, flagged, end] = toCsv(history).split('\n')
    expect(header.split(',')).toHaveLength(7)
    expect(baseline).toBe('2026-11-28T11:00:00.000Z,1.6,baseline,,,ok,2026-10-posemask-v2')
    expect(scored.split(',').slice(1, 3)).toEqual(['1.68', 'no_clear_change'])
    expect(Number(scored.split(',')[3])).toBeCloseTo(5)
    expect(flagged).toBe('2026-12-12T11:00:00.000Z,2.1,flagged,,,too_wide,2026-10-posemask-v2')
    expect(end).toBe('')
  })

  it('writes the API response unchanged as JSON', () => {
    expect(JSON.parse(toJson(history))).toEqual(history)
  })
})
