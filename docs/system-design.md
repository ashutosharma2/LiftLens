# System design

## Summary (SOART)

- **Scenario:** LiftLens is built for me and a few friends, at $0 a month, with photos that never leave the device. The [ADRs](adr/) explain single decisions and [architecture.md](architecture.md) draws the parts, but nothing said what the system as a whole has to deliver, how much it can take, how it fails or who might attack it.
- **Obstacle:** a design can only be judged against requirements, and some gaps (a public API address, no backups) are only acceptable if they are chosen on purpose.
- **Action:** set the requirements, checked capacity against the always-free limits with measured sizes, listed each failure mode and threat with what handles it, and recorded the risks I accept.
- **Result:** the current design meets every requirement with a wide margin. Two limits came out of the check. A request flood could cost money before the budget noticed, so a flood alarm now runs the kill switch within about 2 minutes, tested with a real burst. Each History load reads a user's whole history, which has a planned fix.
- **Troubleshooting:** the flood risk was found while writing the threat model. Reserved concurrency had looked like a cap on spend, but it caps how many requests run at once, not how many arrive. The test burst also showed the alarm's request count includes refused requests, which is what lets a throttled flood still trip it.

## 1. Requirements

| Requirement | Target | Why |
|---|---|---|
| Users | Under 10: me and a few friends | V1 is personal; designing for more would add cost and moving parts nobody needs yet |
| Speed | A save or a History load within 3 s, including the first request after a quiet spell | Measuring runs on the device and isn't part of this; the wait is only the round trip |
| Availability | A day down is acceptable. If the kill switch stops the app, it stays off until I restore it by hand | It's a weekly habit, not something anyone depends on hour to hour |
| Data loss | No backups; losing the history is an accepted risk (section 5) | Backups aren't in the always-free tier |
| Cost | $0 a month; spending over $1 stops the app and locks deploys | The account has no spending cap of its own ([guardrails](../infra/README.md)) |
| Privacy | Photos never leave the device; only numbers are stored | [ADR-002](adr/002-pose-extraction-in-browser.md) |
| Explainability | Every score shows its formula, its inputs and one sentence | [Scoring](scoring.md) |

## 2. Capacity check

**Usage.** Each user checks in about once a week. One check-in makes about six API calls: History when the app opens, one History read per photo for the baseline's arm angle (three), the save, and History again after saving. Ten users checking in weekly come to roughly 300 calls a month; with extra History visits, well under 1,000.

| Resource | Always-free limit | Ten users use | Headroom |
|---|---|---|---|
| Lambda requests | 1,000,000 a month | Under 1,000 | Over 1,000× |
| Lambda compute | 400,000 GB-seconds a month | Under 100 (256 MB; 1 to 20 ms warm, about 2 s for a slow first request) | Over 4,000× |
| DynamoDB storage | 25 GB | About 0.4 MB a year (a check-in is about 0.7 KB) | Effectively unlimited |
| DynamoDB writes | 5 a second provisioned (25 free) | One per save | Ample |
| DynamoDB reads | 5 a second provisioned (25 free) | See below | Fine for about a year of history |
| Cognito users | 10,000 monthly active users (Lite tier) | Under 10 | 1,000× |
| CloudWatch Logs | 5 GB a month | Kilobytes; kept 7 days | Effectively unlimited |
| CloudFront Free plan | 1,000,000 requests and 100 GB a month; beyond that it may be slowed down, never billed | 3,793 requests in the 30 days to 2026-12-26, mostly testing | Over 250× |
| Data out to the internet, outside CloudFront | 100 GB a month | Kilobytes | Effectively unlimited |

**API concurrency.** The API reserves 2 concurrent executions. A warm request takes 1 to 20 ms, so two slots handle well over a hundred requests a second; ten users never need more than two at once. A request beyond the limit is refused by Lambda (429) and the app says "Something went wrong. Try again."

