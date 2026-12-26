# Next session: one task

**Next: finish M4** (M5 was finished on 2026-12-26 with [two AWS sign-ins](docs/adr/020-two-aws-sign-ins.md))
The site has been on CloudFront's Free plan since 2026-12-26, and the firewall's records hide the sign-in token. Next, on my iPhone, in a private Safari tab. The storage test needs LiftLens left alone in Chrome and on the home screen until 2027-01-01, and a private tab shares no storage with either.
1. Go through Overview, a report, Progress and the 3D figure.
2. Save a check-in on Wi-Fi with the live guide, and one on mobile data with my arms off on purpose. The second should show "Use photo" and save flagged, with the angles in its explanation (step 3 of [ADR-013](docs/adr/013-live-pose-guide.md)).
3. Within three hours, look at what the firewall flagged ([how](infra/README.md#reference-the-free-plan-and-its-firewall)). If it flagged none of my requests, switch it from counting to blocking and save one more check-in. At the same time, decide on a limit per IP address.

Also still open: sign in on the live site once and check that my check-ins show up.

**The new look on my phone, and a storage test for photo posters**
Step 1 of [ADR-014](docs/adr/014-posters-and-a-plain-app.md) is built (2026-12-22): a poster for every check-in, made from its two measured widths, and a plain app around it. It has been on the live site since the same day, but the signed-in pages have only been seen on the laptop.

The storage test started on 2026-12-23: I signed in to LiftLens in Chrome and from the home screen, and I don't open it in either until 2027-01-01. If I'm still signed in then, the phone kept what the page stored (the sign-in itself lasts 30 days). Photo posters (step 2) depend on the answer.

After that, or while the storage test runs, since it needs only the phone's camera and the laptop: session A of the [arm-angle sweep](docs/arm-angle-sweep.md), about 18 photos at 8° to 30° in a random order. `calibrate.html` prints the per-side numbers it needs.

Later: session B of the sweep on another day, then the fit; and step 2 of the guide (arm to waist gap, facing, framing, ghost arms).

Still open from M4:
- A readable address instead of CloudFront's random one: my own domain, free for its first year through the GitHub student pack, and given up after that so the project stays at $0. The Terraform is written and off by default ([ADR-015](docs/adr/015-own-domain-for-a-year.md)); next is registering the name, then the two applies. That's waiting on name.com: GitHub lists me as a verified student with partner offers available, but name.com says my account isn't eligible. I sent them a ticket on 2026-12-26. The domain gets its own pull request once they answer, and nothing else in M4 depends on it. Still to decide: what happens to people's bookmarks and to posters saved on a phone when the name ends. Photo posters wait for this too, because a browser keeps stored files per address.
- Still to look at on a phone: the 3D figure. The diagrams, README and project story are up to date (2026-12-25), and a check-in on my phone through the live site is done (2026-12-21, iPhone, Chrome).
- Let the firewall block, after the iPhone check above. The Free plan also covers my own domain once I have it.

After M4 and before M6: polish the frontend. Some of the design isn't finished enough to show in screenshots. I collect what bothers me on every screen first, starting with the iPhone check above, then fix it on its own branch.

Still open:
- Phone GPU check: Safari's own code is done in the iPhone simulator (it matches Chrome on the same pixels; its resize moves a photo up to 3.4%). Still to do: the 17 calibration photos through `calibrate.html` on my phone as the laptop's exact resized pixels (`dev/fixtures/liftlens-phone-test.zip`), compared with the laptop's readings. If the phone reads differently, a baseline on one device and a check-in on another adds wobble.
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: every screen has been looked at on my phone, an off-angle check-in has saved flagged on the live site, and the storage test has started.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
