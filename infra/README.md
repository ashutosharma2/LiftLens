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
| `guardrails/` | Budget, budget action, deploy role, GitHub's roles ([ADR-016](../docs/adr/016-publish-the-site-from-github.md), [ADR-018](../docs/adr/018-apply-the-app-stack-from-github.md)), alert topic, kill switch, CloudWatch alarms and their email topic, the bucket for the app's state ([ADR-017](../docs/adr/017-app-state-in-s3.md)), my everyday read-only sign-in ([ADR-020](../docs/adr/020-two-aws-sign-ins.md)) | Long-lived; never destroyed with the app | The admin user (`liftlens-admin` profile), so it stays fixable while the deploy role is locked |
| `data/` | Measurement table, Cognito user pool and app client | Long-lived; deletion protection on both ([ADR-006](../docs/adr/006-protected-data-stack.md)) | `liftlens-deploy` role |
| `app/` | API Lambda, Function URL, logs and role (`modules/api`); the app's S3 bucket and CloudFront distribution (`modules/web`) | Can be destroyed and recreated freely, but cancel the CloudFront Free plan first and delete the firewall it leaves behind, which is billed on its own ([the steps](#reference-the-free-plan-and-its-firewall)) | `liftlens-deploy` role, which the budget action can lock |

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

- The guardrails stack is deployed (38 resources) and was tested end to end: a direct invoke of the kill switch, then a message through SNS that triggered it automatically.
- The alarms were tested on 2026-12-11. The three email alarms, forced into alarm, each sent their email. A real burst of 1,300 requests (705 ran, 595 were refused with a 429) tripped the flood alarm, which stopped the API within 2 minutes of the first request; it was restored with the steps below. Refused requests counted as throttles, not invocations, so they weren't billed.
- The app stack can be destroyed and rebuilt without touching cost protection or user data.
- The data stack (3 resources) and app stack (15 resources, CloudFront and the site bucket included) are deployed and smoke-tested: sign-up, email confirmation, a saved measurement and the history read back, and a full check-in on an iPhone through the live site.

## Troubleshooting