**Speed.** Warm requests take 1 to 20 ms on the server. The first request after a quiet spell measured 1.6 to 2 s, inside the 3 s target but without much room.

**History reads grow with history.** A History load reads all of a user's check-ins in one query. Reads cost half a unit per 4 KB, so after about a year of weekly check-ins (52 items, about 36 KB) one load needs the table's full 5 reads a second. DynamoDB keeps up to five minutes of unused capacity as a burst allowance, so occasional loads still succeed; several long histories loaded at once could be refused with a 503. The app loads the history once per visit, and again after a save, and every screen shares that copy ([ADR-011](adr/011-pages-around-the-score.md)). Reading only recent check-ins is in the [backlog](../BACKLOG.md).

## 3. Failure modes

| Failure | What the user sees | What handles it |
|---|---|---|
| Slow first request after a quiet spell | A wait of up to about 2 s | Inside the 3 s target |
| Table over its provisioned rate | "LiftLens is busy right now. Try again in a moment." (503) | Throttled, never billed ([ADR-006](adr/006-protected-data-stack.md)); retry. An alarm emails me |
| More than two API requests at once | "Something went wrong. Try again." (429) | Retry. An alarm emails me |
| A bug in the API | "Something went wrong. Try again." (500, details only in the logs) | An alarm emails me within about 5 minutes; logs kept 7 days |
| Sign-in expired | Sent to the sign-in page | ID tokens last an hour and refresh automatically for 30 days |
| Cognito unavailable | Can't sign in or save | Managed service; wait |
| Region outage (ap-south-1) | The app is down | Single region by choice; a day down is acceptable |
| Kill switch fires (spend over $1, or 1,000 requests in 5 minutes) | The whole app is offline: CloudFront is disabled and the API refuses every request | Intended. A budget trip also locks deploys; I restore by hand after finding the cause ([steps](../infra/README.md#restoring-after-the-kill-switch)) |
| Measuring models fail to load | "The measuring models couldn't load or run on this device…" | Retry on a better connection |
| A photo can't be trusted | A retake with a message saying how to fix it | [ADR-008](adr/008-capture-checks-and-pose-matching.md) |
| App and API on different versions | The save is rejected with a 400 that names the problem | The API accepts only the current method and body; deploy the API before the app |
| `terraform destroy` on the app | Nothing: accounts and history survive | Separate data stack with deletion protection ([ADR-006](adr/006-protected-data-stack.md)) |

## 4. Threat model

**What's worth protecting:** user accounts (emails and passwords, held by Cognito), the check-in numbers, the AWS bill and account, and the public repo. Photos aren't on the list because they are never stored anywhere but the user's device.

**Where trust stops:** the browser runs on the user's device, so every request is treated as possibly edited ([architecture.md, section 7](architecture.md#7-trust-boundaries)).

| Threat | What stops it | Status |
|---|---|---|
| Reading or writing someone else's history by editing a request | The user ID comes only from a verified token: RS256 signature, issuer, audience, expiry and token type are all checked. Tests cover forged signatures, edited IDs and expired tokens | Handled |
| Impossible or oversized values | Exact fields, value ranges, exactly three photos, a plausible ratio for each, a 2 KB cap; the server computes every ratio itself | Handled |
| Photo leak | Photos never leave the device | Handled by design |
| Flooding the public API to run up the bill | A flood alarm runs the kill switch at 1,000 requests in 5 minutes. Tested with a real burst: the API stopped within 2 minutes, after 1,300 requests, well inside the free million. Requests refused after that count as throttles, not invocations, so they aren't billed | Handled; a slower flood just under the line is in section 5 |
| Guessing which emails have accounts | Cognito returns the same error whether or not an account exists | Handled |
| Weak passwords | At least 12 characters with upper case, lower case and numbers | Partly: no MFA |
| Password sent with the plain sign-in flow | The app uses SRP, so the password never leaves the browser; the plain flow is still enabled on the app client for command-line smoke tests | Open, in the backlog |
| Token theft from the browser | Tokens live in the browser's storage. There are no third-party scripts, React escapes what it renders, and a Content Security Policy in the built page lets scripts come only from LiftLens and connect only to the API and Cognito, so an injected script couldn't send a token anywhere ([ADR-010](adr/010-cloudfront-hosting.md)) | Handled |
| Sign-in tokens in the firewall's records | The firewall keeps request details for three hours, and my everyday AWS sign-in can read them. It writes `REDACTED` in place of the token's header ([ADR-010](adr/010-cloudfront-hosting.md)) | Handled |
| A library sending data out of the browser | MediaPipe's library includes a usage logger that can post to Google. The Content Security Policy refuses that connection | Handled |
| Stolen AWS access | Sign-in through IAM Identity Center with short-lived sessions and no access keys. The everyday user only reads, and can't see check-ins or accounts; changes need a separate admin user with its own password and MFA ([ADR-020](adr/020-two-aws-sign-ins.md)). The root user has MFA and no keys; the budget action can lock every deploy role | Mostly: while the admin user is signed in, a stolen session could change anything (section 5) |
| Tampered CI or dependencies | Actions pinned to exact commits, a read-only checks workflow with no AWS credentials, required checks on `main`, installs from the lockfile. Publishing the site from GitHub keeps the npm build away from AWS access and waits for my approval ([ADR-016](adr/016-publish-the-site-from-github.md)). Changing the app from GitHub waits for my approval of one exact plan and can't change permissions ([ADR-018](adr/018-apply-the-app-stack-from-github.md)). A pull request can show what it would change because that job has nothing to leak: no AWS access and no secrets ([ADR-019](adr/019-compare-the-code-on-a-pull-request.md)) | Handled for the checks; dependency updates are reviewed by hand |
| Secrets or photos in the public repo | Terraform state, variable files, `.env` files, photos and model files are ignored by Git; a local hook blocks photo files; workflows print nothing account-specific | Handled |
| Deleting user data | Data stack separate from the app, deletion protection on the table and the user pool | Handled, but there are no backups (section 5) |

## 5. Accepted risks

| Risk | Impact | Why it's accepted | Revisit |
|---|---|---|---|
| No backups | A bug, a bad edit or a regional loss could wipe history that can't be retaken | Backups aren't always-free; the data is numbers only and the users are a few friends | If anyone comes to depend on their history |
| A slow flood just under the alarm line | At most about $1.40 a month (about 3 requests a second never trips the 1,000-in-5-minutes alarm) | Small, and the $1 budget catches it. Since M4 the API answers only CloudFront, which shuts its direct address, but a request without a sign-in sent through the site still runs the API for a moment before it's refused | When the firewall that came with the Free plan starts blocking, after a check-in from my iPhone: it can also limit requests per IP address, at no extra cost |
| The firewall only counts for now | A known attack pattern is flagged but still reaches the site and the API | The token check, the validation and the flood alarm don't depend on it, and blocking a friend by mistake would be hard to notice ([ADR-010](adr/010-cloudfront-hosting.md)) | After a check-in from my iPhone |
| Single region | A regional outage takes the app down | A day down is acceptable | If availability needs change |
| Terraform state on one laptop | Losing the laptop means importing every resource back into Terraform | The app stack's state is in S3, versioned, for well under a cent a month ([ADR-017](adr/017-app-state-in-s3.md)); the guardrails and data stacks, 41 resources I rarely change, stay local | M5 |
| An admin user with full access | A session stolen while it's signed in could change anything in AWS, for up to 4 hours | It's used a few days a month at most and signed out afterwards, and something has to be able to repair everything ([ADR-020](adr/020-two-aws-sign-ins.md)) | If changes from the laptop become frequent |
| My GitHub sign-in can approve a deploy | Whoever takes it over could change the site and the app, but not permissions, user data or the guardrails | I'm the only reviewer, so there's no second person to ask; GitHub's roles are narrow | If someone else joins the project |
