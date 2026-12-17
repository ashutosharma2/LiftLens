# Next session: one task

**A live pose guide in the camera view**
Retakes come from two things the joints already show while I'm getting into position: arms against the waist, and an arm angle too far from my baseline's. Today they're only found after the 10 second countdown, the review screen and the measuring. The guide should show them while there's still time to fix them ([pose model review](docs/pose-model-review.md)).

1. Agree how the guide behaves: what it checks live, how it tells me what to fix from about 2 m away, what decides when the photo is taken, and what happens if the full check after the photo still fails.
2. Build it on the pose model the app already loads, without a second copy, and keep the mask off while previewing.
3. Try it on a real phone, iOS Safari included, and check the preview stays smooth.

Still open from M4:
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- A check-in on my phone through the live site, then the diagrams, README status and project story. It's also the first real photo through the redesigned check-in, and the first look at the 3D figure on a phone.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: on a phone, the guide shows what to fix before the countdown, and photos pass the checks on the first try more often than they do now.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
