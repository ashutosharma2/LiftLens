import { describe, expect, it } from "vitest";
import { POSE_TOLERANCE_DEG } from "./checkin";
import { AMBER_LIMIT_DEG, guideFor, guideMessage, readArms, smoothArms, type ArmReading } from "./guide";
import { LANDMARK, type Landmark } from "./maths";

const seen = { visibility: 0.9 };

/** A 100 x 200 frame with the upper arms at these angles (the person's own left and right). */
function arms(leftDeg: number, rightDeg: number, overrides: Record<number, Landmark> = {}): Landmark[] {
  // Elbows 50 px below the shoulders and out by tan(angle) x 50 px.
  const out = (deg: number) => (Math.tan((deg * Math.PI) / 180) * 50) / 100;
  const all: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, ...seen }));
  Object.assign(all, {
    // A front photo: the person's left shoulder is on the image's right.
    [LANDMARK.LEFT_SHOULDER]: { x: 0.7, y: 0.2, ...seen },
    [LANDMARK.RIGHT_SHOULDER]: { x: 0.3, y: 0.2, ...seen },
    [LANDMARK.LEFT_ELBOW]: { x: 0.7 + out(leftDeg), y: 0.45, ...seen },
    [LANDMARK.RIGHT_ELBOW]: { x: 0.3 - out(rightDeg), y: 0.45, ...seen },
    ...overrides,
  });
  return all;
}

describe("readArms", () => {
  it("reads each arm's angle from one camera frame", () => {
    const angles = readArms(arms(10, 14), 100, 200);
    expect(angles?.left).toBeCloseTo(10);
    expect(angles?.right).toBeCloseTo(14);
  });

  it("reads nothing when nobody is found", () => {
    expect(readArms(null, 100, 200)).toBeNull();
  });

  it("reads nothing when an elbow isn't seen", () => {
    expect(readArms(arms(10, 10, { [LANDMARK.LEFT_ELBOW]: { x: 0.8, y: 0.45, visibility: 0.2 } }), 100, 200)).toBeNull();
  });

  it("reads nothing when a shoulder is outside the frame", () => {
    expect(readArms(arms(10, 10, { [LANDMARK.RIGHT_SHOULDER]: { x: 0.3, y: -0.05, ...seen } }), 100, 200)).toBeNull();
  });
});

describe("smoothArms", () => {
  const reading = (t: number, left: number, right: number): ArmReading => ({ t, left, right });

  it("takes each arm's median over the last half second, ignoring older readings", () => {
    const readings = [reading(0, 40, 40), reading(600, 10, 20), reading(700, 12, 18), reading(800, 30, 19)];
    expect(smoothArms(readings, 1000)).toEqual({ left: 12, right: 19 });
  });

  it("averages the middle two of an even number of readings", () => {
    expect(smoothArms([reading(900, 10, 10), reading(950, 12, 14)], 1000)).toEqual({ left: 11, right: 12 });
  });

  it("has nothing to show once the person has been unseen for half a second", () => {
    expect(smoothArms([reading(0, 10, 10)], 1000)).toBeNull();
  });
});

describe("guideFor with a baseline", () => {
  const baseline = 10;
  const both = (deg: number) => ({ left: deg, right: deg });

  it("shows green within the pose tolerance, the same range the photo check accepts", () => {
    expect(guideFor(both(baseline + POSE_TOLERANCE_DEG - 0.05), baseline)).toEqual({ level: "green", move: null });
    expect(guideFor(both(baseline - POSE_TOLERANCE_DEG + 0.05), baseline)).toEqual({ level: "green", move: null });
  });

  it("shows amber just outside the tolerance and orange beyond twice it", () => {
    expect(guideFor(both(baseline + POSE_TOLERANCE_DEG + 0.05), baseline)?.level).toBe("amber");
    expect(guideFor(both(baseline + AMBER_LIMIT_DEG - 0.05), baseline)?.level).toBe("amber");
    expect(guideFor(both(baseline + AMBER_LIMIT_DEG + 0.05), baseline)?.level).toBe("orange");
    expect(guideFor(both(baseline - AMBER_LIMIT_DEG - 0.05), baseline)?.level).toBe("orange");
  });

  it("colours by the average of both arms, as the photo check does", () => {
    // One arm 15° out and the other 7°: far apart, but they average to the baseline's 11°.
    expect(guideFor({ left: 15, right: 7 }, 11)).toEqual({ level: "green", move: null });
  });

  it("asks the arm furthest out to come in when the arms are too far out", () => {
    expect(guideFor({ left: 15, right: 13 }, baseline)).toEqual({ level: "amber", move: { arm: "left", direction: "in" } });
    expect(guideFor({ left: 15, right: 18 }, baseline)).toEqual({ level: "orange", move: { arm: "right", direction: "in" } });
  });

  it("asks the arm closest in to move out when the arms are too close to the body", () => {
    expect(guideFor({ left: 6, right: 8 }, baseline)).toEqual({ level: "amber", move: { arm: "left", direction: "out" } });
    expect(guideFor({ left: 4, right: 2 }, baseline)).toEqual({ level: "orange", move: { arm: "right", direction: "out" } });
  });

  it("shows nothing when the arms can't be read", () => {
    expect(guideFor(null, baseline)).toBeNull();
  });
});

describe("guideFor before the first check-in", () => {
  const both = (deg: number) => ({ left: deg, right: deg });

  it("shows green anywhere in the first photo's range", () => {
    expect(guideFor(both(5), null)?.level).toBe("green");
    expect(guideFor(both(20), null)?.level).toBe("green");
    expect(guideFor(both(35), null)?.level).toBe("green");
  });

  it("shows amber up to the pose tolerance outside the range and orange beyond", () => {
    expect(guideFor(both(3), null)).toEqual({ level: "amber", move: { arm: "left", direction: "out" } });
    expect(guideFor(both(1), null)?.level).toBe("orange");
    expect(guideFor(both(37), null)).toEqual({ level: "amber", move: { arm: "left", direction: "in" } });
    expect(guideFor(both(39), null)?.level).toBe("orange");
  });
});

describe("guideMessage", () => {
  it("says what to do, without angles", () => {
    expect(guideMessage(null)).toBe("");
    expect(guideMessage({ level: "green", move: null })).toBe("Arms in position. Hold still.");
    expect(guideMessage({ level: "amber", move: { arm: "left", direction: "out" } })).toBe("Move your left arm slightly outward.");
    expect(guideMessage({ level: "orange", move: { arm: "right", direction: "in" } })).toBe("Move your right arm inward.");
  });
});
