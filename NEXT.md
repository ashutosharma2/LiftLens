# Next session: one task

**M4: host the app on S3 and CloudFront**
The API, the alarms and the system-design doc are done. Hosting the app on CloudFront gives it an HTTPS address, which is what lets the camera and sign-in work on a phone.

1. Design it first, with the free-tier limit, permanence and overage stated for every new resource (S3, CloudFront, any certificate or DNS).
2. Decide how the API is reached through CloudFront, so it can stop accepting direct requests (system-design.md, section 5).
3. Design plan and apply in CI alongside it (BACKLOG: how much of a plan to print, and the state bucket's cost).

Still open:
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: the app loads from its CloudFront address on a phone, and a check-in can be saved from there.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
