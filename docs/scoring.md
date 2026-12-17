# Scoring (V1)

## Summary (SOART)

- **Scenario:** each saved check-in needs a score that tells the user whether their shape is changing, with nothing hidden.
- **Obstacle:** a score needs a reference point. An "ideal body" target is unscientific and off-putting, made-up points hide the real number, and the noise between photos can look like progress.
- **Action:** score only the steady shoulder-to-waist ratio, averaged over the three photos of each check-in. Show it as it is on the first check-in, then as a percent change against the user's own first check-in. Treat changes under ±6.2% (calibrated from 12 repeat photos measured by the app) as noise, and return the formula, inputs and a one-sentence explanation with every result.
- **Result:** every number can be checked by hand ((1.82 − 1.70) ÷ 1.70 = 7.1%); tests cover rises, falls, noise, the exact threshold, flagged check-ins and bad input.
- **Troubleshooting:** I expected the hip-normalised indexes to vary about 3% between photos, but two photos from the same session differed by 11%, so they were left out of the score. The first calibration photos, taken in a cluttered room, measured furniture as part of the body. That led to a new outline method and one baseline per method ([ADR-007](adr/007-pose-model-outline.md)), and the ±2% placeholder noise threshold was then calibrated on that method to ±2.4%. Two later sessions showed one photo varies about 3.1%, nearly four times what that calibration found, so each check-in now averages three photos. Measured through the app itself, the band is ±6.2% ([ADR-009](adr/009-average-three-photos.md), see below).

The rest of this document is the reference specification.

Code: `backend/scoring/score.py` (tests in `test_score.py`).

## What is scored

One number: the shoulder-to-waist ratio, with both widths measured edge to edge on the body outline (see [ADR-004](adr/004-scale-free-measurements.md)).

Why only this one:

- **It was the steadiest number.** The hip-normalised indexes differed by 11% between two photos of the same person, so they aren't reliable enough to score yet. (Those two photos first gave 1.784 and 1.785; that match later turned out to be a coincidence, see [ADR-007](adr/007-pose-model-outline.md).)
- **It's the number lifters already track.** Shoulder-to-waist is the standard measure of a V-taper.

LiftLens tracks this number; it does not judge it against an "ideal" value such as 1.618. Scores compare a user only with their own first check-in, and only with check-ins measured by the same method: each `methodVersion` has its own baseline ([ADR-007](adr/007-pose-model-outline.md)).

## The two results

