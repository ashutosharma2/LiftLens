# Next session: one task

**An off-angle check-in on the live site, then the arm-angle sweep**
Step 3 of the guide is built and deployed ([ADR-013](docs/adr/013-live-pose-guide.md), 2026-12-18): from the second check-in on, a photo whose arms are more than ±2.8° from my baseline's is kept, and the server leaves that check-in out of progress instead of the app asking for a retake. None of my saved check-ins changed. The guide worked on my iPhone in Chrome (2026-12-21): readable from 2 m, green matched a passing photo, and the check-in saved.

1. On the live site: a check-in with my arms off on purpose shows "Use photo" and saves flagged with the angles in its explanation.
2. Make `calibrate.html` print each photo's per-side numbers, then take session A of the [arm-angle sweep](docs/arm-angle-sweep.md): about 18 photos at 8° to 30° in a random order.

After that: session B of the sweep on another day, then the fit; and step 2 of the guide (arm to waist gap, facing, framing, ghost arms).

Still open from M4:
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- The diagrams, README status and project story. The check-in on my phone through the live site is done (2026-12-21, iPhone, Chrome); still to look at: the 3D figure on a phone.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: an off-angle check-in saves flagged on the live site without a retake, and session A of the sweep is measured through the app.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
