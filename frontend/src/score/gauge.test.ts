import { describe, expect, it } from 'vitest'
import { gaugeScale } from './gauge'

describe('gaugeScale', () => {
  it('centres the band on no change', () => {
    const scale = gaugeScale(0, 0.062)
    expect(scale.marker).toBe(50)
    expect(50 - scale.bandLeft).toBeCloseTo(scale.bandRight - 50)
  })

  it('puts the marker inside the band exactly when the change is smaller than the noise', () => {
    for (const change of [-6.1, -2, 0, 3.4, 6.1]) {
      const { marker, bandLeft, bandRight } = gaugeScale(change, 0.062)
      expect(marker > bandLeft && marker < bandRight).toBe(true)
    }
    for (const change of [-30, -6.3, 6.3, 12, 80]) {
      const { marker, bandLeft, bandRight } = gaugeScale(change, 0.062)
      expect(marker < bandLeft || marker > bandRight).toBe(true)
    }
  })

  it('keeps large changes on the axis', () => {
    for (const change of [-80, 80]) {
      const { marker } = gaugeScale(change, 0.062)
      expect(marker).toBeGreaterThan(0)
      expect(marker).toBeLessThan(100)
    }
  })
})
