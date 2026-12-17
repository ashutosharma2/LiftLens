// MediaPipe model wrapper. Browser only: it needs WASM and WebGL, so it is
// exercised in the app, not in unit tests. The maths lives in maths.ts.
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Landmark } from "./maths";

/** Where the WASM runtime and model file are served from (self-hosted, see ADR-002). */
export interface ModelPaths {
  wasmBase: string;
  poseModel: string;
}

export interface Models {
  pose: PoseLandmarker;
}

/** What the maths needs from one photo: the person's joints and outline. */
export interface Person {
  landmarks: Landmark[];
  /** Row y of the person mask: PERSON_VALUE where the pose model sees the person. */
  maskRowAt: (y: number) => Uint8Array;
}

/** Value of person pixels in the mask rows returned by detectPerson. */
export const PERSON_VALUE = 1;

/**
 * A pixel counts as the person when the pose model is at least this sure.
 * Part of the measuring method: changing it needs a new METHOD_VERSION (ADR-007).
 */
export const PERSON_CONFIDENCE = 0.5;

/**
 * What the one pose model is set up for: photos, with the person mask the
 * measuring needs, or camera frames for the live guide, joints only.
 */
export type ModelMode = "photo" | "video";

const MODE_OPTIONS = {
  // The pose model's own outline: it separates a person from dark furniture
  // far better than the selfie segmenter did (ADR-007).
  photo: { runningMode: "IMAGE", outputSegmentationMasks: true },
  // The guide only needs joints, and frames come many times a second.
  video: { runningMode: "VIDEO", outputSegmentationMasks: false },
} as const;

export async function loadModels(paths: ModelPaths): Promise<Models> {
  const fileset = await FilesetResolver.forVisionTasks(paths.wasmBase);
  const pose = await PoseLandmarker.createFromOptions(fileset, {
    // GPU: on the CPU delegate, tasks-vision 1.1.0 aborts when returning the
    // segmentation mask ("Check failed: 1 == ChannelSize() (1 vs. 4)").
    baseOptions: { modelAssetPath: paths.poseModel, delegate: "GPU" },
    numPoses: 1,
    ...MODE_OPTIONS.photo,
  });
  return { pose };
}

/** Each model's mode (null while a switch is under way or after one failed) and the queue of switches. */
const modes = new WeakMap<Models, { mode: ModelMode | null; queue: Promise<void> }>();

/**
 * Switches the pose model between photos and camera frames, one switch at a
 * time and in the order asked, so the live guide doesn't need a second copy.
 * Resolves once the model is in that mode.
 */
export function setMode(models: Models, mode: ModelMode): Promise<void> {
  let state = modes.get(models);
  if (!state) {
    state = { mode: "photo", queue: Promise.resolve() };
    modes.set(models, state);
  }
  const switchState = state;
  const switched = switchState.queue.then(async () => {
    if (switchState.mode === mode) return;
    switchState.mode = null;
    await models.pose.setOptions(MODE_OPTIONS[mode]);
    switchState.mode = mode;
  });
  // A failed switch rejects for its caller but doesn't block the next one, which re-applies its options.
  switchState.queue = switched.catch(() => {});
  return switched;
}

function modeOf(models: Models): ModelMode | null {
  const state = modes.get(models);
  return state ? state.mode : "photo";
}

type ImageInput = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

/** Model file served by the app itself (ADR-002); copied into public/ by scripts/copy-models.sh. */
export const DEFAULT_MODEL_PATHS: ModelPaths = {
  wasmBase: "/mediapipe/wasm",
  poseModel: "/models/pose_landmarker_lite.task",
};

let shared: Promise<Models> | null = null;

/**
 * Starts loading the model once and shares the result, so the check-in screen
 * can begin downloading as soon as it opens. A failed load can be retried.
 */
export function preloadModels(paths: ModelPaths = DEFAULT_MODEL_PATHS): Promise<Models> {
  shared ??= loadModels(paths).catch((err) => {
    shared = null;
    throw err;
  });
  return shared;
}

/** Joints and outline of the first person found, or null if nobody was detected. Needs photo mode. */
export function detectPerson(models: Models, image: ImageInput): Person | null {
  if (modeOf(models) !== "photo") throw new Error("Pose model isn't set up for photos: await setMode(models, 'photo') first");
  const result = models.pose.detect(image);
  try {
    const landmarks = result.landmarks[0];
    const mask = result.segmentationMasks?.[0];
    if (!landmarks) return null;
    if (!mask) throw new Error("Pose model returned no segmentation mask");
    // Threshold into a copy before close(): the mask's memory belongs to MediaPipe.
    const confidence = mask.getAsFloat32Array();
    const person = new Uint8Array(confidence.length);
    for (let i = 0; i < confidence.length; i++) {
      if (confidence[i] >= PERSON_CONFIDENCE) person[i] = PERSON_VALUE;
    }
    const maskWidth = mask.width;
    return { landmarks, maskRowAt: (y) => person.subarray(y * maskWidth, (y + 1) * maskWidth) };
  } finally {
    result.close();
  }
}

/**
 * Joints of the first person in a camera frame, or null if nobody was found or
 * the model isn't in video mode yet. Timestamps (ms) must keep increasing.
 */
export function detectJoints(models: Models, frame: HTMLVideoElement, timestampMs: number): Landmark[] | null {
  if (modeOf(models) !== "video") return null;
  const result = models.pose.detectForVideo(frame, timestampMs);
  try {
    return result.landmarks[0] ?? null;
  } finally {
    result.close();
  }
}
