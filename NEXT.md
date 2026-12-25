# Next session: one task

**In progress: the app stack's state in S3** ([ADR-017](docs/adr/017-app-state-in-s3.md))
Publishing the site from GitHub works (2026-12-25), so this is the first half of step 2 in [ADR-016](docs/adr/016-publish-the-site-from-github.md). The code is written. What's left, in this order:

1. Plan and apply the guardrails stack, which creates the bucket.
2. Move the state ([steps](infra/README.md#reference-moving-the-app-state-to-s3)). The plan afterwards must say "No changes".
3. Merge the pull request. Not earlier: app commands stop working until the state has moved.

Also still open: sign in on the live site once and check that my check-ins show up.

Then the second half: GitHub plans the app stack, I approve, GitHub applies it.

**The new look on my phone, and a storage test for photo posters**
Step 1 of [ADR-014](docs/adr/014-posters-and-a-plain-app.md) is built (2026-12-22): a poster for every check-in, made from its two measured widths, and a plain app around it. It has been on the live site since the same day, but the signed-in pages have only been seen on the laptop.

1. Go through the live site on my iPhone: Overview, a report, Progress, and one check-in with the live guide. Take one photo with my arms off on purpose; it should show "Use photo" and save flagged with the angles in its explanation (step 3 of [ADR-013](docs/adr/013-live-pose-guide.md)).
2. Test whether the phone keeps what a page stores: in Chrome after a week without opening LiftLens, and in LiftLens added to the home screen. Photo posters (step 2) depend on the answer.

After that, or while the storage test runs, since it needs only the phone's camera and the laptop: session A of the [arm-angle sweep](docs/arm-angle-sweep.md), about 18 photos at 8° to 30° in a random order. `calibrate.html` prints the per-side numbers it needs.

Later: session B of the sweep on another day, then the fit; and step 2 of the guide (arm to waist gap, facing, framing, ghost arms).

Still open from M4:
- A readable address instead of CloudFront's random one: my own domain, free for its first year through the GitHub student pack, and given up after that so the project stays at $0. First I need to be approved for the pack. Still to decide: what happens to people's bookmarks and to posters saved on a phone when the name ends. Photo posters wait for this too, because a browser keeps stored files per address.
- Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
- Still to look at on a phone: the 3D figure. The diagrams, README and project story are up to date (2026-12-25), and a check-in on my phone through the live site is done (2026-12-21, iPhone, Chrome).
- About the Free plan: the setup already fits it, my own domain included (checked against AWS's docs on 2026-12-25). Use the console, not the command line, which needs a web ACL to exist already, and one made on its own is billed until the plan covers it. Afterwards, load the site, sign in and save a check-in on the laptop, because the plan's firewall inspects every request.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: every screen has been looked at on my phone, an off-angle check-in has saved flagged on the live site, and the storage test has started.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
