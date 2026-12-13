// The body drawn from a score. Units are waist widths: the waist row is exactly
// 1 wide and the shoulder row exactly `ratio` wide, so the figure can't flatter
// or exaggerate anyone. Every other row is a generic body, because the waist and
// shoulders are the only widths LiftLens measures. Pure, so it's unit-tested.
import { WAIST_FRACTION } from '../measure/maths'

/** Left and right edge of one part of the body on one row, in waist widths from the centre. */
export type Span = readonly [left: number, right: number]

/** Height from the top of the head to mid-thigh, in waist widths. */
export const FIGURE_HEIGHT = 3.7
/** Widest figure the drawing leaves room for, in waist widths. */
export const FIGURE_WIDTH = 2.6

// Rows, as a share of the figure's height from the top.
export const SHOULDER_Y = 0.262
const HIP_Y = 0.655
/** The same rule the app measures with: part of the way from the shoulders to the hips. */
export const WAIST_Y = SHOULDER_Y + WAIST_FRACTION * (HIP_Y - SHOULDER_Y)
const HEAD_END = 0.15
const ARMPIT_Y = 0.335
const HAND_END = 0.77
const CROTCH_Y = 0.705

type Key = readonly [y: number, value: number]

/** Smooth curve through the keys that never overshoots between them (monotone cubic). */
export function curve(keys: readonly Key[], at: number): number {
  const last = keys.length - 1
  if (at <= keys[0][0]) return keys[0][1]
  if (at >= keys[last][0]) return keys[last][1]
  let i = 0
  while (at > keys[i + 1][0]) i++

  const slope = (k: number) => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0])
  const tangent = (k: number) => {
    if (k === 0) return slope(0)
    if (k === last) return slope(last - 1)
    const before = slope(k - 1)
    const after = slope(k)
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  }

  const [x0, y0] = keys[i]
  const [x1, y1] = keys[i + 1]
  const h = x1 - x0
  const t = (at - x0) / h
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * tangent(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * tangent(i + 1)
  )
}

/** The body's parts on one row (0 = top of the head, 1 = mid-thigh), left to right. */
export function rowSpans(y: number, ratio: number): Span[] {
  const shoulder = ratio / 2
  // Upper chest under the arms: follows the shoulders part of the way, never narrower than the waist.
  const chest = 0.5 + Math.max(0, shoulder - 0.5) * 0.42

  if (y < ARMPIT_Y) {
    const inHead = y < HEAD_END ? 0.27 * Math.sqrt(Math.max(0, 1 - ((y - HEAD_END / 2) / (HEAD_END / 2)) ** 2)) : 0
    const neck =
      y > 0.12
        ? curve(
            [
              [0.12, 0.17],
              [0.17, 0.18],
              [0.2, 0.24],
              [0.222, shoulder * 0.66],
              [0.24, shoulder * 0.9],
              [SHOULDER_Y, shoulder],
              [0.3, shoulder * 1.01],
              [ARMPIT_Y, shoulder * 0.995],
            ],
            y,
          )
        : 0
    const half = Math.max(inHead, neck)
    return half > 0 ? [[-half, half]] : []
  }

  const torso = curve(
    [
      [ARMPIT_Y, chest],
      [0.39, chest * 0.985],
      [WAIST_Y, 0.5],
      [HIP_Y, 0.585],
      [0.74, 0.6],
      [1, 0.5],
    ],
    y,
  )

  const body: Span[] = []
  if (y < CROTCH_Y) {
    body.push([-torso, torso])
  } else {
    const gap = curve(
      [
        [CROTCH_Y, 0.004],
        [0.75, 0.025],
        [1, 0.07],
      ],
      y,
    )
    body.push([-torso, -gap], [gap, torso])
  }

  if (y >= HAND_END) return body
  const t = (y - ARMPIT_Y) / (HAND_END - ARMPIT_Y)
  const arm = Math.min(0.24, Math.max(0.12, shoulder - chest - 0.02))
  // Arms hang slightly away from the body: the pose a check-in asks for.
  const inner =
    chest +
    curve(
      [
        [0, 0.02],
        [0.45, 0.09],
        [1, 0.23],
      ],
      t,
    )
  const thickness =
    arm *
    curve(
      [
        [0, 1],
        [0.16, 1.04],
        [0.42, 0.78],
        [0.52, 0.84],
        [0.8, 0.5],
        [0.88, 0.58],
        [0.96, 0.46],
        [1, 0.1],
      ],
      t,
    )
  return [[-inner - thickness, -inner], ...body, [inner, inner + thickness]]
}

export interface RowLabel {
  /** The row it names, as a share of the figure's height. */
  y: number
  /** Its width in pixels, with the gap before it. */
  width: number
}

/**
 * Where the figure goes in a drawing of this size: pixels per waist width, and
 * its middle. Centred, unless that would cut off a row's name on the right;
 * then it moves left, and shrinks only if moving isn't enough.
 */
export function placeFigure(width: number, height: number, ratio: number, labels: readonly RowLabel[] = []): { scale: number; centre: number } {
  let scale = Math.min(height / FIGURE_HEIGHT, width / FIGURE_WIDTH)
  // The hands are the widest part, unless the shoulders are.
  const reach = Math.max(ratio / 2, -rowSpans(HAND_END - 0.02, ratio)[0][0])
  const rows = labels.map((label) => ({ edge: rowSpans(label.y, ratio).at(-1)![1], width: label.width }))
  for (const row of rows) scale = Math.min(scale, (width - row.width) / (reach + row.edge))
  const centre = Math.min(width / 2, ...rows.map((row) => width - row.width - row.edge * scale))
  return { scale, centre }
}
