// The live pose guide: while the countdown runs, how far the arms are from the
// baseline check-in's pose, which arm to move and which way. Pure, so every
// rule is unit-tested; capture/LiveGuide.tsx reads the camera and draws it.
// The photo's own checks (checkin.ts) still decide what happens to the photo.
import { FIRST_ARM_ANGLE_MAX, FIRST_ARM_ANGLE_MIN, POSE_TOLERANCE_DEG } from "./checkin";
import { LANDMARK, MIN_VISIBILITY, upperArmAnglesDeg, type Landmark } from "./maths";

/** Green: the photo should pass the pose check. Amber: a small move away. Orange: a bigger one. */
export type GuideLevel = "green" | "amber" | "orange";

/** Up to this many degrees from the baseline angle the guide shows amber, beyond it orange: twice the pose tolerance, a starting guess. */
export const AMBER_LIMIT_DEG = 2 * POSE_TOLERANCE_DEG;

/** The colour follows the median of the readings from this last stretch, so joint jitter between frames doesn't make it flicker. */
export const SMOOTHING_MS = 500;

/** At most this many readings a second, so the preview stays smooth on a phone. */
export const MAX_READINGS_PER_SECOND = 15;

export type Side = "left" | "right";

/** Each upper arm's angle from straight down, in degrees. Left and right are the person's own. */
export interface ArmAngles {
  left: number;
  right: number;
}

/** One camera frame's arm angles and when it was read (ms). */
export interface ArmReading extends ArmAngles {
  t: number;
}

export interface GuideState {
  level: GuideLevel;
  /** The arm to move and which way; null when the pose is green. */
  move: { arm: Side; direction: "out" | "in" } | null;
}

const ARM_JOINTS = [LANDMARK.LEFT_SHOULDER, LANDMARK.RIGHT_SHOULDER, LANDMARK.LEFT_ELBOW, LANDMARK.RIGHT_ELBOW];

/** Whether a joint is inside the frame and seen, by the same rule as the photo check (missingParts). */
export function isSeen(joint: Landmark | undefined): joint is Landmark {
  return !!joint && joint.x >= 0 && joint.x <= 1 && joint.y >= 0 && joint.y <= 1 && (joint.visibility ?? 1) >= MIN_VISIBILITY;
}

/** Both arms' angles in one camera frame, or null when a shoulder or elbow isn't seen. */
export function readArms(landmarks: Landmark[] | null, width: number, height: number): ArmAngles | null {
  if (!landmarks || !ARM_JOINTS.every((i) => isSeen(landmarks[i]))) return null;
  return upperArmAnglesDeg(landmarks, width, height);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Each arm's median over the readings from the last SMOOTHING_MS, or null when there are none. */
export function smoothArms(readings: ArmReading[], now: number): ArmAngles | null {
  const recent = readings.filter((r) => now - r.t <= SMOOTHING_MS);
  if (recent.length === 0) return null;
  return { left: median(recent.map((r) => r.left)), right: median(recent.map((r) => r.right)) };
}

/**
 * What the guide shows for these arm angles. The colour comes from the average
 * of both arms, the number the photo's pose check uses; the arrow goes on the
 * arm furthest from the target in the direction that needs fixing. Before the
 * first check-in there's no baseline, so the target is the first photo's range.
 */
export function guideFor(arms: ArmAngles | null, baselineArmAngleDeg: number | null): GuideState | null {
  if (!arms) return null;
  const mean = (arms.left + arms.right) / 2;

  // Green uses the photo check's own test (assess in checkin.ts), so the two agree on the same angle.
  let green: boolean;
  let amber: boolean;
  let tooFarOut: boolean;
  if (baselineArmAngleDeg === null) {
    green = mean >= FIRST_ARM_ANGLE_MIN && mean <= FIRST_ARM_ANGLE_MAX;
    const outside = mean < FIRST_ARM_ANGLE_MIN ? FIRST_ARM_ANGLE_MIN - mean : mean - FIRST_ARM_ANGLE_MAX;
    amber = outside <= POSE_TOLERANCE_DEG;
    tooFarOut = mean > FIRST_ARM_ANGLE_MAX;
  } else {
    const off = mean - baselineArmAngleDeg;
    green = Math.abs(off) <= POSE_TOLERANCE_DEG;
    amber = Math.abs(off) <= AMBER_LIMIT_DEG;
    tooFarOut = off > 0;
  }
  if (green) return { level: "green", move: null };

  // Arms too far out: bring in the one furthest out. Too close: move out the one closest in.
  const direction = tooFarOut ? "in" : "out";
  const arm: Side = tooFarOut ? (arms.left >= arms.right ? "left" : "right") : arms.left <= arms.right ? "left" : "right";
  return { level: amber ? "amber" : "orange", move: { arm, direction } };
}

/** The guide in words, for screen readers and later for spoken cues. No angles: it says what to do. */
export function guideMessage(state: GuideState | null): string {
  if (!state) return "";
  if (!state.move) return "Arms in position. Hold still.";
  const { arm, direction } = state.move;
  const way = direction === "out" ? "outward" : "inward";
  return state.level === "amber" ? `Move your ${arm} arm slightly ${way}.` : `Move your ${arm} arm ${way}.`;
}
