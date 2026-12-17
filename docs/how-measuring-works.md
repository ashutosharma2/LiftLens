# How LiftLens measures a photo

This is the whole path from a photo to the number on the Overview page: how the image is captured and prepared, what the pose model does with it, how the widths are read off its output, which checks can turn a photo away, and how three photos become one scored check-in. Every constant below is the value in the code today (method version `2026-10-posemask-v2`).

## Summary

- **Scenario:** a person takes three front photos and wants one honest number for how wide their shoulders are next to their waist.
- **Obstacle:** a single photo has no scale, the body outline is easy to get wrong, and how someone stands changes the number almost as much as real progress does.
- **Action:** the browser finds the body with MediaPipe's pose model, reads both widths edge to edge on its outline, refuses photos that can't be measured fairly, and averages three photos. The server recomputes everything from the stored pixel widths.
- **Result:** a scale-free ratio with a calibrated noise band of ±6.2% and an arm-angle tolerance of ±2.8°.
- **Troubleshooting:** the known error sources and limits are listed at the end.

## The number

LiftLens reports one number: the shoulder-to-waist ratio.

```
ratio = outer shoulder width / waist width
```

Both widths are measured the same way, edge to edge across the body outline, in pixels. Pixels cancel out in a ratio, so the number means the same thing whether the photo was taken from 1.5 m or 3 m. There are no centimetres: a single photo has no ruler in it ([ADR-004](adr/004-scale-free-measurements.md)).

The outer shoulder width includes the deltoids, so building the side of the shoulder raises the number, and losing fat at the waist raises it too.

## The pipeline

```mermaid
flowchart TD
  A[Camera frame or uploaded file] --> B[Decode, rotate upright, shrink to 2048 px]
  B --> C[MediaPipe pose landmarker, lite model, on the GPU]
  C --> D[33 landmarks with visibility]
  C --> E[Person probability for every pixel]
  E --> F[Threshold at 0.5: person mask]
  D --> G[Shoulder row, waist row, torso centre]
  F --> H[Walk outward along each row to the outline]
  G --> H
  H --> I[Shoulder width, waist width, arm angle]
  I --> J{Photo checks}
  J -- fails --> K[Retake with one clear reason]
  J -- passes --> L[Accepted photo: ratio + 6 numbers]
  L --> M[Three photos: mean ratio]
  M --> N[Server: validate, recompute, score against baseline]
```

Everything above the server step runs in the browser. The photo is never uploaded; only a handful of numbers per photo leave the device ([ADR-002](adr/002-pose-extraction-in-browser.md)).

## 1. Getting the image

Code: `frontend/src/capture/camera.ts`, `capture/photo.ts`, `capture/flow.ts`, `screens/CheckIn.tsx`.

### From the camera

The app opens the front ("user") camera with `getUserMedia`, asking for 1280 × 720. The browser picks the closest size the camera supports. A phone held upright gives a portrait frame; a laptop webcam gives a landscape one, which fails the sideways check later.

The live preview is flipped left to right with CSS so it behaves like a mirror. The captured photo is not flipped: it is copied straight from the video stream, so the person's left shoulder sits on the right of the image, as a camera sees it. The back-view check relies on that.

Pressing the button starts a 10 second countdown with beeps, so the person can step back with both arms free. When it ends, the current video frame is drawn onto a canvas and the camera turns off.

During the countdown a live guide reads the joints from the camera up to 15 times a second and compares the arm angle with the baseline's: the outline and arms turn green, amber or orange, an arrow shows which arm to move, and a green ring means ready ([ADR-013](adr/013-live-pose-guide.md)). It only advises. The photo is taken when the countdown ends either way, and the checks below decide what happens to it. For the guide the pose model runs in video mode without the mask, and it switches back to photo mode before the photo is measured; on the 17 calibration photos that round trip left every reading unchanged.

### From a file

