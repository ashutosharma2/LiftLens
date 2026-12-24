import { describe, expect, it } from "vitest";
import { noiseThreshold, perSideTable, poseTolerance } from "./calibration";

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

describe("perSideTable", () => {
  // Different numbers on each side, so swapping left and right can't pass.
  const PHOTO = {
    name: "IMG_1.jpg",
    measurements: {
      shoulderWidthPx: 460,
      waistWidthPx: 290,
      leftArmAngleDeg: 10.256,
      rightArmAngleDeg: 12.5,
      leftShoulderHalfPx: 235,
      rightShoulderHalfPx: 225,
      torsoTiltDeg: -0.754,
    },
  };

  it("prints a heading and one tab-separated row per photo", () => {
    const second = { ...PHOTO, name: "IMG_2.jpg" };
    expect(perSideTable([PHOTO, second]).split("\n")).toEqual([
      "armL\tarmR\thalfL\thalfR\twaist\ttilt\tphoto",
      "10.26\t12.50\t235\t225\t290\t-0.75\tIMG_1.jpg",
      "10.26\t12.50\t235\t225\t290\t-0.75\tIMG_2.jpg",
    ]);
  });

  it("keeps enough to work out the photo's ratio again", () => {
    const [, , halfL, halfR, waist] = perSideTable([PHOTO]).split("\n")[1].split("\t").map(Number);
    expect([halfL, halfR, waist]).toEqual([235, 225, 290]);
    expect((halfL + halfR) / waist).toBeCloseTo(460 / 290, 10);
  });
});
