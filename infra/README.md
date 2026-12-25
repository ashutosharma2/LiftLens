# Infrastructure

## Scenario

All LiftLens infrastructure is Terraform ([ADR-001](../docs/adr/001-serverless-terraform.md)). The account has no spending cap, so cost guardrails must exist before anything else and must keep working whatever happens to the app.

## Obstacle

- Experimental resources are destroyed often. With everything in one Terraform root, one `terraform destroy` (or one broken app change that fails the whole plan) would take the guardrails with it.
- `prevent_destroy` doesn't solve this: it makes the whole `destroy` fail rather than skipping the protected resources.
- The guardrails need to act on app resources they don't manage.
- User data (measurements and the accounts they belong to) must survive anything done to the app.

## Action

Three Terraform roots, each with its own state:

| Root | Manages | Lifecycle | Applied as |
|---|---|---|---|
| `guardrails/` | Budget, budget action, deploy role, GitHub's roles ([ADR-016](../docs/adr/016-publish-the-site-from-github.md), [ADR-018](../docs/adr/018-apply-the-app-stack-from-github.md)), alert topic, kill switch, CloudWatch alarms and their email topic, the bucket for the app's state ([ADR-017](../docs/adr/017-app-state-in-s3.md)) | Long-lived; never destroyed with the app | SSO admin (`liftlens` profile), so it stays fixable while the deploy role is locked |
| `data/` | Measurement table, Cognito user pool and app client | Long-lived; deletion protection on both ([ADR-006](../docs/adr/006-protected-data-stack.md)) | `liftlens-deploy` role |
| `app/` | API Lambda, Function URL, logs and role (`modules/api`); the app's S3 bucket and CloudFront distribution (`modules/web`) | Can be destroyed and recreated freely, but once the CloudFront pricing plan is on, cancel it first and delete the web ACL it leaves behind, which is billed on its own ([ADR-010](../docs/adr/010-cloudfront-hosting.md)) | `liftlens-deploy` role, which the budget action can lock |

- Every resource gets default tags `Project`, `ManagedBy` and `Stack`. Because the roots don't share state, the kill switch finds app resources by tag (`Project=LiftLens`, `Stack=app`), so it can never stop itself.
- No AWS profile is named in the code; credentials come from the environment (`AWS_PROFILE` locally, a short-lived role on GitHub).
- Provider versions are pinned exactly, and the lock files are committed.

**Alarms** (`guardrails/alarms.tf`, 5 of the 10 always-free alarm metrics). Each checks a 5-minute window:

| Alarm | Fires on | Does |
|---|---|---|
| `liftlens-api-server-errors` | Any 5xx from the API | Emails me, and again when it clears |
| `liftlens-api-throttles` | Any request refused because both concurrency slots were busy | Emails me, and again when it clears |
| `liftlens-table-throttles` | Any read or write the table refused | Emails me, and again when it clears |
| `liftlens-api-flood` | 1,000 or more API requests | Runs the kill switch and emails me, only when it fires |

The email alarms publish to their own topic, `liftlens-ops-alerts`, so they can never stop the app. Only the flood alarm may publish to the guardrail topic.

## Result

- The guardrails stack is deployed (34 resources) and was tested end to end: a direct invoke of the kill switch, then a message through SNS that triggered it automatically.
- The alarms were tested on 2026-12-11. The three email alarms, forced into alarm, each sent their email. A real burst of 1,300 requests (705 ran, 595 were refused with a 429) tripped the flood alarm, which stopped the API within 2 minutes of the first request; it was restored with the steps below. Refused requests counted as throttles, not invocations, so they weren't billed.
- The app stack can be destroyed and rebuilt without touching cost protection or user data.
- The data stack (3 resources) and app stack (15 resources, CloudFront and the site bucket included) are deployed and smoke-tested: sign-up, email confirmation, a saved measurement and the history read back, and a full check-in on an iPhone through the live site.

## Troubleshooting

