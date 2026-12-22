// What goes where on a check-in's poster (ADR-014). Pure, so it's unit-tested,
// and it says nothing about how the poster is drawn.
//
// The two strips are the two measured widths, to scale: the waist strip is one
// waist long and the shoulder strip as many waists as the ratio. The layout and
// colours come from the server's status and never from the browser's own maths.
import type { HistoryItem, ScoreStatus } from '../api/client'
import { DIGIT_HEIGHT, DIGITS } from './digits'

export type Colour = 'paper' | 'ink' | 'red' | 'blue' | 'yellow'

export const WIDTH = 300
export const HEIGHT = 400
const MARGIN = 12
/** Letter-spacing of the number, in font units. */
const TRACKING = -40
/** The strips share one scale up to this ratio, so posters can be compared; a wider one shrinks to fit. */
const ROOM_FOR = 1.9

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Strip extends Rect {
  label: 'Shoulders' | 'Waist'
  /** Ten marks to a waist, cut into the strip. Their distance from its left end. */
  ticks: { at: number; size: 'whole' | 'half' | 'tenth' }[]
}

export interface PosterNumber {
  digits: { d: string; x: number }[]
  /** Where the number's bottom left corner goes, and how it's turned and scaled from font units. */
  x: number
  y: number
  turned: boolean
  scale: number
  colour: Colour
}

export interface PosterDesign {
  ground: Colour
  strips: { shoulders: Strip; waist: Strip; colour: Colour; outlined: boolean }
  /** How far the shoulders have moved since the baseline, one piece at each end of the strip. */
  change: { pieces: [Rect, Rect]; colour: Colour; missing: boolean } | null
  number: PosterNumber
  /** A line through the number of a check-in that isn't counted. */
  strike: Colour | null
}

export interface PosterInput {
  ratio: number
  status: ScoreStatus
  /** The ratio it's compared with, when it is compared. */
  baseline?: number
  /** Check-in number. Odd and even ones of the same status get different layouts. */
  number: number
}

/** What a check-in's poster is drawn from. */
export function posterInput(item: HistoryItem, number: number): PosterInput {
  return { ratio: item.shoulderToWaist, status: item.score.status, baseline: item.score.inputs.baseline, number }
}

/** The digits of a ratio in a row, and the width of their ink. */
export function setNumber(text: string): { digits: { d: string; x: number }[]; width: number } {
  const chars = [...text].map((char) => DIGITS[char])
  let x = -chars[0].left
  const digits = chars.map((digit) => {
    const at = x
    x += digit.advance + TRACKING
    return { d: digit.d, x: at }
  })
  return { digits, width: digits[digits.length - 1].x + chars[chars.length - 1].right }
}

/** The number at a given length, along the bottom of a box or up its left side. */
function number(ratio: number, length: number, x: number, y: number, colour: Colour, turned = false): PosterNumber {
  const { digits, width } = setNumber(ratio.toFixed(2))
  return { digits, x, y, turned, scale: length / width, colour }
}

function strip(label: Strip['label'], waists: number, unit: number, centre: number, y: number, height: number): Strip {
  const width = waists * unit
  const ticks: Strip['ticks'] = []
  // Not at the very end, where a mark would only trim the strip.
  for (let i = 1; i < waists * 10 - 0.05; i++) {
    ticks.push({ at: (i * unit) / 10, size: i % 10 === 0 ? 'whole' : i % 5 === 0 ? 'half' : 'tenth' })
  }
  return { label, x: centre - width / 2, y, width, height, ticks }
}

/** Both strips on one centre line, the way the body is measured. */
function strips(ratio: number, box: { left: number; right: number }, tops: [number, number], height: number, baseline = 0) {
  const unit = (box.right - box.left) / Math.max(ratio, baseline, ROOM_FOR)
  const centre = (box.left + box.right) / 2
  return {
    unit,
    shoulders: strip('Shoulders', ratio, unit, centre, tops[0], height),
    waist: strip('Waist', 1, unit, centre, tops[1], height),
  }
}

const ACROSS = { left: MARGIN, right: WIDTH - MARGIN }
const FULL = ACROSS.right - ACROSS.left

export function posterDesign({ ratio, status, baseline, number: count }: PosterInput): PosterDesign {
  const even = count % 2 === 0

  if (status === 'flagged') {
    // Strips in outline and the number struck out: measured, not counted.
    const { shoulders, waist } = strips(ratio, ACROSS, [186, 302], 72)
    return {
      ground: 'yellow',
      strips: { shoulders, waist, colour: 'ink', outlined: true },
      change: null,
      number: number(ratio, FULL, ACROSS.left, 96, 'ink'),
      strike: 'red',
    }
  }

  if (status === 'increased' || status === 'decreased') {
    // The same layout either way: the app doesn't call one of them good.
    const { shoulders, waist, unit } = even
      ? strips(ratio, ACROSS, [40, 168], 88, baseline)
      : strips(ratio, ACROSS, [168, 296], 88, baseline)
    return {
      ground: even ? 'red' : 'paper',
      strips: { shoulders, waist, colour: even ? 'paper' : 'ink', outlined: false },
      change: baseline === undefined ? null : { ...sinceBaseline(shoulders, ratio, baseline, unit), colour: even ? 'ink' : 'red' },
      number: even ? number(ratio, FULL, ACROSS.left, HEIGHT - 14, 'ink') : number(ratio, FULL, ACROSS.left, 96, 'red'),
      strike: null,
    }
  }

  if (status === 'no_clear_change') {
    if (even) {
      const length = HEIGHT - 2 * MARGIN
      const { shoulders, waist } = strips(ratio, { left: 134, right: ACROSS.right }, [40, 236], 152)
      return {
        ground: 'blue',
        strips: { shoulders, waist, colour: 'paper', outlined: false },
        change: null,
        number: number(ratio, length, MARGIN + (length / setNumber(ratio.toFixed(2)).width) * DIGIT_HEIGHT, HEIGHT - MARGIN, 'paper', true),
        strike: null,
      }
    }
    const { shoulders, waist } = strips(ratio, ACROSS, [168, 296], 88)
    return {
      ground: 'paper',
      strips: { shoulders, waist, colour: 'blue', outlined: false },
      change: null,
      number: number(ratio, FULL, ACROSS.left, 96, 'ink'),
      strike: null,
    }
  }

  const { shoulders, waist } = strips(ratio, ACROSS, [40, 168], 88)
  return {
    ground: 'paper',
    strips: { shoulders, waist, colour: 'ink', outlined: false },
    change: null,
    number: number(ratio, FULL, ACROSS.left, HEIGHT - 14, 'ink'),
    strike: null,
  }
}

/** The difference from the baseline, half at each end: extra length inside the strip, or missing length outside it. */
function sinceBaseline(shoulders: Strip, ratio: number, baseline: number, unit: number): { pieces: [Rect, Rect]; missing: boolean } {
  const missing = baseline > ratio
  const width = (Math.abs(ratio - baseline) * unit) / 2
  const { x, y, height } = shoulders
  const end = x + shoulders.width
  return {
    missing,
    pieces: missing
      ? [
          { x: x - width, y, width, height },
          { x: end, y, width, height },
        ]
      : [
          { x, y, width, height },
          { x: end - width, y, width, height },
        ],
  }
}
