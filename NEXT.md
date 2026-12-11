# Next session: one task

**Deploy the three-photo API, then take the first three-photo check-in**
Check-ins now average three photos (ADR-009). The waist stays at 65%: 55% failed on fresh photos. The noise band is ±5.1% and the pose tolerance ±2.8°, both from the 2026-12-11 session. Method `2026-10-posemask-v2` has never been deployed, so the deployed API still accepts only the old single-photo body.

1. `aws sso login --profile liftlens`, then `backend/api/build.sh`.
2. Plan the app stack (`AWS_PROFILE=liftlens-deploy terraform -chdir=infra/app plan -out=app.tfplan`); expect one in-place Lambda update and nothing else. Apply only after I've read the plan and said yes.
3. Smoke test: an unauthenticated GET returns 401.
4. Run the app locally and save one three-photo check-in, stepping out of frame between photos. It becomes the new baseline and pose reference.

Still open:
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.
- System-design doc + free CloudWatch alarms, then M4 (which also makes the app usable on a phone). Design plan and apply in CI together with M4 (BACKLOG).

Done when: the API is deployed, a three-photo check-in is saved, and History shows it as the new baseline with the ±5.1% band.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