- **Expired sign-in during apply.** `Error: No valid credential sources found` means the 4-hour SSO session expired. Run `aws sso login --profile liftlens` and retry.
- **"Saved plan is stale".** A failed apply can still write state (for example, lookups only), which invalidates a saved plan. Check the state with `terraform state list`, run `plan` again, review it, then apply the new plan.
- **No reserved concurrency (fixed).** The account's original Lambda limit of 10 allowed none ([ADR-003](../docs/adr/003-lambda-concurrency-exception.md)); after it was raised (to 400 on 2026-10-10, then 1,000 on 2026-10-15), the kill switch and API each reserve 2.
- **CloudFront refused with "Your account must be verified before you can add new CloudFront resources".** An account-level block, not a configuration error: AWS Support has to verify the account first (an Account and billing case is free on the Basic plan). The apply stops at the distribution with everything before it already applied, so the API's address is closed to direct calls until the distribution exists. After AWS confirms, plan and apply the app stack again.
- **The app plan fails with "no matching table" or similar.** The app stack reads the table and user pool created by `data/`; apply `data/` first.

## Restoring after the kill switch

The kill switch does two things, whichever alarm ran it: it sets the app's Lambda concurrency to 0 and disables the CloudFront distribution, so the site is offline too. The email says which alarm fired: the budget (spend over $1) or the flood alarm.

1. Find the cause first: the alarm email, the API's logs, and Cost Explorer for a budget alert.
2. If it was the budget, the budget action has also attached `liftlens-deny-all` to the deploy role and to GitHub's roles. Detach it as the SSO admin: `aws iam detach-role-policy --role-name liftlens-deploy --policy-arn arn:aws:iam::<account-id>:policy/liftlens-deny-all --profile liftlens`, then the same for `liftlens-github-deploy`, `liftlens-github-plan` and `liftlens-github-apply`.
3. Rebuild the package if `backend/api/build/` is missing (`backend/api/build.sh`), then plan the app stack. The plan should show only two changes: `reserved_concurrent_executions` going from 0 to 2, and `enabled` going from false to true on the distribution. Apply it from the laptop, because GitHub refuses a plan that undoes the kill switch; CloudFront takes a few minutes to come back.
4. Check: the site loads, and `curl <site_url>/api/measurements` answers 401 (`Missing sign-in token`).

The real flood test was on 2026-12-11, before the distribution existed. Disabling CloudFront has only been tested with fakes so far.

## Reference: letting GitHub publish the site

Set up once, in this order. The approval rule comes first because GitHub creates a missing environment by itself, without one ([ADR-016](../docs/adr/016-publish-the-site-from-github.md)).

1. In the repo's settings, create the environment `production`: me as the required reviewer, deployments from `main` only, and no bypass for administrators.
2. Plan and apply the guardrails stack. It adds GitHub's sign-in provider and role, and puts the role under the budget lock.
3. Give the workflow its settings. The logs are public, so everything that names an AWS resource is a secret:

```sh
gh variable set USER_POOL_ID --body "$(terraform -chdir=infra/data output -raw user_pool_id)"
gh variable set USER_POOL_CLIENT_ID --body "$(terraform -chdir=infra/data output -raw web_client_id)"
gh secret set AWS_ROLE_ARN --env production --body "$(terraform -chdir=infra/guardrails output -raw github_deploy_role_arn)"
gh secret set AWS_ROLE_ID --env production --body "$(aws iam get-role --role-name liftlens-github-deploy --query Role.RoleId --output text --profile liftlens)"
gh secret set SITE_BUCKET --env production --body "$(terraform -chdir=infra/app output -raw site_bucket)"
gh secret set DISTRIBUTION_ID --env production --body "$(terraform -chdir=infra/app output -raw distribution_id)"
```

The last two read the app's state from S3, so run `export AWS_PROFILE=liftlens-deploy` first; without a sign-in they would save an empty secret. Rebuilding the app stack changes them, so set them again after that. Recreating the role changes `AWS_ROLE_ID`, the internal ID that the workflow hides from its log.

## Reference: letting GitHub change the app stack

