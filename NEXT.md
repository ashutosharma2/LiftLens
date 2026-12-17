# Next session: one task

**Deploy step 3 of the guide, then the arm-angle sweep**
Step 3 is built ([ADR-013](docs/adr/013-live-pose-guide.md)): from the second check-in on, a photo whose arms are more than ±2.8° from my baseline's is kept, and the server leaves that check-in out of progress instead of the app asking for a retake. Each photo now also sends each arm's angle, the two shoulder halves and the torso's tilt.

1. Deploy the API first (Terraform plan, reviewed, then apply), because the live API refuses fields it doesn't know. Then the site.
2. On the live site: a check-in with my arms off on purpose saves flagged with the angles in its explanation, and a normal one still scores.
3. Make `calibrate.html` print each photo's per-side numbers, then take session A of the [arm-angle sweep](docs/arm-angle-sweep.md): about 18 photos at 8° to 30° in a random order.
4. Try the guide on my phone through the live site, iOS Safari included: smooth, readable from 2 m, and does its colour match what the photo's check says?

After that: session B of the sweep on another day, then the fit; and step 2 of the guide (arm to waist gap, facing, framing, ghost arms).

Still open from M4:
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- A check-in on my phone through the live site, then the diagrams, README status and project story. It's also the first real photo through the redesigned check-in, and the first look at the 3D figure on a phone.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: an off-angle check-in saves flagged on the live site without a retake, and session A of the sweep is measured through the app.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