- **Expired sign-in during apply.** `Error: No valid credential sources found` means the 4-hour session expired. Sign in as the admin again ([the two sign-ins](#reference-the-two-sign-ins)) and retry.
- **`liftlens-admin` answers as the everyday user.** The sign-in link was approved in a window where the everyday user was signed in, or the command line is still using access it copied before, which it keeps for up to 4 hours. Run the sign-out commands from [the two sign-ins](#reference-the-two-sign-ins), then sign in again.
- **"Saved plan is stale".** A failed apply can still write state (for example, lookups only), which invalidates a saved plan. Check the state with `terraform state list`, run `plan` again, review it, then apply the new plan.
- **No reserved concurrency (fixed).** The account's original Lambda limit of 10 allowed none ([ADR-003](../docs/adr/003-lambda-concurrency-exception.md)); after it was raised (to 400 on 2026-10-10, then 1,000 on 2026-10-15), the kill switch and API each reserve 2.
- **CloudFront refused with "Your account must be verified before you can add new CloudFront resources".** An account-level block, not a configuration error: AWS Support has to verify the account first (an Account and billing case is free on the Basic plan). The apply stops at the distribution with everything before it already applied, so the API's address is closed to direct calls until the distribution exists. After AWS confirms, plan and apply the app stack again.
- **The app plan fails with "no matching table" or similar.** The app stack reads the table and user pool created by `data/`; apply `data/` first.

## Restoring after the kill switch

The kill switch does two things, whichever alarm ran it: it sets the app's Lambda concurrency to 0 and disables the CloudFront distribution, so the site is offline too. The email says which alarm fired: the budget (spend over $1) or the flood alarm.

1. Find the cause first: the alarm email, the API's logs, and Cost Explorer for a budget alert.
2. If it was the budget, the budget action has also attached `liftlens-deny-all` to the deploy role and to GitHub's roles. Sign in as the admin ([the two sign-ins](#reference-the-two-sign-ins)) and detach it: `aws iam detach-role-policy --role-name liftlens-deploy --policy-arn arn:aws:iam::<account-id>:policy/liftlens-deny-all --profile liftlens-admin`, then the same for `liftlens-github-deploy`, `liftlens-github-plan` and `liftlens-github-apply`.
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

The last two read the app's state from S3, so run `export AWS_PROFILE=liftlens` first; without a sign-in they would save an empty secret. Rebuilding the app stack changes them, so set them again after that. Recreating the role changes `AWS_ROLE_ID`, the internal ID that the workflow hides from its log.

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
2. Read the full plan: `AWS_PROFILE=liftlens infra/scripts/show-plan.sh <run>`. The fingerprint at the end must match.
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

## Reference: the two sign-ins

My everyday user only reads; changing anything needs a separate admin user ([ADR-020](../docs/adr/020-two-aws-sign-ins.md)).

| Profile | Signs in as | Use it for |
|---|---|---|
| `liftlens` | My everyday user | Plans, logs, alarms, and reading a GitHub plan before approving it. Costs too, but only in the console: the command line is billed at $0.01 per request |
| `liftlens-admin` | The admin user | The guardrails stack, undoing the budget lock, anything in the console that changes AWS |
| `liftlens-deploy` | A role the admin switches into | The data and app stacks |

To change something, sign in as the admin. Copy the printed link into a private browser window. Clicking it opens the normal one, which is already signed in as the everyday user.

```sh
aws sso login --profile liftlens-admin --no-browser
aws sts get-caller-identity --profile liftlens-admin --query Arn --output text   # must end in the admin's username
```

Sign out as soon as it's done, and close the private window. The first command signs out both users. The second deletes what it leaves behind: credentials for `liftlens-deploy` that work for up to an hour.

```sh
aws sso logout
find ~/.aws/cli/cache -name '*.json' -delete
aws sso login --profile liftlens
```

Set up once, in this order, so there's always one sign-in with full access that works:

1. In the IAM Identity Center console, add the admin user. Its email address must be different from the everyday user's. Accept the invitation in a private window, set a password and register MFA.
2. Under AWS accounts, assign the admin user to the account with the `AdministratorAccess` permission set. Pick the existing one; creating another fails, because the name is taken.
3. In `~/.aws/config`, add the admin's own session and profile, and set `source_profile = liftlens-admin` under `[profile liftlens-deploy]`:

```ini
[sso-session liftlens-admin]
sso_start_url = <the same as in [sso-session liftlens]>
sso_region = ap-south-1
sso_registration_scopes = sso:account:access

[profile liftlens-admin]
sso_session = liftlens-admin
sso_account_id = <account-id>
sso_role_name = AdministratorAccess
region = ap-south-1
```

4. Sign in as the admin with the commands above. `aws sts get-caller-identity --profile liftlens-deploy` has to work too.
5. Put `everyday_user` in `infra/guardrails/terraform.tfvars`, then plan and apply the guardrails stack as the admin.
6. Under `[profile liftlens]`, set `sso_role_name = liftlens-read-only`. Sign in again and check that a plan works and that listing the accounts is refused.
7. Last, in the console, remove `AdministratorAccess` from the everyday user. Keep the admin user's: AWS deletes the role when nobody has it.

If neither user can get in, sign in as root and assign access again in IAM Identity Center.

## Reference: the Free plan and its firewall

The site has been on CloudFront's Free plan since 2026-12-26 ([ADR-010](../docs/adr/010-cloudfront-hosting.md)). Subscribing created a firewall (an AWS WAF web ACL) that checks every request. Both were made in the console and aren't in Terraform, so changes to them need the admin user in a private window ([the two sign-ins](#reference-the-two-sign-ins)). The plan is $0 only while it stays on Free: Pro is $15 a month, and Bot Control costs extra.

The firewall has three of AWS's rule groups, all set to count: they flag a request and let it through. To see what they flagged in the last three hours, which is as far back as AWS keeps the details (macOS `date`):

```sh
export AWS_PROFILE=liftlens
ACL=$(aws wafv2 list-web-acls --scope CLOUDFRONT --region us-east-1 --query 'WebACLs[0].ARN' --output text)
for rules in AmazonIpReputationList CommonRuleSet KnownBadInputsRuleSet; do
  echo "$rules"
  aws wafv2 get-sampled-requests --scope CLOUDFRONT --region us-east-1 --web-acl-arn "$ACL" \
    --rule-metric-name "AWS-AWSManagedRules$rules" --max-items 500 \
    --time-window "StartTime=$(date -u -v-175M +%Y-%m-%dT%H:%M:%SZ),EndTime=$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    --query 'SampledRequests[].[Timestamp,Request.Method,Request.URI,RuleNameWithinRuleGroup]' --output text
done
```

An empty list only means something if counting works, so send a request that should be flagged, `curl -H 'User-Agent:' <site_url>`, and look for `NoUserAgent_HEADER` under `CommonRuleSet`.

The firewall hides one header, `x-liftlens-token`, because it carries the sign-in token. That setting has to be there before anyone uses the app through a new firewall: in the AWS WAF console, open the web ACL (Global), then Logging and metrics, Data protection settings, scope Global, and add that single header with substitution.

To switch from counting to blocking, open the distribution in the CloudFront console, go to its Security tab and turn off monitor mode for the protections. Then save a check-in to make sure the app still works.

Before `terraform destroy` on the app, cancel the plan in the CloudFront console; a Free plan ends at once. Then delete the web ACL in the AWS WAF console, or it's billed every month.

## Reference: running Terraform

```sh
aws sso login --profile liftlens-admin --no-browser   # open the link in a private window
export AWS_PROFILE=liftlens-admin

cd infra/guardrails   # or infra/data, infra/app with AWS_PROFILE=liftlens-deploy
terraform init                    # infra/app also needs -backend-config=backend.hcl
terraform plan -out=plan.tfplan   # review every resource
terraform apply plan.tfplan
```

Only to look, `AWS_PROFILE=liftlens terraform plan -lock=false` is enough: the everyday sign-in can't write the lock that a plan of the app stack normally takes.

The guardrails root needs `alert_email` and `everyday_user` in a gitignored `terraform.tfvars`. The app stack's state is in S3; the guardrails and data stacks keep theirs on my laptop (gitignored).
