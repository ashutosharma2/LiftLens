// The numbers behind the anatomical figure: how big his side delts are for a
// change, where the two measured lines end, and which picture shows an angle.
// body.json is written together with the pictures (ADR-012). Pure, so it's
// unit-tested.
import type { RegionId } from '../history/regions'
import data from './body.json'

export const WIDTH = 460
export const HEIGHT = 940
/** Pictures of one full turn. */
export const FRAMES = 48

/** The muscle groups in the order the pictures store them: three to a mask, red, green, blue. */
export const MUSCLES: readonly RegionId[] = ['shoulders', 'waist', 'abs', 'chest', 'back', 'arms', 'quads', 'hamstrings', 'calves']

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

/** [delt growth in metres, the figure's own shoulder-to-waist ratio], smallest first. */
const TABLE = data.ratios as [number, number][]
const [SMALLEST, LARGEST] = data.sizes

function ratioAt(growth: number): number {
  const i = clamp(TABLE.findIndex(([g]) => g >= growth), 1, TABLE.length - 1)
  const [g0, r0] = TABLE[i - 1]
  const [g1, r1] = TABLE[i]
  return lerp(r0, r1, (growth - g0) / (g1 - g0))
}

function growthAt(ratio: number): number {
  const i = clamp(TABLE.findIndex(([, r]) => r >= ratio), 1, TABLE.length - 1)
  const [g0, r0] = TABLE[i - 1]
  const [g1, r1] = TABLE[i]
  return lerp(g0, g1, (ratio - r0) / (r1 - r0))
}

/** The figure's own shoulder-to-waist ratio as sculpted, and the range its side delts can take it through. */
export const NORMAL_RATIO = ratioAt(0)
export const MIN_RATIO = ratioAt(SMALLEST)
export const MAX_RATIO = ratioAt(LARGEST)

/** The percent change that gives the figure this ratio. */
export function changeFor(ratio: number): number {
  return (ratio / NORMAL_RATIO - 1) * 100
}

/** The biggest fall and rise the figure can show, in percent. */
export const MIN_CHANGE = changeFor(MIN_RATIO)
export const MAX_CHANGE = changeFor(MAX_RATIO)

/**
 * How far his side delts go for a change in percent: 0 is the figure as
 * sculpted, 1 the largest picture and -1 the smallest. His ratio changes by the
 * same percentage as the person's, because his waist never moves.
 */
export function deltSize(changePercent: number): number {
  const change = clamp(changePercent, MIN_CHANGE, MAX_CHANGE)
  const growth = growthAt(NORMAL_RATIO * (1 + change / 100))
  return clamp(growth > 0 ? growth / LARGEST : -growth / SMALLEST, -1, 1)
}

export interface Line {
  y: number
  left: number
  right: number
  /** The outermost edge of the body on this row, arms included: where a label has room. */
  bodyEdge: number
}

/** The shoulder line from the front, for a delt size. It ends where the body ends. */
export function shoulderLine(size: number): Line {
  const { y, normal, large, small } = data.shoulders
  const end = size > 0 ? large : small
  const t = Math.abs(size)
  const right = lerp(normal[1], end[1], t)
  return { y, left: lerp(normal[0], end[0], t), right, bodyEdge: right }
}

export const WAIST_LINE: Line = {
  y: data.waist.y,
  left: data.waist.normal[0],
  right: data.waist.normal[1],
  bodyEdge: data.waist.bodyEdge,
}

/** The strip of the picture the delts can reach, and the furthest any pixel moves, as shares of the picture. */
export const BAND: [number, number] = [data.band[0] / HEIGHT, data.band[1] / HEIGHT]
export const SPAN: [number, number] = [data.span[0] / WIDTH, data.span[1] / HEIGHT]

/** The picture that shows an angle. 0 is the front, 180 the back; any number of turns is fine. */
export function frameAt(angle: number): number {
  return ((Math.round((angle / 360) * FRAMES) % FRAMES) + FRAMES) % FRAMES
}

/** The same direction as `target`, reached from `from` by the shorter way round. */
export function nearestTurn(from: number, target: number): number {
  const apart = (((target - from) % 360) + 540) % 360
  return from + apart - 180
}

/** How much of the front is in view: 1 from the front, 0 once he has turned his back. */
export function frontness(angle: number): number {
  const t = clamp((Math.cos((angle * Math.PI) / 180) + 0.1) / 0.45, 0, 1)
  return t * t * (3 - 2 * t)
}

/** The strongest muscle group in a set of mask values (0 to 255, in MUSCLES order), or null on skin and shorts. */
export function strongest(values: readonly number[]): RegionId | null {
  const best = values.reduce((top, value, i) => (value > values[top] ? i : top), 0)
  return values[best] > 60 ? MUSCLES[best] : null
}
