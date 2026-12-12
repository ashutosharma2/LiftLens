// Where a change sits next to the noise band. Pure, so it's unit-tested.

export interface GaugeScale {
  /** The axis runs from -limit to +limit, in percent. */
  limit: number
  /** Positions along the axis, 0 to 100. */
  bandLeft: number
  bandRight: number
  marker: number
}

/**
 * The band always takes up a good part of the axis, so a change inside it looks
 * as small as it is. The axis only grows when a change needs the room.
 */
export function gaugeScale(changePercent: number, noiseThreshold: number): GaugeScale {
  const band = noiseThreshold * 100
  const limit = Math.max(band * 2.5, Math.abs(changePercent) * 1.2)
  const at = (percent: number) => 50 + (percent / limit) * 50
  return { limit, bandLeft: at(-band), bandRight: at(band), marker: at(changePercent) }
}
