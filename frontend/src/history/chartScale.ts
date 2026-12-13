// Axis maths for the trend chart. Pure, so it's unit-tested.

const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]

export interface RatioAxis {
  min: number
  max: number
  ticks: number[]
}

/**
 * The ratio axis always shows the whole noise band with room around it, so
 * wobble inside the band can't be blown up to look like progress.
 */
export function ratioAxis(values: number[], baseline: number, noiseThreshold: number): RatioAxis {
  const band = baseline * noiseThreshold
  const min = Math.min(...values, baseline - band) - band * 0.6
  const max = Math.max(...values, baseline + band) + band * 0.6
  const step = STEPS.find((s) => (max - min) / s <= 5) ?? STEPS[STEPS.length - 1]
  const ticks: number[] = []
  for (let k = Math.ceil(min / step); k * step <= max; k++) ticks.push(+(k * step).toFixed(2))
  return { min, max, ticks }
}

/** Which labels fit along the time axis: the last, the first, then any that keep their distance. */
export function labelled(positions: number[], gap: number): number[] {
  const last = positions.length - 1
  const kept = last > 0 && positions[last] - positions[0] < gap ? [last] : last > 0 ? [0, last] : [0]
  for (let i = 1; i < last; i++) {
    if (kept.every((k) => Math.abs(positions[k] - positions[i]) >= gap)) kept.push(i)
  }
  return kept.sort((a, b) => a - b)
}
