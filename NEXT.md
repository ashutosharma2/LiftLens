# Next session: one task

**System-design doc and free CloudWatch alarms**
Check-ins average three photos and the band is ±6.2%, calibrated through the app (ADR-009). The first three-photo check-in (2026-12-11) is the baseline.

1. If the ±6.2% API isn't live yet: `backend/api/build.sh`, plan the app stack, apply only after I've read the plan and said yes.
2. System-design doc: non-functional requirements (I decide them), a capacity check against the free-tier limits, failure modes, the threat model and the risks I accept.
3. Free CloudWatch alarms on API errors and throttling, within the always-free alarm allowance (state its limit before adding any).

Still open:
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.
- M4 next (which also makes the app usable on a phone). Design plan and apply in CI together with M4 (BACKLOG).

Done when: the design doc is written and reviewed, and the alarms are deployed and tested with a forced error.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
