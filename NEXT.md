# Next session: one task

**Free CloudWatch alarms on API errors and throttling**
The system-design doc is written (docs/system-design.md). Its failure-modes table says a bug or throttling is only visible in the logs today, so the alarms come next.

1. Decide what should alert, and how (email through the existing SNS topic, or a new one).
2. Before adding anything, state the always-free alarm allowance, whether it's permanent, and what happens past it.
3. Add the alarms in Terraform, plan, apply only after I've read the plan and said yes.
4. Test each alarm with a forced error.

Still open:
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.
- M4 next (which also makes the app usable on a phone). Design plan and apply in CI together with M4 (BACKLOG).

Done when: the alarms are deployed, each one has fired once on a forced error, and the email arrived.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