An uploaded photo is decoded with `createImageBitmap(file, { imageOrientation: 'from-image' })`. Phones store photos sideways and record the rotation in the EXIF tag; this applies it, so the person stands upright before anything is measured.

### Shrinking

Either way, the image is drawn onto a canvas whose longest side is at most 2,048 px, keeping its shape and never enlarging. The browser's high-quality smoothing does the downscaling, and each browser does it its own way: Safari's version moves a photo's ratio up to 3.4% from Chrome's ([Safari on iOS](#safari-on-ios)).

Two reasons for the limit ([ADR-007](adr/007-pose-model-outline.md)):

| Reason | Evidence |
|---|---|
| MediaPipe runs out of memory on large phone photos | 24-megapixel photos failed; above about 20 megapixels it can't allocate |
| The model works at 256 px inside, so extra pixels add nothing | The same photo read 1.898 at full size and at 2,048 px, and measured about 10 times faster |

The canvas lives only in memory. When the check-in ends or the person retakes, it is dropped.

## 2. The pose model

Code: `frontend/src/measure/models.ts`.

### What runs

LiftLens uses MediaPipe's Pose Landmarker (`@mediapipe/tasks-vision` 1.1.0) with the lite model file, `pose_landmarker_lite.task`. Both the WebAssembly runtime and the model file are served by LiftLens itself, from `/mediapipe/wasm/` and `/models/`, not from Google's servers ([ADR-002](adr/002-pose-extraction-in-browser.md)). The model starts downloading as soon as the check-in screen opens, so it's usually ready by the time a photo is taken.

Settings:

| Option | Value | Why |
|---|---|---|
| `runningMode` | `IMAGE` | One still photo at a time, not video |
| `numPoses` | 1 | One person per check-in |
| `delegate` | `GPU` (WebGL) | On the CPU, version 1.1.0 crashes when it returns the mask |
| `outputSegmentationMasks` | `true` | The outline comes from this model ([ADR-007](adr/007-pose-model-outline.md)) |

The full and heavy versions of the model were tested on 2026-12-11 and didn't lower the noise, so the lite model stayed.

### What happens inside the model

The `.task` file holds two small neural networks that run one after the other:

1. A person detector looks at the whole photo and finds where the body is. From that it works out a square crop around the body, rotated to line up with it.
2. That crop is resized to 256 × 256 px and passed to the landmark model, which predicts the body's joints and an outline. The results are mapped back onto the full photo.

This is why the photo size barely matters to the result: whatever size goes in, the body is looked at in a 256 px square.

### What comes out

For each photo, the model returns two things.

The first is a set of 33 landmarks. Each joint has `x` and `y` as fractions of the photo's width and height (0 to 1), plus a `visibility` score from 0 to 1 for how sure the model is that the joint is visible and not hidden. LiftLens uses eight of them:

| Index | Joint | Used for |
|---|---|---|
| 11, 12 | Left and right shoulder | Shoulder row, torso centre, joint width, arm angle |
| 13, 14 | Left and right elbow | Arm angle, arms-touching check |
| 15, 16 | Left and right wrist | Arms-touching and hand-at-shoulder checks |
| 23, 24 | Left and right hip | Waist row, hip width |

A joint is multiplied by the photo's width and height to get its pixel position.

The second is a segmentation mask: a grid of numbers the same size as the photo, one per pixel, each the model's probability (0 to 1) that the pixel belongs to the person. On the GPU it comes back as a WebGL texture, so reading it costs one copy from the graphics card per photo.

## 3. Turning the mask into an outline

Code: `detectPerson` in `models.ts`.

The probabilities are turned into a plain yes or no per pixel: at least 0.5 counts as the person, anything less as background. The result is a compact array of 1s and 0s, copied out before MediaPipe frees its own memory. Measuring then reads it one row at a time.

The 0.5 cutoff is part of the measuring method: changing it would move every width, so it would need a new method version.

The outline used to come from a second model, the selfie segmenter. In an ordinary bedroom it painted a black chair, dark bedding and the arms as part of the person, and three photos of the same body read 0.74, 1.06 and 0.80 against 1.78 in front of a plain wall. The pose model's own mask fixed every one of those failures at no extra download ([ADR-007](adr/007-pose-model-outline.md)).

## 4. Reading the widths

Code: `measureFront` and helpers in `frontend/src/measure/maths.ts`.

### Where to measure

Three positions come from the landmarks:

| Position | How it's found |
|---|---|
| Shoulder row | The average height of the two shoulder joints |
| Waist row | 65% of the way down from the shoulder row to the hip row (`WAIST_FRACTION = 0.65`) |
| Torso centre | The column halfway between the two shoulder joints |

Rows are rounded down to whole pixels, as the original Python prototype did.

The waist is placed relative to the body's own joints instead of at a fixed pixel height, so it lands at the same anatomical spot whatever the distance or framing.

### The edge walk

On each row, the app starts at the torso centre and walks left one pixel at a time until the next pixel is background, then does the same to the right (`findBodyEdges`). The two stopping points are the body's edges on that row, and their distance apart is the width.

```
row:   0 0 0 1 1 1 1 1 1 1 1 0 0 1 1 0 0
                 ^ start (torso centre)
             ^ left edge         ^ right edge stops at the first gap
```

The walk stops at the first gap. That's deliberate: with the arms held slightly away from the body there is a strip of background between arm and waist, and the waist width stops at the waist. If an arm touches the waist there is no gap, and the walk runs on into the arm. That's what the arms-touching check is for.

At the shoulder row there is no gap between the torso and the upper arm, so the shoulder width runs from the outside of one upper arm to the outside of the other. That includes the deltoids, which is the point, but it also means the arms' position changes the shoulder width (see "Arm angle" below).

If the torso centre pixel itself isn't part of the person on either row, the photo can't be measured and the person is asked to retake.

### What one photo produces

| Measurement | Formula |
|---|---|
| Outer shoulder width | Right edge minus left edge on the shoulder row |
| Waist width | Right edge minus left edge on the waist row |
| Shoulder-to-waist ratio | Outer shoulder width / waist width |
| Shoulder joint width | Distance between the two shoulder joints |
| Hip joint width | Distance between the two hip joints |
| Torso length | Distance from the shoulders' midpoint to the hips' midpoint |
| Arm angle | Average over both arms of the upper arm's angle from straight down |
| Shoulder check | Outer shoulder width / shoulder joint width must be 1.1 to 1.8 |

The arm angle is measured for each arm from the shoulder joint to the elbow joint, as `|atan2(dx, dy)|` in degrees, where 0° is hanging straight down. The two arms are averaged.

The shoulder check compares the outline with the skeleton. Good front photos measured 1.39 to 1.49. Wider usually means a raised arm or hand joined the shoulder outline; narrower means the walk stopped at a gap. A photo outside the range is still measured but flagged: it's saved and shown, but never used for progress.

An illustrative example, with made-up but typical numbers:

| | Left edge | Right edge | Width |
|---|---|---|---|
| Shoulder row (y = 690) | 412 | 1008 | 596 px |
| Waist row (y = 1134) | 520 | 894 | 374 px |

Ratio = 596 / 374 = 1.59.

## 5. The photo checks

Code: `assess` in `frontend/src/measure/checkin.ts` ([ADR-008](adr/008-capture-checks-and-pose-matching.md)).

The checks run in this order, and only the first failure is shown, so the person gets one clear thing to fix.

| # | Check | Fails when | Why |
|---|---|---|---|
| 1 | Sideways | The photo is wider than it is tall | A landscape frame crops the body and a phone on its side changes the framing |
| 2 | No person | The model found nobody | Nothing to measure |
| 3 | Missing parts | A shoulder, elbow or hip is outside the frame or has visibility below 0.5 | An edge that isn't in the photo can't be measured |
| 4 | Back view | The person's left shoulder is on the image's left | Front photos only; a mirror photo still counts as front |
| 5 | No edges | The torso centre isn't on the outline at the shoulder or waist row | The walk has nowhere to start |
| 6 | Too far | Outer shoulder width is under 15% of the photo's width | Too few pixels to find the edges reliably |
| 7 | Hand at shoulder | A wrist sits between 0.4 above and 0.35 below the shoulder row (as a share of shoulder to hip), inside or within 10% of the shoulder width outside a shoulder edge | A phone held up for a mirror photo joins the shoulder outline; one mirror selfie read 1.99 against about 1.8 |
| 8 | Arms touching | An elbow or wrist sits 40% to 90% of the way from shoulders to hips, inside or within 10% of the shoulder width outside a waist edge | The waist width would include the arm |
| 9 | Pose | First check-in only: arm angle outside 5° to 35° | Rules out arms held flat to the body or far out before there's a baseline to compare with |

After the checks, two things can make a measured photo count for less. The shoulder check from step 4 can flag it. And from the second check-in on, the arm angle is compared with the baseline's mean: more than ±2.8° away and the photo is still kept, but the check-in will be saved flagged and won't be scored, because the arm angle moves the ratio about 1% per degree. The screen says how far off the arms are and which way to move them, and offers "Use photo" next to Retake ([ADR-013](adr/013-live-pose-guide.md)).

The app asks the server for the baseline's arm angle while the model runs, so it can say this before the check-in is saved. If that can't be loaded, it falls back to the first check-in range; the server applies the ±2.8° rule itself when it scores.

## 6. Three photos per check-in

Code: `frontend/src/measure/photoSet.ts` ([ADR-009](adr/009-average-three-photos.md)).

A check-in needs three accepted photos, with the person stepping out of frame and back between them. A photo that fails a check is retaken on its own; the others are kept.

The check-in's ratio is the mean of the three photos' ratios. Averaging works because most of the wobble between photos comes from how someone stands each time. Three independent stands shrink that wobble by about √3, roughly 1.7 times.

If any of the three photos is flagged, for its shoulder outline or its arm angle, the whole check-in is saved flagged.

## 7. What's saved, and what the server does

Code: `backend/api/validation.py`, `backend/api/measurements.py`, `backend/scoring/score.py`.

For each photo the app sends six numbers: outer shoulder width, waist width, shoulder joint width, hip joint width, torso length (all in pixels) and the arm angle. Since 2026-12-17 it also sends each arm's angle, the two halves of the shoulder width (torso centre to each outer edge) and the torso's tilt, so a tested arm-angle correction could score a photo later ([sweep plan](arm-angle-sweep.md)); those five are optional. It also sends the method version. The photo itself never leaves the device.

The server doesn't trust the app's ratio. It:

1. Checks there are exactly three photos, every width is between 1 and 10,000 px, every arm angle is between 0° and 90°, and each photo's ratio is between 0.8 and 3.0.
2. Accepts only the current method version, so an out-of-date app can't add numbers measured the old way.
3. Recomputes each photo's ratio from its widths, the check-in's mean ratio, its mean arm angle, and the shoulder check.
4. Stores the ingredients, so scores can always be recomputed by hand ([ADR-005](adr/005-store-ingredients-recompute-scores.md)).
5. When it scores, compares every photo's arm angle with the baseline's mean, and leaves a check-in with a photo more than ±2.8° off out of progress.

## 8. Scoring

Code: `backend/scoring/score.py`, explained in [scoring.md](scoring.md).

The baseline is the first non-flagged check-in made with the current method. Each later check-in is compared with it:

```
change = (current ratio - baseline ratio) / baseline ratio × 100%
```

| Change | Shown as |
|---|---|
| Smaller than ±6.2% | No clear change |
| +6.2% or more | Increased |
| -6.2% or more | Decreased |

The same rule compares each check-in with the previous one. Flagged check-ins, for the shoulder outline or the arm angle, are listed but never scored, and check-ins from older methods are kept in the list but never compared with new ones.

## 9. Where the limits come from

Code: `frontend/src/measure/calibration.ts`, `frontend/calibrate.html` (development only).

Both limits are measured, not guessed. On 2026-12-11, 17 photos of an unchanged body were taken, re-standing between each, and run through the app's own measuring. 12 passed the checks.

### Noise band

One photo's ratio varied with a standard deviation of 3.78% of the mean.

```
band = 2 × √2 × 3.78% / √3 = 6.17%, rounded up to 6.2%
```

The √3 is for averaging three photos, the √2 because a change compares two check-ins that both wobble, and the 2 is a safety margin. A change smaller than this could be nothing more than standing differently.

### Arm-angle tolerance

The arm angle varied with a standard deviation of 0.99°.

```
tolerance = 2 × √2 × 0.99° = 2.8°
```

Calibration runs through the app from now on, because the browser and the Python prototype read the same photos differently (see below).

## 10. Known error sources and limits

| Source | Size | How LiftLens handles it today |
|---|---|---|
| How you stand each time (distance, position in frame) | About 3% per photo; distance correlated +0.47 with the ratio in two sessions | Averages three photos; the band absorbs the rest |
| The model's own jitter on near-identical photos | About 0.8% to 1.5% | Part of the band |
| Arm angle | About 1% per degree: 1.0% across the 2026-10-17 photos (arms 8° to 16.5°), and 1.3% between a photo at 21.3° (1.93) and one at about 17° (1.83) | Keeps photos more than ±2.8° from the baseline, but doesn't score their check-in |
| Arms touching the waist | 5 of 17 relaxed photos on 2026-12-11 | Rejects the photo |
| Hand at the shoulder | One mirror selfie read 1.99 against about 1.8 | Rejects the photo |
| Clutter and dark furniture | Selfie segmenter read 0.74 to 1.06 against 1.78 | Fixed by using the pose model's mask (ADR-007) |
| Browser vs Python reference | -8.3% to +7.4% per photo on the same photos, mostly from running the model on the GPU instead of the CPU (see below) | Calibrate in the app only |
| One 2D view | Unknown | Not handled: a front photo can't see depth, so a thicker or thinner waist front to back doesn't show |
| Camera lens and distance | Unknown | Not handled: wide front cameras stretch whatever is closest to them |
| Clothing at the waist row | Unknown | Not handled: a loose waistband widens the outline |

The arm-angle check is the one that gets in the way at later check-ins. It asks for a precision that's hard to feel: 4° is invisible in a mirror, and relaxed arms wandered more than ±2.8° between sessions (the 2026-10-17 photos would have needed ±7.2°). Possible changes were tested on the calibration photos in the [pose model review](pose-model-review.md). The first one chosen is a live guide in the camera view, so the pose gets fixed before the photo is taken rather than after. Its first step, the arm angle, is built ([ADR-013](adr/013-live-pose-guide.md)). Since its step 3 (2026-12-17), a photo outside the tolerance is no longer a retake: it's kept and its check-in isn't scored. A correction that would let those check-ins count needs photos at set arm angles first ([sweep plan](arm-angle-sweep.md)).

### Why the browser and Python disagree

The browser and the Python reference run the same MediaPipe version (1.1.0) and the same model file, yet read some photos up to 8% apart. On 2026-12-16 the 17 photos from 2026-12-11 were measured with one ingredient swapped at a time: Python measured the browser's exact pixels, the browser measured OpenCV's exact pixels, and the browser also ran with its colour conversion switched off and found the joints on its CPU.

| Changed on its own | Ratio difference per photo | Joints moved |
|---|---|---|
| GPU instead of CPU, same pixels | 3.4% to 4.5% on average, and most of the photos where one side found the gap between arm and waist and the other didn't | 7.5 px |
| The browser converting the iPhone's wide-colour profile, which OpenCV ignores | About 1.7% | 4.5 px |
| Browser canvas resize instead of OpenCV's `INTER_AREA` | About 1% | Less than the colour change |
| The browser's CPU instead of Python's, same pixels | None | 0.01 px |

So the browser itself matches Python, and the GPU accounts for most of the gap. The probable reasons are lower-precision maths on the GPU and different image sampling when the body is cropped to 256 px; neither is confirmed. Neither side is more accurate or steadier: on the 8 photos every setup measured, the spread was 3.2% to 4.6% in all of them and the averages were within 1.5%. Switching setups changes each photo's wobble rather than shifting every photo the same way. Version 1.1.0 can't return the mask on the browser's CPU, so the mask comparison used Python's CPU, which matched the browser's CPU joints exactly.

Every check-in and the calibration run on the browser's GPU, so they stay comparable with each other.

### Safari on iOS

On 2026-12-17 the same 17 photos went through `calibrate.html` in Safari on iOS 27.2, in the iPhone simulator on the same Mac. The simulator draws with the Mac's GPU, so this tests Safari's own code, not a phone's GPU.

| Safari given | Ratio difference from Chrome per photo | Photos rejected | Spread |
|---|---|---|---|
| Chrome's exact resized pixels | None: all 12 measured photos match to 3 decimals, with the same arm angles | The same 5 | The same |
| The original 4,536 × 8,064 photos, shrunk by Safari | 1.5% on average, 3.4% at most | 6: one more for arms touching the waist | 3.85% against 3.78% |

So on the same pixels Safari measures exactly like Chrome, and the difference comes from how it shrinks the photo. Blurred to remove fine detail, Safari's pixels and Chrome's differed by 0.4 of a level on average (out of 255), against about 1.4 between either browser and OpenCV, which handles colour differently. The colours match; the difference is in fine detail, which comes from each browser's resampling. Like the GPU, it changes each photo's wobble rather than shifting all of them: the band would be ±6.3% instead of ±6.2%, and on the 11 photos both measured the averages were 1.622 and 1.617.

A photo measured in one browser and again in another can still read up to about 3.4% apart, so a baseline and its check-ins are best taken on the same device. Shrinking photos with the app's own code instead of the browser's would give every browser the same pixels; that isn't decided. A real phone's GPU is still untested, because the simulator can't show it.

## Where it all lives

| File | What it does |
|---|---|
| `frontend/src/capture/camera.ts` | Opens and closes the front camera |
| `frontend/src/capture/photo.ts` | Frame or file to an upright canvas of at most 2,048 px |
| `frontend/src/capture/flow.ts` | Capture screen state machine and 10 s countdown |
| `frontend/src/capture/LiveGuide.tsx` | Live pose guide over the camera during the countdown |
| `frontend/src/measure/guide.ts` | Arm angle against the baseline: colour, arm to move, smoothing |
| `frontend/src/measure/models.ts` | Loads the pose model; landmarks and the 0.5 person mask; switches between photo and video mode |
| `frontend/src/measure/maths.ts` | Rows, edge walk, widths, arm angle, check helpers |
| `frontend/src/measure/checkin.ts` | The ordered checks, tolerances and retake messages |
| `frontend/src/measure/photoSet.ts` | Three photos, mean ratio, request body |
| `frontend/src/measure/calibration.ts` | Noise band and pose tolerance from repeat photos |
| `frontend/src/screens/MeasureStep.tsx` | Runs the model on a photo and draws the measured lines |
| `backend/api/validation.py` | Checks what the app sends |
| `backend/api/measurements.py` | Recomputes ratios and means per check-in |
| `backend/scoring/score.py` | Baseline, change, the noise rule and the pose tolerance |
| `dev/landmark_test.py` | The original Python prototype |
