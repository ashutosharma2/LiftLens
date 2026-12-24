// The calibration recipe (docs/scoring.md): turns repeat readings of an
// unchanged body into the noise threshold and the pose tolerance. Same maths
// as dev/noise.py, so the page and typed-in readings give the same answer.
import type { FrontMeasurements } from "./maths";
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

/** The numbers the arm-angle sweep fits, in the order they're printed (docs/arm-angle-sweep.md). */
export type PerSide = Pick<
  FrontMeasurements,
  "leftArmAngleDeg" | "rightArmAngleDeg" | "leftShoulderHalfPx" | "rightShoulderHalfPx" | "waistWidthPx" | "torsoTiltDeg"
>;

/**
 * One tab-separated row per photo, to copy into a spreadsheet or a script.
 * Left and right are the person's own. The waist is there because pixel widths
 * change with camera distance and only half ÷ waist doesn't; the two halves
 * over the waist make the photo's ratio.
 */
export function perSideTable(photos: { name: string; measurements: PerSide }[]): string {
  const rows = photos.map(({ name, measurements: m }) =>
    [
      m.leftArmAngleDeg.toFixed(2),
      m.rightArmAngleDeg.toFixed(2),
      m.leftShoulderHalfPx,
      m.rightShoulderHalfPx,
      m.waistWidthPx,
      m.torsoTiltDeg.toFixed(2),
      name,
    ].join("\t"),
  );
  return [["armL", "armR", "halfL", "halfR", "waist", "tilt", "photo"].join("\t"), ...rows].join("\n");
}
