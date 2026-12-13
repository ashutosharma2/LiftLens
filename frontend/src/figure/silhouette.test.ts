import { describe, expect, it } from 'vitest'
import { curve, FIGURE_HEIGHT, placeFigure, rowSpans, SHOULDER_Y, WAIST_Y } from './silhouette'

const RATIOS = [0.9, 1.2, 1.61, 1.9, 2.4]
const ROWS = Array.from({ length: 200 }, (_, i) => i / 199)

/** The torso is the span that crosses the centre. */
const torsoWidth = (y: number, ratio: number) => {
  const torso = rowSpans(y, ratio).find(([left, right]) => left < 0 && right > 0)!
  return torso[1] - torso[0]
}

describe('rowSpans', () => {
  it.each(RATIOS)('draws the shoulder row exactly %f waists wide', (ratio) => {
    const spans = rowSpans(SHOULDER_Y, ratio)
    expect(spans.at(-1)![1] - spans[0][0]).toBeCloseTo(ratio, 6)
    expect(torsoWidth(WAIST_Y, ratio)).toBeCloseTo(1, 6)
  })

  it.each(RATIOS)('is symmetric and never overlaps itself at ratio %f', (ratio) => {
    for (const y of ROWS) {
      const spans = rowSpans(y, ratio)
      spans.forEach(([left, right], i) => {
        expect(right).toBeGreaterThanOrEqual(left)
        const mirror = spans[spans.length - 1 - i]
        expect(left).toBeCloseTo(-mirror[1], 9)
        if (i > 0) expect(left).toBeGreaterThanOrEqual(spans[i - 1][1])
      })
    }
  })

  it('changes only with the ratio, so the same score always draws the same body', () => {
    expect(rowSpans(0.4, 1.61)).toEqual(rowSpans(0.4, 1.61))
    expect(torsoWidth(SHOULDER_Y, 1.7)).toBeGreaterThan(torsoWidth(SHOULDER_Y, 1.6))
  })
})

describe('placeFigure', () => {
  const labels = [
    { y: SHOULDER_Y, width: 76 },
    { y: WAIST_Y, width: 50 },
  ]

  it('centres the figure and fills the height when nothing needs room', () => {
    expect(placeFigure(600, 400, 1.6)).toEqual({ scale: 400 / FIGURE_HEIGHT, centre: 300 })
    expect(placeFigure(600, 400, 1.6, labels).centre).toBe(300)
  })

  it.each([
    [356, 540, 1.74], // the sign-in page on a laptop
    [390, 384, 2.04], // a flagged check-in on a phone
    [320, 384, 2.04],
    [240, 384, 2.4],
  ])('keeps the whole body and both names inside %i x %i at ratio %f', (width, height, ratio) => {
    const { scale, centre } = placeFigure(width, height, ratio, labels)
    for (const label of labels) {
      expect(centre + rowSpans(label.y, ratio).at(-1)![1] * scale + label.width).toBeLessThanOrEqual(width + 1e-6)
    }
    for (const y of ROWS) {
      const spans = rowSpans(y, ratio)
      if (spans.length) expect(centre + spans[0][0] * scale).toBeGreaterThanOrEqual(-2)
    }
  })
})

describe('curve', () => {
  it('passes through its keys, holds its ends and stays between neighbours', () => {
    const keys = [
      [0, 1],
      [1, 3],
      [2, 2],
    ] as const
    expect(curve(keys, 1)).toBeCloseTo(3)
    expect(curve(keys, -5)).toBe(1)
    expect(curve(keys, 9)).toBe(2)
    for (let x = 0; x <= 1; x += 0.05) {
      expect(curve(keys, x)).toBeGreaterThanOrEqual(1 - 1e-9)
      expect(curve(keys, x)).toBeLessThanOrEqual(3 + 1e-9)
    }
  })
})
