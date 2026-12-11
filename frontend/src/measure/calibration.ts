// The calibration recipe (docs/scoring.md): turns repeat readings of an
// unchanged body into the noise threshold and the pose tolerance. Same maths
// as dev/noise.py, so the page and typed-in readings give the same answer.
import { PHOTOS_PER_CHECKIN } from "./photoSet";

/** How many gap wobbles a change must exceed. */
export const MARGIN = 2;

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Sample standard deviation (divides by n - 1). */
function sampleSd(values: number[]): number {
  if (values.length < 2) throw new Error("Need at least 2 readings");
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1));
}

/** Rounds up to a whole number of steps, ignoring float fuzz like 0.0250000001. */
function roundUp(value: number, step: number): number {
  return Math.ceil(Number((value / step).toFixed(6))) * step;
}

/**
 * Noise threshold from repeat ratios: one photo's SD as a fraction of the
 * mean, ÷ √N for a check-in of N photos, × √2 for the gap between two
 * check-ins, × MARGIN, rounded up to the nearest 0.1%.
 */
export function noiseThreshold(ratios: number[], perCheckIn = PHOTOS_PER_CHECKIN) {
  const sd = sampleSd(ratios) / mean(ratios);
  const raw = (MARGIN * Math.SQRT2 * sd) / Math.sqrt(perCheckIn);
  return { sd, raw, threshold: Number(roundUp(raw, 0.001).toFixed(3)) };
}

/** Pose tolerance from repeat arm angles: MARGIN × the gap SD between two photos, rounded up to 0.1°. */
export function poseTolerance(angles: number[]) {
  const sd = sampleSd(angles);
  const raw = MARGIN * Math.SQRT2 * sd;
  return { sd, raw, tolerance: Number(roundUp(raw, 0.1).toFixed(1)) };
}