Set up once, in this order, before the workflow is merged ([ADR-018](../docs/adr/018-apply-the-app-stack-from-github.md)).

1. In the repo's settings, create the environment `production-app` with the same rules as `production`.
2. Plan and apply the guardrails stack. It adds the two roles and puts them under the budget lock.
3. Give the workflow its settings, from the repo root. The first three belong to the repo, because the plan runs before the approval:

```sh
export AWS_PROFILE=liftlens
gh secret set STATE_BUCKET --body "$(terraform -chdir=infra/guardrails output -raw state_bucket)"
gh secret set PLAN_ROLE_ARN --body "$(terraform -chdir=infra/guardrails output -raw github_plan_role_arn)"
gh secret set PLAN_ROLE_ID --body "$(aws iam get-role --role-name liftlens-github-plan --query Role.RoleId --output text)"
gh secret set AWS_ROLE_ARN --env production-app --body "$(terraform -chdir=infra/guardrails output -raw github_apply_role_arn)"
gh secret set AWS_ROLE_ID --env production-app --body "$(aws iam get-role --role-name liftlens-github-apply --query Role.RoleId --output text)"
```

To approve a change:

1. Open the run on GitHub. Its summary names what changes and gives the run's name and the plan's fingerprint.
2. Read the full plan: `AWS_PROFILE=liftlens-deploy infra/scripts/show-plan.sh <run>`. The fingerprint at the end must match.
3. Approve `production-app`. If the merge changed the site too, approve this run before the site's.

If the run stopped, its summary has the commands to run here. Afterwards choose "Re-run all jobs", not "Re-run failed jobs", so it makes a new plan. After a failed apply, `show-plan.sh` shows Terraform's full output.

If the log says AWS changed but the state couldn't be recorded, there's an `errored.tfstate` next to the plan in the state bucket. Don't re-run; download it, check it, and use `terraform state push` from the laptop first.

## Reference: seeing what a pull request would change

The compare-app workflow shows it on the run's summary page ([ADR-019](../docs/adr/019-compare-the-code-on-a-pull-request.md)). To see it before pushing, commit and run this from the repo root. It needs no AWS sign-in:

```sh
python3 infra/compare/compare_app.py   # origin/main against HEAD
```

If it lists a setting under "Read these in the code" because a new resource has no made-up address, add one to `infra/compare/fake_aws.tftest.hcl`.

## Reference: moving the app state to S3

Done once ([ADR-017](../docs/adr/017-app-state-in-s3.md)), after the guardrails stack has created the bucket. From the repo root:

```sh
cp infra/app/terraform.tfstate infra/app/terraform.tfstate.before-s3   # git-ignored, like every state file
echo "bucket = \"$(terraform -chdir=infra/guardrails output -raw state_bucket)\"" > infra/app/backend.hcl
export AWS_PROFILE=liftlens-deploy
terraform -chdir=infra/app init -migrate-state -backend-config=backend.hcl   # answer yes to copying the state
backend/api/build.sh
terraform -chdir=infra/app plan   # must say "No changes"
```

On another machine, write `backend.hcl` the same way or by hand and run `terraform -chdir=infra/app init -backend-config=backend.hcl`.

If a run is cut off and leaves the lock behind, the next one says who holds it. Make sure nothing is running, then use `terraform -chdir=infra/app force-unlock <lock-id>`. To undo a bad state, copy an older version of `app/terraform.tfstate` over the current one in S3, then plan before anything else.

## Reference: running Terraform

```sh
aws sso login --profile liftlens
export AWS_PROFILE=liftlens

cd infra/guardrails   # or infra/data, infra/app with AWS_PROFILE=liftlens-deploy
terraform init                    # infra/app also needs -backend-config=backend.hcl
terraform plan -out=plan.tfplan   # review every resource
terraform apply plan.tfplan
```

The guardrails root needs `alert_email` in a gitignored `terraform.tfvars`. The app stack's state is in S3; the guardrails and data stacks keep theirs on my laptop (gitignored).
