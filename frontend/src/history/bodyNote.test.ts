import { describe, expect, it } from 'vitest'
import type { Score, ScoreStatus } from '../api/client'
import { bodyChange, bodyNote } from './bodyNote'

const score = (status: ScoreStatus, value: number): Score => ({ name: 'x', value, status, formula: '', inputs: {}, explanation: '' })

describe('bodyChange', () => {
  it("uses the server's percentage since the baseline", () => {
    expect(bodyChange(score('increased', 7.4))).toBe(7.4)
    expect(bodyChange(score('no_clear_change', -1.2))).toBe(-1.2)
  })

  it('is no change for a baseline, whose value is the ratio itself', () => {
    expect(bodyChange(score('baseline', 1.6))).toBe(0)
  })

  it('draws nothing from a flagged check-in', () => {
    expect(bodyChange(score('flagged', 2.04))).toBeNull()
  })
})

describe('bodyNote', () => {
  it.each([
    ['increased', 7.44, '7.4% wider'],
    ['decreased', -8.1, '8.1% narrower'],
    ['no_clear_change', 0.01, 'the same as at your baseline'],
    ['increased', 40, 'stop at 14% wider'],
    ['decreased', -40, 'stop at 12% narrower'],
    ['flagged', 2.04, "isn't compared"],
    ['baseline', 1.6, 'In later check-ins'],
  ] as const)('%s %f says "%s", and that the body is an example', (status, value, text) => {
    const note = bodyNote(score(status, value))
    expect(note).toContain(text)
    expect(note).toContain('an example body, not yours')
  })

  it('says when a change is inside the noise band, and only then', () => {
    expect(bodyNote(score('no_clear_change', 2.3))).toContain('noise band')
    expect(bodyNote(score('increased', 7.4))).not.toContain('noise band')
  })
})
