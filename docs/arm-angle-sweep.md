# Arm-angle sweep: the plan

- Status: Planned, not run yet
- Date: 2026-12-17

## Scenario

Since step 3 of [ADR-013](adr/013-live-pose-guide.md), a check-in with a photo whose arms are more than ±2.8° from the baseline's is kept but not scored. To score those check-ins, the app needs to know how much the arm angle moves the ratio, for each side of the body, and to show that a correction holds on photos it wasn't fitted to.

## Obstacle

- My two earlier sessions gave different slopes: about 1.0% per degree on 2026-10-17, with my arms between 8° and 16.5°, and 1.7% on 2026-12-11, where my arms only covered 3°, too narrow to trust ([pose model review](pose-model-review.md)).
- Nobody can hold an exact angle. 4° is invisible in a mirror.
- Arms close to the body touch the waist, and that's a retake: 5 of 17 relaxed photos on 2026-12-11.
- The browser's GPU, Python and Safari each read the same photo a little differently, so the fit has to be measured the way check-ins are measured.
- My photos can only show that a correction works for me.

## Action

### Photos

Session A, about 18 photos in one session:

- Target arm angles 8°, 12°, 16°, 20°, 25° and 30°, three photos at each, in a random order. Shuffle the list of 18 before starting.
- Step out of frame and come back between photos, as in a check-in.
- Same phone, spot, height, light, shorts and distance for every photo, with the app's countdown or the phone's timer.
- The targets only spread the photos across the range. The app measures each photo's real angle and the fit uses that, so missing a target by a few degrees doesn't matter. Rough cues: arms hanging relaxed is about 8° to 10°, a hand's width from the hips about 15° to 20°, and about a third of the way to horizontal is 30°.

Session B, on another day, about 9 photos: three each at roughly 10°, 18° and 26°, in a random order. It's only used to test the fit from session A, because a slope that changes from day to day is the main risk.

The photos stay on the laptop in the gitignored fixtures folder and are never committed.

### Measuring

- Through `calibrate.html` in Chrome on the laptop: the app's own code on the laptop's GPU, as for the noise band.
- Since 2026-12-24 it prints a row per photo with each arm's angle, the two shoulder halves, the waist width and the torso's tilt, ready to copy into the fit. The waist is there so each half can be divided by it: pixel widths change with my distance from the camera, and that share doesn't.
- The noise threshold and pose tolerance it prints at the end mean nothing for a sweep. They're for photos taken in one pose.
- Photos the app would retake, such as arms touching the waist, are left out, and the count is reported.

### Analysis

- Fit each side's shoulder half against that arm's own angle, on a log scale, so the correction is a percentage per degree. The corrected shoulder width is the sum of the corrected halves, and the ratio divides it by the waist width as now.
- Compare two angles: from straight down in the image, as now, and relative to the line from shoulders to hips, using the torso's tilt.
- Compare two shapes: a straight line, and a line with a squared term. The curve stays only if it predicts session B better.
- Compare the per-side fit with the simplest option too: one fit of the whole ratio against the mean arm angle.
- Session A is for fitting and session B is for choosing.

### Pass mark

- After correction, session B's photos, taken at different angles, spread no more than photos at the same angle do: about 3.8% per photo, the 2026-12-11 spread.
- Nothing left over: across session B the corrected ratios don't rise or fall with the angle.
- A fit on session B alone gives a slope close to session A's. If it doesn't, the slope isn't stable from day to day and the correction isn't ready.

### If it passes

- The correction goes into a new method version with its own baseline, never compared with `2026-10-posemask-v2`.
- It applies only inside the range of angles the sessions covered. Outside that range, check-ins stay flagged.
- The noise band is recalibrated for the new method from repeat photos, at mixed angles this time. It may not end up much smaller than ±6.2%: on 2026-12-11 my arms varied by only 3° and the spread was still 3.8%, so most of the wobble isn't the arms. The main gain is fewer unscored check-ins.
- Check-ins saved since 2026-12-17 carry the per-side numbers, so the server could recompute them with the correction. Whether to, and how they'd relate to the new method's baseline, is a decision for then.
- The correction is fitted to my body. Other people's off-angle check-ins stay unscored until each of them does a sweep, or until a second person's sweep shows the same correction works.

### If it fails

Off-angle check-ins stay kept and unscored, and the live guide keeps helping to match the baseline's pose. The results should show which part failed: a noisy slope (more photos), the shape of the curve, or the choice of angle.

## Result

Not run yet.

## Troubleshooting

Risks known before starting:

| Risk | Why | What to do |
|---|---|---|
| The fit bends or jumps at some angle | The outer shoulder edge can switch from the deltoid to the upper arm as the arm moves out | The per-side numbers should show it; the curve, or a narrower range |
| Most photos at 8° are retaken | Arms that close touch the waist | Start the range at 10° |
| The slope picks up the distance | Distance correlated +0.47 with the ratio in two sessions | Keep the spot and phone fixed, and check the torso length doesn't drift |
| Posture drifts during the session | Tiredness or relaxing over 20 minutes | The random order spreads the drift across all angles instead of mixing it with one |
