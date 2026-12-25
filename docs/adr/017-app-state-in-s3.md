# ADR-017: Keep the app stack's Terraform state in S3

- Status: Accepted. The app's state is in S3 since 2026-12-25
- Date: 2026-12-25

## Scenario

[ADR-016](016-publish-the-site-from-github.md) lets GitHub publish the site. The next step is letting it plan and apply the app stack after a merge. To plan anything, Terraform needs its state: the file that records which AWS resources it manages. That file only exists on my laptop.

## Obstacle

1. The state names every resource and contains the account ID, so it can't go in a public repo or in GitHub's own file storage, which anyone signed in to GitHub can download from.
2. Once GitHub and my laptop both use it, two runs at the same time could overwrite each other.
3. A damaged state file is hard to repair, and today there is one backup, next to the original.
4. S3 has no permanent free tier on this account.

## Action

The app stack keeps its state in a private S3 bucket (`infra/guardrails/state_bucket.tf`, `infra/app/backend.tf`).

- **Only the app's state moves.** GitHub works on the app stack only, so it has no use for the other two. The guardrails state also holds my email address. Both stay on my laptop.
- **The bucket is in the guardrails stack,** which is never destroyed and which GitHub can't change.
- **Private, HTTPS only, and versioned.** A replaced state is kept for 90 days, so a bad write can be undone.
- **One run at a time.** Terraform puts a lock file next to the state (`use_lockfile`), so no database is needed for locking.
- **Saved plans are deleted after 7 days.** Step 2 keeps the full plan here for me to read, because the public log only names what changes. The current state itself never expires.
- **The bucket's name stays out of the repo,** in a git-ignored `backend.hcl`.

What it costs: about $0.025 per GB a month, and about $0.005 per 1,000 writes. The state is 49 KB, so I expect well under a cent a month. S3 has no spending cap of its own; the $1 budget covers it like everything else.

Alternatives considered:

- **Commit the state to the repo,** or keep it as a GitHub artifact. Free, but both are readable by strangers.
- **Move all three stacks.** It would also cover losing my laptop. It would put the guardrails' state in the same bucket GitHub uses, so I'd rather decide that on its own.
- **A DynamoDB table for the lock.** The older way; Terraform has deprecated it.

What gets harder: every app command now needs an AWS sign-in, even `terraform output`, and the deploy role can't read the state while the budget lock is on.

## Result

Checked first without AWS, on 2026-12-25:

- I rehearsed the move with a copy of the real state and a stand-in for S3 on my laptop. All 23 entries and the outputs arrived identical, and the original was left behind as a backup.
- A second run was refused while the first one held the lock.
- With Terraform's mock provider, the bucket is closed to the public and versioned, only saved plans expire, and GitHub's site role has no access to it. The test fails when versioning is off or when the state would expire.

Then for real, the same day:

- Terraform created the bucket and its four settings (5 added). Read back from AWS, public access is blocked, versioning is on, and no rule expires the current state.
- Before the move, a plan said "No changes". After it, the state in S3 has the same 23 entries and outputs as the backup, and the plan still says "No changes".
- The site and the API answered as before.

Not tested: bringing back an older version of the state.

## Troubleshooting

- After the backend setting is added, app commands stop with "Backend initialization required" until the state has moved. So the move comes before the merge ([steps](../../infra/README.md#reference-moving-the-app-state-to-s3)).
- The move gave the state a new internal ID (its lineage), as the rehearsal had shown. The old local file is still a good backup, but Terraform only takes it back with `terraform state push -force`.
