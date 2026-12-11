import { describe, expect, it } from "vitest";
import { noiseThreshold, poseTolerance } from "./calibration";

// The app's own readings of the 2026-12-11 session (docs/scoring.md).
const RATIOS = [1.591, 1.534, 1.638, 1.602, 1.687, 1.631, 1.57, 1.674, 1.714, 1.6, 1.546, 1.529];
const ANGLES = [10.9, 9.2, 10.8, 8.5, 10.6, 10.7, 10.8, 10.7, 11.8, 11.8, 11.0, 9.5];

describe("calibration recipe", () => {
  it("gives the deployed threshold for three-photo check-ins, as dev/noise.py does", () => {
    const r = noiseThreshold(RATIOS);
    expect(r.sd).toBeCloseTo(0.0378, 4);
    expect(r.threshold).toBe(0.062);
  });

  it("gives the single-photo threshold when a check-in is one photo", () => {
    expect(noiseThreshold(RATIOS, 1).threshold).toBe(0.107);
    // The 2026-10-15 calibration, one photo per check-in: ±2.4%.
    const october = [1.91, 1.89, 1.92, 1.9, 1.93, 1.88, 1.91, 1.9, 1.92, 1.89];
    expect(noiseThreshold(october, 1).threshold).toBe(0.024);
  });

  it("rounds up to the nearest 0.1% without float fuzz adding a step", () => {
    // SD chosen so 2 × √2 × SD is exactly 2.5%.
    const sd = 0.025 / (2 * Math.SQRT2);
    expect(noiseThreshold([1 - sd / Math.SQRT2, 1 + sd / Math.SQRT2], 1).threshold).toBe(0.025);
  });

  it("gives the pose tolerance in degrees", () => {
    const r = poseTolerance(ANGLES);
    expect(r.sd).toBeCloseTo(0.99, 2);
    expect(r.tolerance).toBe(2.8);
  });

  it("needs at least two readings", () => {
    expect(() => noiseThreshold([1.7])).toThrow();
    expect(() => poseTolerance([10])).toThrow();
  });
});
