# ADR-016: Publish the site from GitHub, one step at a time

- Status: Accepted. Steps 1 and 2 of 3 are live since 2026-12-25; step 3 is built differently, see ADR-019
- Date: 2026-12-25

## Scenario

Every deploy runs from my laptop. I sign in to AWS, switch to the `liftlens-deploy` role and run a script. That works, but only on this laptop, and nothing ties what's live to what's on `main`.

I want GitHub to do it: show what a pull request would change in AWS, then make the change after I merge and approve it.

## Obstacle

1. The repo is public. Anyone can open a pull request, and anyone can read the job logs.
2. A stored AWS key would work from anywhere until somebody noticed it had leaked.
3. The build runs hundreds of npm packages. If one of them is ever taken over, it runs with whatever access the job has.
4. The pose model isn't in the repo, so a build on GitHub doesn't have it.
5. The budget action locks only the role my laptop uses. A second role would get around the $1 limit.
6. GitHub creates an environment the first time a job names it, with no approval rule. A workflow that arrives before the rule would skip the approval.

## Action

My two rules for GitHub's access: a pull request never reads user data, and `main` never changes permissions. It also works on the app stack only. The accounts, the check-ins and the cost guardrails stay on my laptop.

It's built in three steps, and each one works without the next:

1. Publish the site after a merge (this one).
2. Apply the app stack after a merge. This needs Terraform's state in S3 ([ADR-017](017-app-state-in-s3.md)); how it works is in [ADR-018](018-apply-the-app-stack-from-github.md).
3. Show the plan on the pull request, with a second role that can only read settings. [ADR-019](019-compare-the-code-on-a-pull-request.md) replaced this: it compares the code and needs no role.

For step 1:

- **No stored keys.** GitHub gives each job a signed token that says which repo and environment it runs in. AWS checks it and lends the job a role for 15 minutes.
- **One narrow role,** `liftlens-github-deploy`. It can list, upload and delete files in the site bucket, and clear the cache of the app's CloudFront distribution. It can't touch the table, the user pool, the API or any permission.
- **Only approved jobs from `main`.** The role accepts jobs from this repo's `production` environment and nothing else. GitHub starts those only from `main` and only after I approve, and administrators can't skip it.
- **Two jobs.** The build has no AWS access. The job that has it runs the upload script and three pinned actions from GitHub and AWS, and no npm packages.
- **The budget lock covers this role as well.** Both roles live in the guardrails stack, which GitHub can't change.
- **The pose model is downloaded and checked** against a fixed SHA-256 fingerprint (`frontend/scripts/fetch-model.sh`). A different model would measure differently, so anything else stops the deploy.
- **One upload script** (`frontend/scripts/publish.sh`) for the laptop and GitHub. It refuses an incomplete build, and it deletes old files last, so a run that stops halfway leaves a site that works.
- **A newer merge replaces a run still waiting for approval,** so an old build can't be published over a new one.

What it costs: the sign-in provider and the role are free with no time limit, and GitHub Actions is free for public repos. Each publish uploads about 255 files, around a tenth of a cent, the same as from the laptop.

Alternatives considered:

- **Publish without asking.** Fewer clicks, but the approval is the only thing between a bad merge and the live sign-in page.
- **Let GitHub use the laptop's role.** Nothing new to create, but that role can change anything.
- **Give GitHub all three stacks.** It could then edit the budget lock that is meant to stop it.
- **Put the role in the app stack.** From step 2 on, GitHub would be managing its own permissions.

## Result

Checked on 2026-12-25, without AWS:

- The build job's commands ran in a clean copy of the repo, model download included.
- Against a stand-in for the `aws` command, the upload script ran the right commands in the right order. It uploaded nothing when the model, `index.html`, the bucket name or the sign-in settings were missing.
- The model script refused a changed file and a download with the wrong fingerprint.
- With Terraform's mock provider, the role has exactly the four permissions above, the lock covers both roles, and a looser rule about who may use the role fails the test.

Set up the same day, in the order the obstacles call for: the approval rule on GitHub, then the role and the wider budget lock in AWS (3 added, 2 changed), then the settings. Read back afterwards:

- The `production` environment has me as its only approver, accepts `main` only, and gives administrators no way around it.
- AWS's policy simulator gave the expected answer for all 20 checks. The role can upload, delete, list and clear the cache. It can't read check-ins, users or logs, change permissions, replace the API's code, or touch another account's bucket or an untagged distribution.
- The budget action lists both roles and is on standby.

The first run came with the merge that added it, also on 2026-12-25:

- The build took 25 seconds and then waited for my approval. The publish took 34 seconds, sign-in to AWS included, with no stored key.
- All 255 files on the live site are from that run and identical to a separate build of the same commit.
- The pages load, and the API still answers 401 without a sign-in.
- The public log hid the account ID, the bucket and the distribution, but it showed the role's internal ID. The workflow now hides that as well, and the second run, later the same day, showed `***` in its place.

What the approval still has to catch: whoever controls the site's files controls the sign-in page. In step 2 the same goes for the API's code, which can read check-ins even though GitHub's role can't.