| Shown from | Result | Formula |
|---|---|---|
| First check-in | `ratio_result` | `shoulder_width / waist_width`, averaged over the check-in's photos |
| Second check-in on | `progress_result` | `(current - baseline) / baseline × 100`, where `baseline` is the ratio of the first `ok` check-in measured with the same method |
| Every `ok` check-in after the first | `since_previous_result` | `(current - previous) / previous × 100`, where `previous` is the last `ok` check-in of the same method before it; shown as "since last check-in" |
| Flagged check-in (a photo's shoulder check failed) | `flagged_result` | Not scored; shown greyed out and never used as the baseline |
| Check-in with a photo's arms more than 2.8° from the baseline's mean angle | `off_pose_result` | Not scored, same as a flagged check-in; the explanation names the angles ([ADR-013](adr/013-live-pose-guide.md)) |

Every result returns:

| Field | Meaning |
|---|---|
| `name` | What was scored |
| `value` | The number, at full precision |
| `status` | `baseline`, `increased`, `decreased`, `no_clear_change` or `flagged` |
| `formula` | The formula as text |
| `inputs` | Every number that went into it, by name |
| `explanation` | One plain-English sentence (numbers rounded for reading only) |

Progress is shown as a percent change, not points. Points would need a made-up scale (how many points is 1%? what is 100?) that every explanation would then have to translate back. A percent change is the real number, so there's nothing to translate.

Both change scores use one shared function, so they always apply the same noise rule. The app never recomputes them: it displays what the API returns, including the noise threshold for its chart.

Status words describe the change without judging it. A rising ratio is "increased", not "better", because users don't all have the same goal.

## Worked example

Riya's shoulder-to-waist ratio over three check-ins:

| Check-in | Ratio | Result | Explanation |
|---|---|---|---|
| Week 0 | 1.70 | baseline | "Your shoulders are 1.70× as wide as your waist." |
| Week 4 | 1.71 | +0.6%, no clear change | "Your shoulder-to-waist ratio changed +0.6% since your first check-in (1.70 → 1.71), within the ±6.2% measurement noise, so there's no clear change yet." |
| Week 12 | 1.82 | +7.1%, increased | "Your shoulder-to-waist ratio rose 7.1% since your first check-in (1.70 → 1.82)." |

Check week 12 by hand: (1.82 − 1.70) ÷ 1.70 × 100 = 7.1.

## Measurement noise

Photos of an unchanged body still vary (how you stand, how far from the camera, posture, lighting). A change smaller than `NOISE_THRESHOLD` is reported as "no clear change".

The current value is ±6.2%, calibrated on 2026-12-11 for method `2026-10-posemask-v2` from the app's own readings, where every check-in averages three photos ([ADR-009](adr/009-average-three-photos.md)). It replaced ±2.4%, which was calibrated for single photos.

**How it was calibrated.** The rule was chosen before taking any photos, so the numbers couldn't steer it:

1. Take 10 or more front photos of an unchanged body in one session. Between photos, step out of frame and come back, as a real check-in would. Keep the same spot, light, clothes and one relaxed pose. Leave out the photos the app would ask to retake.
2. Measure the wobble of one photo as the standard deviation (sample SD, dividing by n − 1) as a fraction of the average. Unlike the range, it doesn't grow with more photos or blow up on one bad one.
3. A check-in averages three photos, so its wobble is √3 ≈ 1.73× smaller.
4. A change compares two check-ins, and both wobble, so the gap between them wobbles √2 ≈ 1.41× as much.
5. Threshold = 2 × the gap's SD, rounded up to the nearest 0.1%. About 95% of pure-noise changes then fall inside the band: roughly one false "change" in 20 check-ins, accepted in exchange for showing real progress sooner.

**Measure through the app.** Calibrate with `localhost:5173/calibrate.html` (under `npm run dev`). It runs the photos through the app's own measuring code, exactly as a check-in does, leaves out the photos the app would retake or flag, and prints the threshold and pose tolerance. The Python reference script read the same photos up to 8% differently, one photo at a time, so it isn't used for thresholds. `python3 dev/noise.py <readings>` does the same maths from typed-in readings.

**The readings** (shoulder-to-waist as the app measured them, the 12 of 17 photos it would measure; the other five had an arm touching the waist):

| | |
|---|---|
| Readings | 1.591, 1.534, 1.638, 1.602, 1.687, 1.631, 1.570, 1.674, 1.714, 1.600, 1.546, 1.529 |
| Average | 1.610 |
| One photo's SD | 3.78% |
| Check-in SD (÷ 1.73) | 2.18% |
| Gap SD (× 1.41) | 3.08% |
| 2 × gap SD | 6.17% → **6.2%** |

The 2026-10-17 session, measured in the app, gives 3.44% and ±5.7%.

**Pose tolerance.** The same recipe on the photos' arm angles sets how far a photo may be from the baseline check-in's mean angle: an SD of 0.988° gives 2 × 1.414 × 0.988 = 2.795° → **±2.8°**. On 17 October the arms varied from 7.8 to 16.5°, which would give ±7.2°, so holding the same pose matters. The server applies it when scoring: a check-in with a photo outside it is kept with its arm angles but not scored, because the arm angle moves the ratio about 1% per degree. A tested correction could score those later ([sweep plan](arm-angle-sweep.md)).

**History.** The first calibration (2026-10-15, method `2026-10-posemask-v1`, one photo per check-in) measured an SD of only 0.83% and gave ±2.4%. Both later sessions measured about 3.1%, so that session was the odd one out.

**Limits.** One session can't include what changes from week to week: lighting, food and water, time of day, a post-workout pump. Treat ±6.2% as the smallest noise to expect. Noise belongs to a method: a new `methodVersion`, and back photos, need their own calibration.

## Input checks

Ratios that aren't finite numbers, or fall outside 0.8 to 3.0, are rejected with an error naming the bad input. The API receives measurements, not photos (see [ADR-002](adr/002-pose-extraction-in-browser.md)), so this is where impossible values are stopped.

## What the score does not do

- No "attractiveness" or "aesthetics" number, and no comparison with an ideal body.
- No comparison with other users.
- No hidden weights or learned models: the formula above is the whole calculation.
