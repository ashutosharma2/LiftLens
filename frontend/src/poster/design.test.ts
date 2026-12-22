import { describe, expect, it } from 'vitest'
import type { ScoreStatus } from '../api/client'
import { type Colour, HEIGHT, posterDesign, type PosterInput, setNumber, WIDTH } from './design'
import { DIGIT_HEIGHT } from './digits'

const STATUSES: ScoreStatus[] = ['baseline', 'no_clear_change', 'increased', 'decreased', 'flagged']
/** The API's plausible range and everyday values in between. */
const RATIOS = [0.8, 1, 1.11, 1.3, 1.6, 1.72, 1.9, 2.04, 2.44, 3]

const every = STATUSES.flatMap((status) =>
  RATIOS.flatMap((ratio) =>
    [1, 2].map((number): PosterInput => ({ ratio, status, number, baseline: status === 'decreased' ? ratio * 1.1 : ratio / 1.1 })),
  ),
)

/** The box the number's ink fills on the poster. */
function numberBox({ ratio, ...rest }: PosterInput) {
  const { number } = posterDesign({ ratio, ...rest })
  const length = setNumber(ratio.toFixed(2)).width * number.scale
  const tall = DIGIT_HEIGHT * number.scale
  return number.turned
    ? { left: number.x - tall, right: number.x, top: number.y - length, bottom: number.y }
    : { left: number.x, right: number.x + length, top: number.y - tall, bottom: number.y }
}

describe('poster', () => {
  it('draws the two strips at the measured ratio, whatever the layout', () => {
    for (const input of every) {
      const { shoulders, waist } = posterDesign(input).strips
      expect(shoulders.width / waist.width).toBeCloseTo(input.ratio, 10)
      expect(shoulders.x + shoulders.width / 2).toBeCloseTo(waist.x + waist.width / 2, 10)
    }
  })

  it('keeps the strips and the number on the poster and off each other', () => {
    for (const input of every) {
      const { strips } = posterDesign(input)
      const box = numberBox(input)
      expect(box.left).toBeGreaterThanOrEqual(8)
      expect(box.right).toBeLessThanOrEqual(WIDTH - 8)
      expect(box.top).toBeGreaterThanOrEqual(8)
      expect(box.bottom).toBeLessThanOrEqual(HEIGHT - 8)
      for (const { x, y, width, height } of [strips.shoulders, strips.waist]) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x + width).toBeLessThanOrEqual(WIDTH)
        expect(y + height).toBeLessThanOrEqual(HEIGHT)
        const apart = x >= box.right || x + width <= box.left || y >= box.bottom || y + height <= box.top
        expect(apart, JSON.stringify(input)).toBe(true)
      }
    }
  })

  it('uses one scale for every ratio up to 1.9, so posters of one layout can be compared', () => {
    const waistAt = (ratio: number) => posterDesign({ ratio, status: 'baseline', number: 1 }).strips.waist.width
    expect(waistAt(1.3)).toBe(waistAt(1.9))
    expect(waistAt(2.5)).toBeLessThan(waistAt(1.9))
  })

  it('marks the change since the baseline at both ends of the shoulder strip', () => {
    const grown = posterDesign({ ratio: 1.72, status: 'increased', baseline: 1.6, number: 2 })
    const waist = grown.strips.waist.width
    expect(grown.change!.missing).toBe(false)
    expect((grown.change!.pieces[0].width + grown.change!.pieces[1].width) / waist).toBeCloseTo(0.12, 10)
    expect(grown.change!.pieces[0].x).toBe(grown.strips.shoulders.x)

    const shrunk = posterDesign({ ratio: 1.5, status: 'decreased', baseline: 1.65, number: 2 })
    expect(shrunk.change!.missing).toBe(true)
    expect(shrunk.change!.pieces[0].x + shrunk.change!.pieces[0].width).toBeCloseTo(shrunk.strips.shoulders.x, 10)
  })

  it('leaves room for the ends a wide baseline had', () => {
    for (const number of [1, 2]) {
      const { pieces } = posterDesign({ ratio: 2.6, status: 'decreased', baseline: 3, number }).change!
      expect(pieces[0].x).toBeGreaterThanOrEqual(12 - 1e-9)
      expect(pieces[1].x + pieces[1].width).toBeLessThanOrEqual(WIDTH - 12 + 1e-9)
    }
  })

  it('gives a rise and a fall the same layout and colours', () => {
    for (const number of [1, 2]) {
      const up = posterDesign({ ratio: 1.6, status: 'increased', baseline: 1.45, number })
      const down = posterDesign({ ratio: 1.6, status: 'decreased', baseline: 1.75, number })
      expect({ ...up, change: up.change!.colour }).toEqual({ ...down, change: down.change!.colour })
    }
  })

  it('strikes out only a flagged check-in', () => {
    for (const input of every) expect(posterDesign(input).strike !== null).toBe(input.status === 'flagged')
  })

  it('looks different for every status', () => {
    const looks = STATUSES.filter((status) => status !== 'decreased').map((status) => {
      const { ground, strips, number, strike } = posterDesign({ ratio: 1.6, status, baseline: 1.5, number: 2 })
      const colours: (Colour | null)[] = [ground, strips.colour, number.colour, strike]
      return colours.join()
    })
    expect(new Set(looks).size).toBe(looks.length)
  })
})
