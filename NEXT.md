# Next session: one task

**The new look on my phone, and a storage test for photo posters**
Step 1 of [ADR-014](docs/adr/014-posters-and-a-plain-app.md) is built (2026-12-22): a poster for every check-in, made from its two measured widths, and a plain app around it. It has been on the live site since the same day, but the signed-in pages have only been seen on the laptop.

1. Go through the live site on my iPhone: Overview, a report, Progress, and one check-in with the live guide. Take one photo with my arms off on purpose; it should show "Use photo" and save flagged with the angles in its explanation (step 3 of [ADR-013](docs/adr/013-live-pose-guide.md)).
2. The storage test started on 2026-12-23: I signed in to LiftLens in Chrome and from the home screen. I use the phone as usual but don't open LiftLens on it until 2027-01-01, so the rest of item 1 waits until then too. If I'm still signed in, the phone kept what the page stored (the sign-in itself lasts 30 days). Photo posters (step 2) depend on the answer.

After that: make `calibrate.html` print each photo's per-side numbers, then session A of the [arm-angle sweep](docs/arm-angle-sweep.md), about 18 photos at 8° to 30° in a random order.

Later: session B of the sweep on another day, then the fit; and step 2 of the guide (arm to waist gap, facing, framing, ghost arms).

Still open from M4:
- A readable address instead of CloudFront's random one: my own domain, free for its first year through the GitHub student pack, and given up after that so the project stays at $0. The Terraform is written and off by default ([ADR-015](docs/adr/015-own-domain-for-a-year.md)); next is registering the name, then the two applies. GitHub approved the pack on 2026-12-23 and opens its offers 72 hours later, so about 2026-12-26. Still to decide: what happens to people's bookmarks and to posters saved on a phone when the name ends. Photo posters wait for this too, because a browser keeps stored files per address.
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- The diagrams, README status and project story. The check-in on my phone through the live site is done (2026-12-21, iPhone, Chrome); still to look at: the 3D figure on a phone.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: every screen has been looked at on my phone, an off-angle check-in has saved flagged on the live site, and the storage test has started.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
