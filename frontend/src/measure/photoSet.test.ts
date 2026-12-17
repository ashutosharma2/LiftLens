import { describe, expect, it } from "vitest";
import { METHOD_VERSION } from "./maths";
import { checkInBody, isComplete, meanRatio, PHOTOS_PER_CHECKIN, savesFlagged, type AcceptedPhoto } from "./photoSet";

const photo = (waistEdgePx: number, flagged = false, offPose = false): AcceptedPhoto => ({
  ingredients: { shoulderEdgePx: 1029, waistEdgePx, shoulderJointPx: 690, hipJointPx: 364, torsoLengthPx: 905, armAngleDeg: 10 },
  ratio: 1029 / waistEdgePx,
  flagged,
  offPose,
});

describe("photo set", () => {
  it("takes three photos per check-in, like the API", () => {
    expect(PHOTOS_PER_CHECKIN).toBe(3);
    expect(isComplete([photo(600), photo(577)])).toBe(false);
    expect(isComplete([photo(600), photo(577), photo(560)])).toBe(true);
  });

  it("previews the mean of the photos' ratios, as the server computes it", () => {
    expect(meanRatio([photo(600), photo(577), photo(560)])).toBeCloseTo((1029 / 600 + 1029 / 577 + 1029 / 560) / 3);
    expect(() => meanRatio([])).toThrow();
  });

  it("sends every photo's ingredients and the method version, never a ratio", () => {
    const body = checkInBody([photo(600), photo(577), photo(560, true)]);
    expect(body.methodVersion).toBe(METHOD_VERSION);
    expect(body.photos.map((p) => p.waistEdgePx)).toEqual([600, 577, 560]);
    expect(JSON.stringify(body)).not.toMatch(/ratio|flagged|offPose/i);
  });

  it("saves the check-in flagged if any photo's shoulder outline or arm angle is off", () => {
    expect(savesFlagged([photo(600), photo(577), photo(560)])).toBe(false);
    expect(savesFlagged([photo(600), photo(577, true), photo(560)])).toBe(true);
    expect(savesFlagged([photo(600), photo(577), photo(560, false, true)])).toBe(true);
  });

  it("refuses to build a body from an incomplete check-in", () => {
    expect(() => checkInBody([photo(600), photo(577)])).toThrow("needs 3 photos, got 2");
  });
});
