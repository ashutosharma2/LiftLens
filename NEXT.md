# Next session: one task

**Finish M4 once AWS verifies the account for CloudFront**
The M4 code is merged (ADR-010) and mostly applied, but AWS refused to create the CloudFront distribution until the account is verified, which takes an Account and billing case with AWS Support. Until then the API is deliberately closed: it only answers CloudFront's signed requests, and CloudFront doesn't exist yet, so the app can't save or load history.

1. When AWS confirms: `aws sso login --profile liftlens`, `backend/api/build.sh`, plan the app stack. Expect only the distribution, the bucket policy and the two CloudFront permissions on the API. Apply only after I've read the plan and said yes.
2. `AWS_PROFILE=liftlens-deploy frontend/scripts/write-env.sh`, then `AWS_PROFILE=liftlens-deploy frontend/scripts/deploy.sh`.
3. Test: the site loads, refreshing /progress and /check-ins/1 works, the API's own address answers 403, `/api/measurements` through CloudFront answers 401, the .wasm files are served as `application/wasm`, and the console shows no Content Security Policy errors.
4. Subscribe the distribution to the flat-rate Free plan in the CloudFront console.
5. A check-in on my phone, then the diagrams, README status and project story. It's also the first real photo through the redesigned check-in, and the first look at the 3D figure on a phone.

Still open:
- BACKLOG: side-on photos, flexed poses, body touching the frame edges, back photos as a feature.

Done when: the app loads from its CloudFront address on a phone, and a check-in can be saved from there.

## End of every milestone
- Update README.md (status table, key decisions) and docs/architecture.md (all diagrams; solid = built, dashed = planned).
- Update docs/project-story.md: new actions, results and every real error hit (problem, cause, fix, lesson).
- Commit, add one line to LOG.md, set the next single task here.
