// The photos of one check-in. A check-in averages several photos, each taken
// after stepping out of frame and back, so one stance can't move the score
// (ADR-009). Pure, so every rule is unit-tested; the server computes the
// official average from the photos' ingredients.
import type { CheckInBody, PhotoIngredients } from "../api/client";
import { METHOD_VERSION } from "./maths";

/** Same as PHOTOS_PER_CHECKIN in backend/api/validation.py. */
export const PHOTOS_PER_CHECKIN = 3;

/** A measured photo the person chose to use. The photo itself is not kept. */
export interface AcceptedPhoto {
  ingredients: PhotoIngredients;
  ratio: number;
  /** The shoulder outline failed its plausibility check. */
  flagged: boolean;
  /** Arms outside the pose tolerance of the baseline's (ADR-013). */
  offPose: boolean;
}

/** Whether the check-in will be saved flagged: shown in the history, never scored. */
export function savesFlagged(photos: AcceptedPhoto[]): boolean {
  return photos.some((photo) => photo.flagged || photo.offPose);
}

export function isComplete(photos: AcceptedPhoto[]): boolean {
  return photos.length >= PHOTOS_PER_CHECKIN;
}

/** Preview of the check-in's ratio: the mean of its photos' ratios, as the server computes it. */
export function meanRatio(photos: AcceptedPhoto[]): number {
  if (photos.length === 0) throw new Error("No photos to average");
  return photos.reduce((sum, photo) => sum + photo.ratio, 0) / photos.length;
}

/** The POST body for a complete check-in. */
export function checkInBody(photos: AcceptedPhoto[]): CheckInBody {
  if (photos.length !== PHOTOS_PER_CHECKIN) {
    throw new Error(`A check-in needs ${PHOTOS_PER_CHECKIN} photos, got ${photos.length}`);
  }
  return { photos: photos.map((photo) => photo.ingredients), methodVersion: METHOD_VERSION };
}
