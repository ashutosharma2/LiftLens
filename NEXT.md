# Next session: one task

**The live pose guide, step 2**
Step 1 is built ([ADR-013](docs/adr/013-live-pose-guide.md)): during the countdown the outline and arms turn green, amber or orange against my baseline's arm angle, an arrow shows which arm to move, and a green ring means ready. Step 2 adds the rest of the signals from my design.

1. Try step 1 on my phone through the live site once it's merged and deployed, iOS Safari included: does it stay smooth, can I read it from 2 m, and does its colour match what the photo's check then says?
2. Agree how to read the gap between arms and waist live (from the joints, or the mask if a phone keeps up), plus facing the camera and framing, and set their limits on the 28 calibration photos.
3. Draw the outline's arms at my baseline angle.

Still open from M4:
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- A check-in on my phone through the live site, then the diagrams, README status and project story. It's also the first real photo through the redesigned check-in, and the first look at the 3D figure on a phone.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: on a phone, the guide shows all four signals during the countdown, and photos pass the checks on the first try more often than they do now.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
