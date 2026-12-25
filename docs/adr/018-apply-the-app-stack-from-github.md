# ADR-018: Plan and apply the app stack from GitHub

- Status: Accepted. Live since 2026-12-25
- Date: 2026-12-25

## Scenario

GitHub publishes the site after I approve ([ADR-016](016-publish-the-site-from-github.md)), and the app stack's Terraform state is in S3 ([ADR-017](017-app-state-in-s3.md)). A change to the API or to CloudFront still means a plan and an apply on my laptop. I want a merge to start that, with my approval in between.

## Obstacle

1. The logs of a public repo are public. A plan prints the account ID, bucket names and addresses, and so do Terraform's errors.
2. A role that can change permissions can give itself more. One that can't will fail halfway through a plan that includes a permission.
3. I approve a plan, but what runs later could be something else: a new plan, a changed file, or a different API package.
4. The kill switch turns the app off outside Terraform. To Terraform that looks like a mistake to correct, so the next merge would turn it back on.
5. The API package came out different depending on which Python built it. Two libraries weren't pinned, and one file named my laptop's Python. GitHub and my laptop would have kept replacing each other's package.

## Action

My three decisions:

- The public log names the resources and settings that change, never their values. The full plan stays in the private state bucket.
- If a plan changes permissions, the run stops. I apply those from my laptop, then re-run it.
- Publishing the site and changing the app are approved separately.

The workflow is `.github/workflows/deploy-app.yml`:

1. **Test.** The API and scoring tests run without AWS access, because they run other people's packages.
2. **Plan.** GitHub builds the API package, plans, and saves the plan and the package in the state bucket for 7 days.
3. **Check.** `infra/scripts/plan_summary.py` prints the names and decides whether GitHub may go on. No changes means no approval to ask for.
4. **Approve.** I read the full plan on my laptop with `infra/scripts/show-plan.sh`, compare its fingerprint with the one on GitHub, and approve.
5. **Apply.** GitHub applies that saved plan, then checks that the site answers 200 and the API 401 without a sign-in.

Two roles, both in the guardrails stack that GitHub can't change, and both under the $1 lock:

| | `liftlens-github-plan` | `liftlens-github-apply` |
|---|---|---|
| Who gets it | Any job on `main`, before approval | Jobs in the `production-app` environment, after approval |
| Can | Read the app's settings and state, save a plan | Also change settings on 8 of the app's 15 resources |
| Can't | Change the app, or read check-ins, accounts, log lines or site files | Change a permission, create, delete or tag anything, or give the API another role |

The summary script stops the run when a plan would:

- change a permission, or the role the API runs as
- create, delete or replace anything, or touch a kind of resource that isn't on its list
- undo the kill switch, or remove the limit on how many copies of the API may run
- change tags, because the kill switch finds the app by them

The script gives an early stop with instructions. The role is what enforces the first two, even if the script is wrong.

Other details:

- **The approved plan is the one that runs.** The plan and the package each have a fingerprint, passed along inside the run, and the apply refuses anything else. If the state changed in the meantime, Terraform refuses the plan too.
- **The kill switch is checked again right before the apply.** When a distribution changes after the plan, Terraform's AWS provider fetches the new version and sends its update anyway, so an old approval could switch the site back on.
- **One run at a time, and none is cut off.** An apply that's cancelled halfway leaves the state locked. A run that waits for me holds back the next one until I approve or reject it.
- **Planning doesn't lock the state,** so the plan role needs no write access near it.
- **The API package is the same everywhere:** every library is pinned, and whatever depends on the machine is removed. The build prints a fingerprint to compare.

What it costs: the roles and GitHub Actions are free with no time limit. Each saved plan is about 5 MB and is deleted after 7 days, so I expect well under a cent a month.

Alternatives considered:

- **Print the full plan with the private parts hidden.** Easier to review, but anything I forgot to hide would be public for good.
- **Let GitHub change permissions after an approval.** Fewer steps, but then one bad approval could hand over the whole account.
- **One environment for both workflows.** One less thing to set up, but the job that publishes the site could then use this stronger role.
- **Make a new plan when applying.** No saved files, but it might not be the plan I approved.

What gets harder: adding a permission takes a laptop step, and removing one takes two merges, the code that uses it first. A merge that changes both the site and the API starts two runs; the API's goes first.

## Result

Checked on 2026-12-25, before anything existed in AWS:

- **Permissions.** I ran real, read-only plans in sessions limited to exactly the plan role's permissions, and they worked. AWS's policy simulator gave the expected answer for all 124 checks: neither role can read check-ins, accounts or log lines, or change a permission.
- **Plan script.** In copies of the repo against the real AWS, new API code could go on, an added permission stopped with the right laptop commands, no change ended quietly, and a failed plan kept its error private. Nothing public held the account ID, a bucket name or an address.
- **Apply script.** With stand-ins for AWS and Terraform, it applied nothing when the plan or the package differed, the plan had expired, or the kill switch was on. A stale plan and a failed apply stopped with a clear message.
- **Summary script.** 50 tests, including one that plants secret values and checks they never come out.
- **API package.** Python 3.12 and 3.14, with different file permissions, gave the same package, and the zip files were identical.

Set up the same day, in the order that keeps the approval rule ahead of everything that needs it: the `production-app` environment, then the roles and the wider budget lock (4 added, 2 changed), then the five secrets. Read back afterwards:

- `production-app` has the same rules as `production`: I'm the only approver, `main` only, and no way around it for administrators.
- Each role has its own policy and nothing else, and 20 checks against the real roles gave the expected answers.
- The budget action lists all four deploy roles and is on standby.

The first run came with the merge, also on 2026-12-25, with one real change: the API package.

- The plan took 45 seconds and waited for my approval. Its fingerprint was the same on GitHub and on my laptop. The apply took 54 seconds.
- The API now runs exactly the approved package, a new plan from my laptop says "No changes", and GitHub's apply role made one change in AWS: the API's code.
- The site and the API answered as before. A made-up token with a real key ID was refused, so the signature check works in the new package too.
- The public log has no account ID, bucket name, role ID or address in it.

Not seen in a real run yet: a stop for a permission change, a failed apply, and a change to CloudFront.

What the approval still has to catch: new API code runs with the API's own role, which can read and write check-ins. Neither role nor the script can tell good code from bad.
