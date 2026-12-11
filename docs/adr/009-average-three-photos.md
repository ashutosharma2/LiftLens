# ADR-009: Average three photos per check-in; keep the waist at 65%

- Status: Accepted
- Date: 2026-12-11

## Scenario

On 2026-10-17, eleven repeat photos suggested moving the waist row from 65% to 55% of the way from the shoulders to the hips: the ratio's spread fell from 3.58% to 1.13%. That height was picked from six candidates on the same photos, so before changing anything I set a rule and tested it on a fresh session: 55% wins only if its spread is half of 65%'s or less.

## Obstacle

1. **55% lost on fresh photos.** On 17 new repeat photos (2026-12-11, back camera, full body in frame, re-standing between shots), the 12 photos the app would measure gave 3.78% at 55% and 3.10% at 65%. The 17 October result was a quirk of that set.
2. **One photo is far noisier than the ±2.4% band assumed.** Both careful sessions agree on about 3.1% per photo once the app's own retake checks are applied (3.10% and 3.11%). With the band's recipe, one photo per check-in needs about ±8.8%, which would hide months of real change. The ±2.4% came from the 2026-10-15 session (0.83%), which looks like the odd one out.
3. **The noise is how you stand, not the model.** Two bursts of near-identical photos (arms within 1°) still wobbled 0.8 to 1.5%: that much is the model's own floor. Between re-stands, distance from the camera and standing off-centre moved the ratio in both sessions. The bigger MediaPipe models didn't help: full gave 3.05% and 3.13%, heavy 3.14% and 3.96%, against lite's 3.10% and 3.11%. The bar, set before running them, was a quarter less spread in both sessions.

## Action

- **Keep the waist at 65%**, as the rule said. Nothing in the measuring changes.
- **Each check-in averages three photos.** The person steps out of frame and comes back between photos, so each one is a separate stance. A failed photo is retaken on its own; accepted ones are kept.
- **The server does the averaging.** The browser sends all three photos' ingredients in one request. The server checks each one, computes each ratio, and stores one item per check-in: the three photos' ingredients, the mean ratio and the mean arm angle. The scoring and the stored raw numbers stay on the server's side of the trust boundary ([ADR-002](002-pose-extraction-in-browser.md), [ADR-005](005-store-ingredients-recompute-scores.md)).
- **Mean, not median.** Bad photos are already caught by the retake checks, and with three photos a median throws away a third of the information.
- **A check-in is flagged if any of its photos is.** Flagged check-ins already stay out of scoring, so one odd photo can't slip into an average.
- **Recalibrated both thresholds from the same session** with the existing recipe (2 × the gap's SD, rounded up): the noise band from ±2.4% to **±5.1%** for a three-photo check-in, and the pose tolerance from the ±2° placeholder to **±2.8°**, now compared with the baseline check-in's mean angle. `dev/check_noise.py` reproduces both numbers from a folder of photos.
- **Same method version.** `2026-10-posemask-v2` was never deployed, so no stored v2 items mix single photos with averages.

Alternatives considered:

- **One photo, honest ±8.8% band.** No extra effort, but a ratio may take months to move 9%, so most check-ins would say "no clear change".
- **Five photos.** About ±4%, but a check-in takes about 2.5 minutes. The count is one constant on each side, so it can go up later.
- **Averaging in the browser.** A simpler request, but the server couldn't check individual photos and their raw numbers would be lost.
- **A fixed standing spot, or a tighter pose match.** Both target real causes, but their size is unknown until tested, and averaging works whatever the cause. They stay in the backlog.

## Result

- The noise band shown with every score matches the noise a check-in actually has: about 1.8% per three-photo check-in instead of 3.1% per photo.
- Three photos are three separate stances only if the person moves between them; the screen says so before each photo. Three photos without moving would only average out the model's ~1% floor.
- A check-in takes about a minute longer.
- The first saved check-in after this deploys becomes the baseline and the pose reference.

## Troubleshooting

- **The first fresh set couldn't test anything.** 27 photos turned out to be timer bursts, several in the same second, framed with the hips at the bottom edge. Bursts hide the variation the test needs, and hips near the edge measurably added noise (1.21% without those three photos, 2.20% with them). They were kept as the measurement of the model's floor, and the session was retaken.
- **Raw spreads of 14 to 17%.** In five of the 17 photos a relaxed arm hung against the side and the outline ran into it, dropping the ratio from about 1.65 to about 1.1. The app's existing arms-touching check flagged every one, so the comparison uses the photos the app would actually measure.
- **A change of exactly the threshold counted as noise.** With 0.051, `1.051 - 1.0` is 0.05099999 in floating point, so the boundary test failed. The old 0.024 had only passed by luck. The comparison now rounds before comparing.
