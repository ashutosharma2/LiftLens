# Pose model review: what to change in the measuring

- Status: Review done. First change chosen: a live pose guide in the camera view, being built in steps ([ADR-013](adr/013-live-pose-guide.md)).
- Date: 2026-12-16

How the current method works is in [how-measuring-works.md](how-measuring-works.md).

## Scenario

Check-ins kept asking me to retake photos. At one later check-in a photo with my arms at 14.6° was turned away because my baseline's arms averaged 10.3°, outside the ±2.8° tolerance. Every retake means walking back to the phone, starting another 10 second countdown and trying to stand the same way again. That is enough friction to stop using the app.

I had a list of proposed changes for a new method (V3) meant to accept more photos:

1. Measure across the torso instead of along image rows, so a tilted phone or body matters less.
2. Read the shoulders a little above the shoulder joints, where the upper arms join the outline less.
3. Measure each arm's angle on its own and correct each half of the shoulder width for it.
4. Fit the waist across 15 rows between 40% and 85% of the torso and read the fit at 65%, so one row spoiled by an arm doesn't spoil the photo.
5. Use the mask's probabilities directly, with sub-pixel sampling.
6. Run one pose model in video mode for both the camera preview and the photo, so a live guide doesn't load a second copy.
7. Use the model's 3D joints as extra pose checks.

## Obstacle

The point is more usable photos without more fake progress. Any change that accepts a photo the current method refuses has to show it doesn't move the ratio by more than the noise band allows.

I only have my own photos of an unchanged body: 17 from 2026-12-11 and 11 from 2026-10-17. That's enough to rule ideas out, not enough to prove a correction works for other people.

## Action

I ran every idea on those 28 photos with the app's own code in the browser: the same photo loading, pose model, checks and edge walk as a real check-in. The two sessions reproduced the app's earlier readings exactly. I also checked the installed `@mediapipe/tasks-vision` 1.1.0 by reading its type declarations and calling it in desktop Chromium.

### Where retakes come from

Arms touching the waist caused 5 of the 17 relaxed photos on 2026-12-11 to be refused. When an arm lies against the waist, the waist edge isn't visible, so there is nothing to measure. The 15-row waist fit couldn't honestly recover any of the five. Without the arm joints marking which rows an arm covers, the fit followed the arm instead of the waist, and the spread between photos rose from 3.8% to 14.8%.

Arm angle against the baseline is the other cause. On 2026-10-17, with my arms between 8° and 16.5°, the arm angle explained about 59% of the spread between photos, and the ratio rose about 1.0% per degree. On 2026-12-11 the arms only ranged over 3°, which is too narrow to measure the slope reliably (1.7% per degree, with a weak correlation of 0.45). At about 1% per degree, three photos 4.3° off the baseline would move a check-in about 4.4%, most of the ±6.2% band. Dropping the tolerance without a correction would let posture show up as progress.

### Other tests

| Test | Result |
|---|---|
| 15-row waist fit, with the arm joints marking covered rows | Lower spread on the same photos in both sessions. With a curve: 3.44% to 3.17% (2026-10-17) and 3.48% to 2.49% (2026-12-11). With a straight line: 3.44% to 1.87% and 3.48% to 3.40%. The better shape differs by session, so it isn't settled |
| Waist width at a mask cutoff of 0.4 against 0.6 | Changed 1% to 5% on most photos and 25% to 80% where an arm was merging into the waist, including two photos the current method accepted (both read low) |
| Shoulder row 2% to 4% of the torso length above the joints | No row lowered the spread by more than about 1% in both sessions |
| Tilt of the shoulder line | Standard deviation 1.3° (2026-10-17) and 2.6° (2026-12-11); the size of the tilt correlated -0.30 and -0.41 with the ratio |
| 3D arm angle from the model's world joints | Tracked the ratio worse than the 2D angle on 2026-10-17 (correlation 0.29 against 0.77) and better on 2026-12-11 (0.58 against 0.45) |

### What the installed MediaPipe does

Checked in desktop Chromium only, not on iOS Safari:

- `setOptions` turns the mask on and off on an existing model in about 10 ms, so one model can serve the preview without a mask and the photo with one.
- Video mode accepts a canvas, and gave the same joints as image mode on the same photo.
- One 1152 × 2048 frame took about 290 ms on a laptop GPU, with or without the mask. Preview frames are smaller; phone speed is unknown.
- The mask comes back at the photo's own size, as a WebGL texture, so there is no low-resolution mask to scale up.
- `interpolateValues` is in the type declarations but undefined at runtime.
- 33 world joints come back with every result.
- Reading the mask inside the callback form of `detect` returned all zeros. The synchronous form, which the app uses, returns the real mask.

## Result

| Proposal | Verdict | Reason |
|---|---|---|
| Arm angle alone never forces a retake | Not yet | Right goal, but it needs a tested correction. Until one exists, a photo outside the tolerance can at most be saved without a score |
| 1. Measure across the torso | Later, low priority | Tilt is small; worth doing together with the waist fit, not expected to change much |
| 2. Shoulders above the joints | Not now | No consistent gain in either session |
| 3. Per-arm correction | Needs calibration first | The slope differs between sessions; a fixed 1.3% per degree would be a guess |
| 4. 15-row waist fit | Next, after the guide | Lowered the spread in both sessions, but only with the arm joints marking covered rows, and the fit shape needs choosing on fresh photos |
| 5. Mask probabilities | Partly | No scaling problem to fix, and sub-pixel sampling can gain at most about a pixel, under 0.5% of a waist width; comparing cutoffs 0.4 and 0.6 is a strong sign of an arm merging into the waist |
| 6. One video-mode model | Yes, with a phone test | Works on desktop; iOS Safari and phone speed are untested |
| 7. 3D joints | Diagnostics only | Not consistently better than the 2D angle |

The first change is a live pose guide in the camera view. Both causes of retakes can be estimated from the joints alone while I'm getting into position, so the guide can point them out before the countdown instead of after it. How it behaves is still being designed.

After that:

- The waist fit and the cutoff comparison go into a new method version. It is never compared with `2026-10-posemask-v2`, and its scores stay off until its noise band is calibrated.
- An arm correction needs photos at set arm angles (for example 5°, 10°, 15°, 20° and 25°, a few at each), ideally from more than one person, with some held back to test the fit on.
- The three-photo mean stays. There's no tested per-photo uncertainty to weight it by.

## Troubleshooting

| Problem | Cause | Fix | Lesson |
|---|---|---|---|
| The first test run refused every photo with "no edges" | The callback form of `detect` gave an all-zero mask on the GPU, while the joints were fine | Used the synchronous form, as the app does | Check what a call returns, not only that it returns |
| A robust fit without the arm joints accepted arms-touching photos | When an arm covers most of the waist rows, the covered rows are the majority, so the fit treats the arm as the waist | Mark covered rows from the arm joints before fitting | An outlier test only works while the outliers are a minority |
