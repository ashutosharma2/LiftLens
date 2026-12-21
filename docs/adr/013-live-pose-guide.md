# ADR-013: A live pose guide during the countdown

- Status: Accepted. Steps 1 and 3 of 4 built (the arm-angle guide, and off-angle photos kept without a score)
- Date: 2026-12-17

## Scenario

Most retakes came from the arm-angle check. A photo more than ±2.8° from the baseline check-in's mean arm angle was turned away, but only after the countdown, the review and the measuring. At one later check-in my arms were at 14.6° against a baseline of 10.3°. The [pose model review](../pose-model-review.md) chose a live guide in the camera view, so the pose gets fixed before the photo is taken.

## Obstacle

1. I press Start at the phone and walk about 2 m back during the 10 second countdown. Before Start I'm not in position yet, so the guide can only help after it, and it has to be readable from 2 m.
2. The app loads one pose model, set up for single photos with the person mask. A second copy for the camera would hold the model in memory twice on a phone.
3. The joints shift a little between frames, even when I stand still.
4. The guide reads camera frames and the photo's check reads the photo, so the two can disagree.

## Action

- The guide runs only during the countdown, and it only advises. The photo is still taken when the countdown ends, whatever the guide shows, and the photo's own checks decide what happens to it.
- It compares the average of both upper arms with the baseline's mean arm angle, the same number the photo check uses. Green is within ±2.8°, by the photo check's own test; amber is up to ±5.6°, orange beyond. Before the first check-in, green is the first photo's 5° to 35°, with amber up to 2.8° outside it. 5.6° is twice the tolerance, a starting guess.
- No angles on screen. The outline and both arms take the colour, an arrow beside the elbow of the arm furthest from the target points out or in, and a thick green ring around the picture means ready. Screen readers hear the same advice in words, such as "Move your left arm slightly outward."
- The colour follows each arm's median over the last half second, from at most 15 readings a second (`frontend/src/measure/guide.ts`).
- One model in two modes. During the countdown it runs in video mode with the mask off; before measuring it goes back to photo mode with the mask on. Switches run one at a time in the order asked, and measuring refuses to run until photo mode is back (`frontend/src/measure/models.ts`).
- The guide's amber and orange are their own colours, separate from the amber that marks a flagged check-in.

Decided for the later steps:

- Step 2: the gap between arms and waist, facing the camera and framing as live signals, and the outline's arms drawn at the baseline angle.
- Step 3: a photo that measures fine but falls outside ±2.8° is saved with each arm's angle, and the whole check-in is left out of progress instead of asking for a retake. Built on 2026-12-17, before step 2, because the retakes were the problem; see below.
- Step 4: optional short spoken cues, using a voice on the device.
- A photo that can't be measured stays a retake. No waist width is made up.

Step 3, as built:

- The photo screen still says how far the arms are from the baseline's and which way to move them, but offers "Use photo" next to Retake. The check-in is then saved flagged: listed with its ratio, never scored.
- The server decides, not the app. When it scores the history it compares every photo's stored arm angle with the baseline's mean, with the same ±2.8° (`POSE_TOLERANCE_DEG` in `backend/scoring/score.py`). A check-in with a photo outside it gets the flagged status with its own explanation, naming the photo furthest off. It's skipped for the change since the previous check-in too. The server already recomputed every ratio rather than trusting the app, and this keeps it that way.
- It reuses the flagged status instead of adding a new one. Every trend, report and export already leaves flagged check-ins out, so an off-angle check-in can't slip into a score through a screen that wasn't updated. The Overview tells the two reasons apart by the shoulder check, which passes for an off-angle check-in.
- Each photo now also sends each arm's angle, the two halves of the shoulder width (torso centre to each outer edge) and the torso's tilt. They're optional in the API, so an older copy of the app still saves. They're there so a tested correction for each side could score these check-ins later ([sweep plan](../arm-angle-sweep.md)).
- The first check-in keeps its 5° to 35° range as a retake: with no baseline there's nothing to compare with, and it rules out arms held flat or far out.
- Check-ins saved before this all passed the same ±2.8° check in the app, so none of their scores change.

Alternatives considered:

- A guide before Start. I'm at the phone then, not in position.
- Taking the photo by itself once the pose is green. Rejected: I keep control of when the photo is taken.
- A second copy of the model for the camera. Simpler code, but twice the model in memory on a phone.
- Showing the angle in degrees. Unreadable from 2 m, and it asks for a precision nobody can feel.

## Result

Measured on 2026-12-17 in the browser on the laptop's GPU, with the 17 calibration photos from 2026-12-11:

- After a round in video mode, every photo read exactly what it read before: the ratio to 6 decimals and the arm angle to 4.
- Switching modes took 20 ms one way and 11 ms back. A video frame took about 9 ms, after 340 ms for the first one.
- On the same image, the live angle was within 0.6° of the photo's on average and 1.4° at most, and read lower on 8 of 12 photos. On a still image it moved 0.1° to 0.7° between frames. So the guide can show amber for a photo that passes: one photo read 8.5° (passing against a 10.3° baseline) but 7.1° live.
- With a simulated camera (a calibration photo squeezed or stretched sideways to change the arm angle), green, amber, orange, the arrows and the ring all showed as intended, at laptop and phone widths, and the photo measured normally afterwards.
- First real use, reported on 2026-12-21: on my iPhone in Chrome, through the live site. The colours and arrows were readable from about 2 m, the photo passed the arm check when the guide showed green, and the check-in saved. Chrome on an iPhone uses Safari's engine (WebKit), as Apple requires outside the EU, but Safari itself hasn't been tried, and neither has an off-angle photo on the phone.
- In video mode MediaPipe warns that it projects landmarks for a square region without the image size (`landmark_projection_calculator`). That may explain part of the live-photo difference; not investigated yet.
- The first check-in after the deploy, on the laptop, was turned away again: 14.5° against 10.3°. The guide only runs with the app's own camera, so an uploaded photo never gets it. That retake is what step 3 removes.

Step 3, checked on 2026-12-17:

- Tests: the server keeps an off-angle check-in, flags it with the angles, never makes it the baseline, and skips it in the change since the previous check-in; a doubtful shoulder outline keeps its own explanation. The API accepts the new optional numbers in range and refuses anything else, and the largest possible request is 1,228 bytes against a 2,048 byte limit.
- In the browser on the preview page, a calibration photo stretched sideways read 16.6° against a sample baseline of 10.2°: amber number and lines, the new message, and "Use photo". With two normal photos the save screen explained the flag and offered "Save flagged", at laptop and phone widths. The Overview showed the new explanation, and the trend left the check-in out.
- Not yet run against the deployed API: that needs the API deployed first, then the site.
