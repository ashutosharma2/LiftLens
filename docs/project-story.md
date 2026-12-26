# LiftLens: the project story (SOART)

Scenario, Obstacle, Action, Result, Troubleshooting. This is how LiftLens was planned and built, the decisions behind it, and what went wrong along the way. The detailed reasoning for each decision is in the [ADRs](adr/).

**Status:** in progress. Cost guardrails (M0), the measurement engine (M1), the backend (M2) and the browser app (M3) are done. The app is live on CloudFront (M4), and I've done a full check-in with it on my iPhone; it's on CloudFront's Free plan, and what's left there is a readable address and a last check on the phone. GitHub tests every pull request and deploys what I approve, and my everyday AWS sign-in only reads (M5).

---

## S: Scenario

**Gym-goers can't objectively track physique progress from photos.**

Progress photos are compared by eye. Lighting, camera distance, posture and memory all change from one week to the next, so it's hard to tell whether your shoulders actually got wider or the photo was just taken closer. Body-fat scales and tape measures exist, but none of them answer the question a lifter asks in the mirror: *is my shape changing?*

I wanted an app that turns a front-facing photo into a number you can track and check, with every result explained in plain English, and that I could run in public as a portfolio project.

Two personal constraints shaped everything:

- **It must cost $0/month.** My AWS account is on the Paid plan, which has no automatic spending cap. A single mistake (an always-on database, a NAT gateway) bills every hour until someone notices.
- **I'm new to AWS and Terraform.** I needed to be able to explain every resource and every permission, not just get something running.

## O: Obstacles

1. **No safety net on spending.** On a Paid-plan account, cost protection has to be built before anything else is deployed. Budget alerts alone only *notify*, hours late; they don't stop anything.
2. **The original design couldn't be free.** My first design (FastAPI, PostgreSQL, Redis, Celery workers) needs servers and a database running 24/7. Every one of them bills by the hour, whether anyone uses the app or not.
3. **Physique photos are extremely sensitive.** Storing people's body photos means being responsible for encrypting, securing and deleting them, and one mistake exposes strangers' images.
4. **A photo shows shape, not size.** Pixel widths change with camera distance, so "waist 640 px" means nothing, and comparing raw pixels between weeks is misleading.
5. **The prototype measured inconsistently.** My Python prototype measured shoulders between the shoulder *joints* but the waist between the body's *edges*, so its headline ratio compared two different kinds of measurement and couldn't show deltoid growth.
6. **The API runs on a device I don't control.** Anyone can edit requests in their browser's developer tools, so the server can't trust anything the browser claims, including who the user is.

## A: Actions

### 1. Built the cost guardrails before anything else

- Locked down the account: root MFA with a passkey, no root access keys, a $1 monthly budget with three alerts, and cost-anomaly alerts lowered from $100 to $1.
- Stopped using root day to day: set up IAM Identity Center so my terminal gets temporary credentials through browser sign-in, with no long-lived access keys on disk.
- Wrote a separate Terraform stack for the guardrails, kept apart from the app so that destroying the app can never remove them:
  - **Budget → SNS → kill-switch Lambda**, which finds app resources by tag, sets Lambda concurrency to 0 and disables CloudFront. It never touches stored data or itself.
  - **Budget action → deny-all policy on a dedicated `liftlens-deploy` role**, so automated deploys stop if spending passes $1.
  - Every permission least-privilege and explained; no wildcard actions in any *allow*.
- Reviewed every `terraform plan` before applying, and tested the kill switch for real: a direct invoke, then a message through SNS, which triggered it automatically.

### 2. Redesigned the architecture to be serverless ([ADR-001](adr/001-serverless-terraform.md))

I replaced the always-on stack with services that bill per use and fit AWS's always-free allowances: Lambda, DynamoDB on-demand, S3 + CloudFront and Cognito, all managed with Terraform. I accepted the trade-off: DynamoDB can't do ad-hoc SQL queries, but V1 only needs "one user's history, newest first".

### 3. Moved the measurement into the browser ([ADR-002](adr/002-pose-extraction-in-browser.md))

My first instinct was to run the pose model in a Lambda. When I weighed it properly, it would have meant storing users' body photos in AWS and paying for a container image every month. So I run MediaPipe in the browser instead. The photo never leaves the device, and the API only ever receives numbers.

- Split the code into `models.ts` (needs the ML models and a browser) and `maths.ts` (pure functions), so the maths can be unit-tested without a model. The waist function takes a single row of the body mask, not the photo.
- Proved the TypeScript port is faithful: a Python script runs the prototype on real photos and saves its inputs and results, and a parity test checks that the TypeScript gets the same numbers within 1%.

### 4. Fixed what the measurements actually mean ([ADR-004](adr/004-scale-free-measurements.md))

- **Both widths edge to edge.** Shoulders are now measured on the body outline like the waist, so building deltoids moves the number. To catch photos where raised arms join the outline, outer shoulder width is compared with joint width; on good photos it's 1.4 to 1.5×, and anything outside 1.1 to 1.8× is flagged.
- **No centimetres.** Ratios cancel pixels within a photo, so shoulder-to-waist is valid at any distance. For comparing widths across photos, I divide by hip-joint width, a bone measurement that doesn't change with training, so it acts as a ruler present in every photo.

### 5. Designed an honest, explainable score ([scoring](scoring.md))

- Tracked one number, shoulder-to-waist, because it was the only measurement that stayed steady across two photos of the same body, and it's the standard V-taper metric lifters already follow.
- Compared users only with their own first photo, never with an "ideal" body or with other users.
- Reported progress as a percent change rather than made-up points, so every result can be checked by hand, and treated changes under ±2% as noise.

### 6. Designed and built the API around a trust boundary ([API contract](api.md), [ADR-005](adr/005-store-ingredients-recompute-scores.md))

- The user ID comes only from the verified sign-in token, never from the request, so nobody can read or write another user's history.
- The server stamps the time and computes the ratio itself; the browser sends raw measurements only.
- Because the photo is gone after each check-in, every measurement stores the raw per-photo values too, so better formulas can be applied to past photos later. Scores are recomputed on every read, so a recalibrated threshold improves the whole history at once.
- Token verification uses a standard library (PyJWT) against Cognito's public keys, cached between requests, with no network call per request.
- Everything that talks to the outside world (keys, clock, database) sits behind small interfaces, so tests run the real logic with fakes.

### 7. Deployed the backend with user data protected ([ADR-006](adr/006-protected-data-stack.md))

- Put the measurement table and the user pool in their own Terraform stack with deletion protection, so tearing down the app can never delete user data. The pool had to move too: each measurement is keyed by the user's Cognito ID, and recreating the pool would issue everyone a new one, orphaning their history.
- Chose provisioned DynamoDB capacity inside the free tier instead of on-demand. It's guaranteed $0, and requests over capacity are throttled rather than billed.
- Opened sign-up to anyone, but only with a verified email, so nobody can register an address they don't own.
- Kept the API's address public for now: the token check protects the data, and a reserved concurrency of 2 caps the cost of junk requests.
- Packaged the API's crypto library for Lambda's Linux on arm64, not for my Mac, and smoke-tested the live API: sign-up, email code, token, a saved measurement and the history read back.

### 8. Built the browser app around the user's flow

- Designed the app as a set of states with clear ways in and out: sign in → history → guided capture → measuring → result → save. Returning users land on their history, not the camera.
- Built my own sign-in screens with Amplify Auth (SRP, so the password never leaves the browser), so sign-in matches the rest of the app.
- Designed capture for someone on their own: the phone is propped up, a body outline and a 10-second countdown guide the pose so both arms are free for the shoulder check, with upload as a fallback. The camera turns off the moment the photo is taken.
- Made Save a separate step, so a bad first photo can't silently become the permanent baseline.
- Measured the photo on the device. The models start downloading as soon as the check-in screen opens, a scan line shows each step, and the shoulder and waist lines are drawn on the photo.
- Turned photo quality into one rule: **retake what's meaningless, flag what's suspicious.** If nobody is found, a joint is cut off or unclear, or there's no outline, the numbers would be meaningless, so only a retake is offered. Arms in the shoulder outline give real but doubtful numbers, which can be saved as flagged.
- Kept all scoring on the server. When "change since last check-in" was first built in the browser with its own copy of the noise rule, it moved into the API.

### 9. Made measuring survive an ordinary room

- Calibrated the noise threshold by deciding the method before seeing any numbers: 10 repeat photos, re-standing and re-propping the phone between each, and a threshold of 2 × the standard deviation of the gap between two photos. A calculator script makes the maths repeatable. Ten readings on the new method gave ±2.4%, replacing the ±2% placeholder.
- The first photos, taken in a lived-in bedroom, gave impossible ratios. Drawing the mask over the photo showed the outline model painting a chair, dark bedding and my arms as part of me.
- Compared outline models on the same photos and switched to the pose model's own outline. It fixed every failure, removed a model download, and got calibrated before shipping ([ADR-007](adr/007-pose-model-outline.md)).
- Because stored measurements can't be re-measured, made one baseline per measuring method. Scores never compare two rulers, and old check-ins stay in the record with a label.

### 10. Taught the app to catch and guide bad photos

- Designed six checks, each made of a signal, a rule and a message saying how to fix it: sideways phone, back photo, too far away, a hand at the shoulder (mirror selfies), arms touching the waist, and a pose that doesn't match the baseline. All are retakes, and only the first failure is shown ([ADR-008](adr/008-capture-checks-and-pose-matching.md)).
- Set every threshold from real photos instead of a guess: a 40% "too far" idea would have rejected the calibration setup, so a distance simulation set it at 15%; the touching rule was checked on seven photos before it was written.
- Found that arm angle moves the ratio more than the noise does, so each check-in stores its arm angle and has to match the baseline photo's.

### 11. Tested a promising change on fresh photos, and changed course ([ADR-009](adr/009-average-three-photos.md))

- Repeat photos had suggested moving the waist row from 65% to 55%, but that height was picked from six on the same photos. I wrote down the pass rule before taking a fresh set: 55% wins only if its spread is half of 65%'s or less. It scored 3.78% against 3.10%, so the waist stayed at 65%.
- The fresh photos showed the real problem: one photo varies about 3.1%, so the ±2.4% band was too narrow. An honest band for single photos would be ±8.8%.
- Tested MediaPipe's bigger pose models against a bar set beforehand. Neither reduced the spread, which showed the noise comes from how you stand, not from the model.
- Each check-in now takes three photos, stepping out of frame between them, and the server averages them. Both thresholds come from the same session: ±6.2% for the noise band and ±2.8° for the pose.
- Moved calibration into the app itself. After the first real check-in, the app's numbers didn't match the Python script's for the same photos, so the thresholds now come from a dev-only page that runs photos through the app's own measuring code.

### 12. Tested every change automatically

- Every pull request and every push to `main` runs the frontend tests, lint and build, the Python test suites and Terraform's format and validation checks on GitHub Actions.
- Started with checks only, on purpose. The workflow has read-only access to the repo and no AWS credentials, so even a broken or tampered workflow can't change anything. Plan and apply in CI came later (section 17), because the repo is public, Actions logs are public too, and a printed plan would show ARNs containing the account ID.
- Pinned each third-party action to an exact commit instead of a version tag, which can be moved to different code, and skipped a release that was only five days old.

### 13. Let a flood stop the app, and tested it for real

- Added four CloudWatch alarms inside the free tier. Server errors, throttled API requests and throttled table reads or writes email me through their own topic, which can't reach the kill switch.
- Turned the flood risk into a guardrail: 1,000 or more API requests in 5 minutes runs the kill switch, minutes after a flood starts instead of hours later when the bill updates.
- Tested it with a real burst of 1,300 requests. The API stopped within 2 minutes of the first request; I restored it from a reviewed plan, and wrote the restore steps down.

### 14. Redesigned the app around the score ([ADR-011](adr/011-pages-around-the-score.md), [ADR-012](adr/012-anatomical-body-map.md))

- Split one long History page into an overview, a progress page, a report per check-in and settings. There's still only one score, so the pages explain it instead of surrounding it with invented numbers.
- Drew the score as a body: its shoulder line is exactly as many times wider than its waist line as the person's ratio.
- Replaced the flat body map with a 3D anatomical figure that turns. It shows the change since the baseline, not the person's own body, and says so. Only the two measured parts are lit.
- Kept every verdict on the server. The comparison says "no verdict" for pairs the server doesn't score.
- Checked 14 screens at eight sizes, with the keyboard alone, with animations off and under the production security policy. A fake camera filming the 3D figure ran the whole check-in without using anyone's photo.
- Replaced the look nine days later, because the dark dashboard with one accent colour could have belonged to any app. Each check-in is now a poster of its two measured widths, drawn to scale, and the rest of the app is plain ([ADR-014](adr/014-posters-and-a-plain-app.md)). A test holds a rise and a fall to the same layout and colours, and it caught me breaking that rule while fixing contrast.

### 15. Put the app online, with the API behind it ([ADR-010](adr/010-cloudfront-hosting.md))

- Served the app from a private S3 bucket through CloudFront, which gives it a free HTTPS address. A phone needs one, because the camera and the sign-in don't work without HTTPS.
- Put the API on the same address at `/api/*` and closed its own. CloudFront signs each request it passes on, and AWS refuses anything unsigned before my code runs.
- Moved the sign-in token to its own header, because CloudFront's signature takes over the usual one.
- Added a Content Security Policy to the built page, so it runs only its own scripts and connects only to the API and Cognito.
- Kept deploys on my laptop: a script builds the app, uploads it and clears CloudFront's cache. On 2026-12-21 I did a full check-in on my iPhone through the live site.
- Moved the site to CloudFront's Free plan, which stays at $0 even under attack. It came with a firewall. I left it counting suspicious requests instead of blocking them until I've seen a check-in from my iPhone go through, because a friend blocked by mistake couldn't tell why.

### 16. Stopped turning check-ins away for the arm angle ([ADR-013](adr/013-live-pose-guide.md))

- Most retakes came from one check: arms more than 2.8° from the baseline's angle. It ran after the countdown, the photo and the measuring, when it was too late to fix anything.
- Added a live guide to the countdown. The outline and arms turn green, amber or orange, with an arrow on the arm to move, readable from 2 m away. It only advises, and the photo is still taken at zero.
- Used the one pose model for both jobs, switching it between camera frames and photos, so a phone doesn't hold it in memory twice. The calibration photos read exactly the same after a round trip.
- Kept photos that are still off. The server leaves the check-in out of progress and says which angle was the problem.
- Stored each side's numbers with every photo, and planned a set of photos at fixed arm angles to find out whether those check-ins can be corrected and counted later.

### 17. Handed deploys to GitHub, and shrank my own access

- Moved deploys off my laptop. After a merge, GitHub publishes the site ([ADR-016](adr/016-publish-the-site-from-github.md)) and applies the app stack ([ADR-018](adr/018-apply-the-app-stack-from-github.md)), but only once I've approved that exact build or plan. It signs in to AWS for a few minutes at a time, with no stored key.
- Gave GitHub's roles hard limits. They can't change permissions: a plan that would do that stops, and I apply that part myself. The budget lock covers them too.
- Kept the public logs clean. They name what changes and never show a value; the full plan stays in a private bucket, and I check its fingerprint before approving.
- Showed on each pull request what it would change in the app stack, with no AWS access at all ([ADR-019](adr/019-compare-the-code-on-a-pull-request.md)). A pull request can edit the scripts it runs, so there's nothing for it to leak.
- Looked up what I had used my own access for. It could use 475 services and had touched 31, and the only repeated jobs were ones GitHub does now. So my everyday sign-in only reads, without check-ins or accounts, and changes need a separate admin user ([ADR-020](adr/020-two-aws-sign-ins.md)).

### 18. Documented as I went

A system-design doc (requirements, capacity check, failure modes, threat model and the risks I accept), nineteen ADRs, an API contract, a scoring document, 15 architecture diagrams that mark what's built and what's planned, and a README.

## R: Results

- **Built to run at $0/month** (the bill showed $0.00 at the last check), with automatic protection: if spending ever passes $1, the app stops and deploys are locked without anyone being awake. The kill switch was tested end to end and fires within about a second of the alert.
- **Photos never leave the device.** There are no stored images to secure, leak or delete, and no container image costs.
- **Measurements you can trust and check:**
  - The TypeScript maths matches the Python reference within 1% on real photos when both start from the same joints and outline. The models themselves read a photo up to 8% differently on a GPU and a CPU, so every threshold comes from the app.
  - A new outline method turned impossible readings in a cluttered room (0.64 to 1.08) into plausible ones (1.61 to 1.90), and each method keeps its own baseline so a method change never shows up as fake progress.
  - Every score shows its formula, its inputs and a one-sentence explanation.
  - The noise band comes from fresh repeat photos, and a change that looked better on old photos (a lower waist row) was rejected when it failed on new ones.
- **Tested:** 209 TypeScript tests and 228 Python tests, run automatically on every pull request (the two photo parity tests skip there, since photos are never committed). The security tests include forged signatures, an edited user ID and expired tokens, and every validation rule in the API contract has a test.
- **Live app:** the site loads from CloudFront, and the API answers only requests that come through it. A stranger can sign up with a verified email, save a measurement and read their history. The stored item holds exactly the ten designed fields: no photo, no email, no score. After the first (cold) request of about 1.5 to 2 seconds, requests take 1 to 19 ms.
- **The whole chain works in a real browser:** the same photo measured 1.785 in the Python reference and 1.78 in the browser. A second check-in from the same session was correctly reported as "no clear change", and the camera light goes off as soon as the photo is taken.
- **Alarms that act:** a burst of 1,300 requests stopped the API within 2 minutes. The 20 requests sent afterwards were refused and counted as throttles, not billed invocations, so a flood now costs about nothing.
- **Deploys I approve, not run:** the first site release from GitHub was live 34 seconds after my approval, and all 255 files matched a separate build. The first API change took 54 seconds, and AWS runs exactly the package I approved.
- **Decisions on record:** nineteen ADRs, each with the alternatives I rejected and why.

## T: Troubleshooting

Each entry gives the problem, its root cause, the fix, and what I took away from it.

### Cost and AWS setup

**A default setting would have broken the $0 rule.**
- *Problem:* enabling IAM Identity Center preselected a "multi-Region" instance.
- *Cause:* multi-Region instances encrypt with a customer managed KMS key, about $1/month per key.
- *Fix:* chose a single-Region instance, then checked that encryption showed "AWS owned key" (free) before continuing.
- *Lesson:* read every default on a setup screen; cost hides in encryption and replication options.

**The cost alert threshold had a hidden second condition.**
- *Problem:* the anomaly alert was set to $1 but also required "AND 40% above expected".
- *Cause:* with AND, both conditions must be true, so the extra percentage could suppress a real alert.
- *Fix:* removed the percentage condition, so the alert fires on $1 alone.
- *Lesson:* also, instant (individual) anomaly alerts need an SNS topic, so I used daily email summaries until Terraform creates one.

**The Lambda concurrency limit made a project rule impossible.**
- *Problem:* the project requires every Lambda to reserve concurrency, but setting it failed.
- *Cause:* the new account's limit is 10 concurrent executions, and AWS keeps at least 10 unreserved, so nothing can be reserved.
- *Fix:* requested an increase to 1,000, built without reservations in the meantime, and recorded the exception and its risk (the kill switch could be briefly crowded out) in [ADR-003](adr/003-lambda-concurrency-exception.md), with a follow-up task.
- *Lesson:* check account quotas early. The limit also turned out to be a free account-wide cap on Lambda spend.

**Terraform refused my approved plan: "Saved plan is stale".**
- *Problem:* my SSO session expired just as I applied, so the apply failed with "No valid credential sources found". After signing in again, Terraform refused the plan I had reviewed.
- *Cause:* the failed attempt had already written a state file holding only lookups (account ID, region, zip file), which changed the state the plan was based on.
- *Fix:* confirmed the state contained no real resources, re-ran the plan, checked it was identical (15 to add, 0 to change, 0 to destroy), and approved it again before applying.
- *Lesson:* Terraform ties a saved plan to the exact state it was made from. That's a safety feature, and any approval should cover the plan that actually runs.

**"DynamoDB on-demand" wasn't free after all.**
- *Problem:* the plan, and the project's own rules, said to use DynamoDB on-demand as a free service.
- *Cause:* checking the pricing page before adding the table (a project rule) showed the always-free tier covers *provisioned* capacity only; on-demand requests are billed from the first one.
- *Fix:* switched to provisioned capacity of 5 reads and 5 writes per second, inside the free 25/25, and updated the rule ([ADR-006](adr/006-protected-data-stack.md)).
- *Lesson:* "serverless" doesn't automatically mean "free"; check each service's free-tier terms.

**The Lambda limit was raised, which changed the cost picture.**
- *Problem:* reserved concurrency had been impossible with a limit of 10 ([ADR-003](adr/003-lambda-concurrency-exception.md)).
- *Cause:* the limit was raised to 400 (and later to the 1,000 originally requested), so reservations became possible, but the account-wide cap of 10 that had been limiting spend disappeared with it.
- *Fix:* reserved 2 for the kill switch (so it can always run) and 2 for the API (now the real cap on how fast junk requests can spend).

### Deploying from GitHub and AWS access

**The same code gave two different packages.**
- *Problem:* the API package built on my laptop didn't match the one GitHub would build.
- *Cause:* two libraries weren't pinned to a version, and one file named the Python that had built it. Every switch between the two would have looked like a change to deploy.
- *Fix:* pinned every library and removed whatever depends on the machine. The build now prints a fingerprint, and it's the same in both places.
- *Lesson:* build it twice in different places before trusting that a plan shows only real changes.

**A check said "no change" when I added a permission.**
- *Problem:* the comparison on a pull request missed a new permission on the API's role.
- *Cause:* the policy mentions an address that Terraform only knows after creating something, so it left the whole policy blank in both versions, and blank equals blank.
- *Fix:* gave every address a fixed made-up value, and listed any edited setting that shows no effect, so I read it myself.
- *Lesson:* a check that can miss something has to say what it couldn't see.

**I signed in as the admin, and the terminal was still the everyday user.**
- *Problem:* after two sign-ins for the new admin user, AWS still answered with my everyday name.
- *Cause:* AWS's records showed that my everyday user had approved both requests, most likely in a browser window that was already signed in. The command line also keeps access it fetched earlier, which would have hidden a correct sign-in.
- *Fix:* pasted the link into the private window where the admin was signed in, and deleted the old copies. The steps now include both.
- *Lesson:* ask AWS who you are before changing anything. "Signed in" doesn't say as whom.

**A check-in through the new firewall proved nothing.**
- *Problem:* I had planned to show that the firewall lets real use through by saving a check-in. It saved, but it would have saved either way.
- *Cause:* the firewall arrived set to count. It flags suspicious requests and lets them all through.
- *Fix:* looked at what it had flagged instead of whether the check-in saved: nothing. Then I sent a request it should flag, and it did, so the empty list meant something.
- *Lesson:* before trusting a pass, make sure the test can fail.

**The new firewall wrote down sign-in tokens.**
- *Problem:* the firewall's records of recent requests held the full sign-in token, and my everyday AWS sign-in could read them. That sign-in isn't supposed to reach check-ins, and a token works for up to an hour.
- *Cause:* AWS's firewall keeps the headers of the requests it samples, and the app sends its token in a header of its own.
- *Fix:* told the firewall to hide that header, then checked that new records show `REDACTED`.
- *Lesson:* a security tool sees everything, so ask what it writes down and who can read that.

### Local tooling

**The AWS CLI wouldn't install.**
- *Problem:* `brew install awscli` compiled from source for a long time, then failed.
- *Cause:* Homebrew was the Intel version in `/usr/local` running under Rosetta on an Apple Silicon Mac, an unsupported setup with no prebuilt packages.
- *Fix:* migrated to native Homebrew in `/opt/homebrew`. Then `aws: command not found` in the same window, because the open terminal still had the old PATH; reloading the shell environment fixed it.
- *Lesson:* check the machine's architecture before blaming the tool. The migration also broke the prototype's old Python environment, so I rebuilt it in a separate one.

**The CLI saved my sign-in in the old format.**
- *Problem:* `aws configure sso` warned about a "legacy format".
- *Cause:* the session-name prompt had been left empty.
- *Fix:* cancelled and re-ran it with a session name, so the CLI can refresh sign-ins automatically.

**A shell command did nothing in zsh.**
- *Problem:* during the smoke test, sign-up failed with "Invalid length for parameter Username, value: 0".
- *Cause:* `read -p "Email: " EMAIL` is bash syntax; in zsh (the macOS default), `-p` reads from a coprocess, so the variable stayed empty.
- *Fix:* the zsh form `read "EMAIL?Email: "`.
- *Lesson:* commands that work in one shell can silently do nothing in another; check which shell you're in.

**The CLI couldn't sign in the secure way.**
- *Problem:* the app client allowed only SRP sign-in (the password is never sent), which the AWS CLI can't perform, so a smoke test couldn't get a token.
- *Fix:* also allowed `USER_PASSWORD_AUTH`, where the password goes over HTTPS to Cognito only, never to the API, with a backlog task to review it once the browser signs in with SRP.

### Code and tests

**The Python reference script crashed on the body mask.**
- *Problem:* `TypeError: only 0-dimensional arrays can be converted to Python scalars`.
- *Cause:* the segmentation mask came back as `(height, width, 1)` rather than `(height, width)`, so each pixel was a one-element array.
- *Fix:* dropped the extra axis with `squeeze()`.

**The production build failed because of a test file.**
- *Problem:* the parity test reads files with Node's `fs`, and the browser build's type check didn't know about Node.
- *Cause:* tests and app code shared one TypeScript configuration.
- *Fix:* gave the tests their own `tsconfig.test.json`, with Node types, and excluded them from the browser build.
- *Lesson:* Node-only test code now can't leak into the code that ships to browsers.

**Two API tests failed with 401 Unauthorized.**
- *Problem:* tests that moved a fake clock forward a week started getting "Token expired".
- *Cause:* the tests minted tokens that expire one hour after the original time; the API was correctly rejecting them.
- *Fix:* the tests now mint tokens relative to the fake clock's current time.
- *Lesson:* a failing test can be proof that the code works. Read the failure before changing the code.

**The password policy rejected a short password.**
- *Problem:* the first sign-up attempt failed with "Password not long enough".
- *Cause:* the policy requires at least 12 characters with upper case, lower case and a number; the password typed didn't meet it.
- *Fix:* generated a random 23-character password locally with `openssl rand`, so it never had to be typed or shown anywhere else. A rejected weak password is the policy working as intended.

**Scoring logic crept into the browser.**
- *Problem:* the History screen's "change since last check-in", built while UI work ran in parallel with the backend, computed the change in the browser with its own copy of the ±2% noise rule.
- *Cause:* the rule that scoring stays on the server ([ADR-002](adr/002-pose-extraction-in-browser.md)) wasn't visible from the UI files, so a second copy looked harmless.
- *Fix:* the API now returns `sinceLast` (scored by the same shared function as progress) and `noiseThreshold`; the browser copy was deleted, not just guarded by a test.
- *Lesson:* when two copies of a rule exist, calibrating one silently breaks the other. Delete the copy.

**Two work streams in one checkout.**
- *Problem:* UI polish and the measuring step were being built at the same time in the same working copy.
- *Fix:* claimed files before editing ("hold CheckIn.tsx until pushed"), reviewed the other stream's commits (tests, build, privacy, secrets) before building on them, and moved shared helpers into their own file so each stream owned different files.
- *Lesson:* agree who owns which file before editing, and review before you build on someone else's work.

**`.env.example` was invisible to Git.**
- *Problem:* the template showing which settings the app needs couldn't be committed.
- *Cause:* the `.env.*` ignore rule, meant for real secrets, also matched the example.
- *Fix:* an exception line, `!.env.example`; the real `.env.local` stays ignored.

**MediaPipe's console "errors" weren't errors.**
- *Problem:* the browser console showed "Created TensorFlow Lite XNNPACK delegate for CPU" as an error.
- *Cause:* MediaPipe logs this informational message at error level.
- *Fix:* none needed; the models ran correctly. Worth knowing so real errors aren't missed among them.

**The explanation would have misreported a calibrated threshold.**
- *Problem:* before calibrating the noise threshold, a search for every place it appears showed the explanation sentence formatted it with no decimals (`:.0%`).
- *Cause:* the formatting was written when the threshold was a round 2%. A calibrated 2.5% would have read "±2%" while the chart showed "±2.5%".
- *Fix:* a small `format_percent` helper shows one decimal only when needed, and the tests read the constant instead of a hard-coded 2%.
- *Lesson:* before changing a number, find everywhere it's used, including how it's formatted.

**A change of exactly the threshold was treated as noise.**
- *Problem:* after the noise threshold moved to 0.051, the test "exactly the threshold counts as a change" failed.
- *Cause:* in floating point, `1.051 - 1.0` is 0.05099999…, just under the threshold. The old 0.024 had only passed by luck.
- *Fix:* the comparison rounds the change before comparing, and the test now checks a fall of exactly the threshold too.
- *Lesson:* a boundary test that passes may only be passing for one value; test the boundary from both sides.

### Design problems found by testing

**The headline ratio compared two different things.**
- *Problem:* while porting the prototype, I noticed shoulders were measured joint to joint and the waist edge to edge.
- *Fix:* measured both edge to edge and added the plausibility check, then updated the Python reference so the parity test checks the new method ([ADR-004](adr/004-scale-free-measurements.md)).
- *Lesson:* port faithfully first, then change the logic as a separate, visible step, so porting bugs and design changes can't be confused.

**The user pool would have orphaned everyone's history.**
- *Problem:* the first data-protection design moved only the table out of the app stack.
- *Cause:* `userId` is the Cognito `sub`. If the user pool were destroyed with the app and recreated, every user would get a new `sub`, and the protected table would hold history nobody could reach.
- *Fix:* the user pool moved into the protected data stack with deletion protection ([ADR-006](adr/006-protected-data-stack.md)).
- *Lesson:* protecting data means protecting whatever its keys point to.

**The "ruler" was noisier than I estimated.**
- *Problem:* I first assumed hip-normalised widths would vary about 3% between photos.
- *Cause:* two photos of the same body in the same session gave indexes 11% apart, while the shoulder-to-waist ratio barely moved.
- *Fix:* recorded the real figure, kept the score on the steady ratio, stored raw per-photo values so a better ruler can be applied to past photos, and added a calibration task.
- *Lesson:* measure noise before trusting small changes.

**Furniture was measured as part of the body.**
- *Problem:* the first calibration photos read 0.74, 1.06 and 0.80, against 1.78 in front of a plain wall.
- *Cause:* drawing the person mask over the photo showed the selfie segmenter, built for close-up video calls, merging a black chair, dark bedding and the arms into the body. Guessing (arms, distance, angle) had fixed only part of it.
- *Fix:* the outline now comes from the pose model's own mask, which separated the person in every failing photo; scores compare only check-ins of the same method ([ADR-007](adr/007-pose-model-outline.md)).
- *Lesson:* when a number is wrong, look at what the model saw before changing anything.

**A perfect match was a coincidence.**
- *Problem:* two reference photos had agreed at 1.784 and 1.785, and that agreement was quoted as proof the ratio was steady. Under the new outline they read 1.893 and 1.745.
- *Cause:* zooming into the first photo's waist showed the old outline had filled the gap between forearm and waist, adding 35 px. The two photos also use different poses (hands on hips vs arms hanging), so they should never have been expected to match.
- *Fix:* corrected the claim in the scoring doc and here; repeat photos for calibration use one pose.
- *Lesson:* agreement between two numbers isn't evidence until you've checked each one is right.

**A sensible-sounding threshold would have rejected good photos.**
- *Problem:* the first idea for "too far away" was to retake when the shoulders fill under 40% of the photo's width.
- *Cause:* the calibration setup, which measured cleanly, filled only 31%; and the pose model crops to the person, so distance matters less than with the old outline.
- *Fix:* shrank good photos inside a larger canvas to simulate distance: no drift down to 14%, detection failing at 11%. The line went to 15%.
- *Lesson:* test a threshold against photos you know are good before trusting it.

**"Face landmarks fade from behind" was wrong.**
- *Problem:* the plan to detect back photos assumed the face landmarks would be barely visible from behind.
- *Cause:* MediaPipe's visibility score means "in frame and not covered", not "facing the camera": the back photo scored 0.98.
- *Fix:* the left/right order of the shoulders, which the model labels from the body's appearance, separated the back photo from all the front and mirror photos.
- *Lesson:* check what a model's number actually means before building on it.

**A winner picked from one set of photos lost on the next.**
- *Problem:* on 11 repeat photos, moving the waist row to 55% cut the spread from 3.58% to 1.13%.
- *Cause:* 55% was the best of six heights tried on those same photos, so part of its win was luck in that set.
- *Fix:* wrote the pass rule down before a fresh session. On 17 new photos 55% scored 3.78% against 65%'s 3.10%, and the waist stayed at 65% ([ADR-009](adr/009-average-three-photos.md)).
- *Lesson:* never trust a winner picked from the same data; test it on data it hasn't seen.

**The first "fresh" photos were bursts.**
- *Problem:* 27 photos arrived for the fresh session, several taken in the same second, with the hips on the bottom edge of the frame.
- *Cause:* the phone's timer fires a quick burst, so there was no re-standing between shots, and the framing stopped at the shorts.
- *Fix:* checked the capture times before measuring anything, kept the bursts as a measure of the model's own wobble (0.8 to 1.5%), and retook 17 separate photos with the whole body in frame. Hips at the edge measurably added noise: 1.21% without those three photos, 2.20% with them.
- *Lesson:* check how test data was collected before measuring with it.

**The calibrated noise band was too narrow.**
- *Problem:* the ±2.4% band came from one session in October, but the next two sessions both measured about 3.1% per photo.
- *Cause:* the October session (0.83%) was unusually steady. Distance from the camera, standing off-centre and arm angle all move one photo's ratio, and bigger pose models didn't change that.
- *Fix:* each check-in averages three photos taken after stepping out of frame, which brings the band to ±6.2% as the app measures, instead of the ±10.7% one photo would need.
- *Lesson:* one calibration session is one sample; repeat it before relying on it.

**The calibration script and the app disagreed.**
- *Problem:* the first saved three-photo check-in read 1.591, 1.534 and 1.638 for three photos the Python script had measured at 1.700, 1.673 and 1.663.
- *Cause:* the thresholds had been calibrated with the Python reference, not with the app. Running all 28 calibration photos through the app's own code showed it's repeatable, but it differs from Python by up to 8% per photo and asks for retakes on different photos. Swapping one ingredient at a time later showed most of it is the GPU: on identical pixels the browser's GPU moved a photo's ratio 3% to 4.5% from the CPU, the browser's handling of the iPhone's colour profile added about 1.7%, and the resize method only about 1%.
- *Fix:* recalibrated from the app's own readings (±6.2% instead of ±5.1%) and added a dev-only calibration page, so future thresholds come from what users actually run.
- *Lesson:* calibrate the thing users run, not a reference that is supposed to match it.

**A capped API could still run up a bill.**
- *Problem:* writing the threat model, I had treated the API's reserved concurrency of 2 as a cap on what a flood could cost.
- *Cause:* concurrency limits how many requests run at once, not how many arrive. The API's address is public, and a request without a sign-in is rejected in 1 to 2 ms, so two slots can turn away about a thousand requests a second: roughly $15 to $20 a day in request charges, and AWS Budgets only updates a few times a day.
- *Fix:* a flood alarm now runs the kill switch at 1,000 requests in 5 minutes. A real test burst stopped the API within 2 minutes, well inside the free million requests, and later requests were refused without being billed. Since M4 the API answers only CloudFront, which shuts its direct address, but a flood through the site still reaches it, so the alarm stays ([system design](system-design.md)).
- *Lesson:* check what a limit actually limits before relying on it.

**A countdown bar that never moved.**
- *Problem:* the camera's 10-second countdown has a green bar that should shrink as time runs out. It stayed full.
- *Cause:* Tailwind leaves an animation out of the built CSS unless something in the CSS uses it. This one was only used from a component, so it was dropped without any warning.
- *Fix:* gave the animation a Tailwind name. I only noticed because I looked at a screenshot taken at 8 seconds.
- *Lesson:* an animation that's missing doesn't cause an error. Look at the moving parts at two different moments.

**A one-line effect that crashed the check-in.**
- *Problem:* after adding "scroll to the top at each step", the check-in page stopped loading.
- *Cause:* the effect was written without braces, so it returned whatever `scrollTo` returns. The types say nothing, but newer versions of Chrome return a promise, and React tried to run it as a clean-up function.
- *Fix:* added the braces. Running the whole flow again caught it before it was committed.
- *Lesson:* rerun the flow after a small fix too. The type checker only knows what the types claim.

**The right words, in the wrong place.**
- *Problem:* on phones, "Use photo" and "Retake" were below the screen after measuring, and on laptops the sign-in figure's "Shoulders" label was cut to "Shoulde".
- *Cause:* each screen had only been looked at on one desktop size.
- *Fix:* the photo now leaves room for the result, and the figure moves or shrinks to keep its labels in view, with a test for four tight sizes.
- *Lesson:* check the smallest phone and a small laptop before calling a screen done.

**A library could send usage data to Google.**
- *Problem:* while listing every address the built app talks to, for the Content Security Policy, `odml.pa.googleapis.com` turned up inside the bundle.
- *Cause:* MediaPipe's library creates a usage logger for every task, which can post batches of events to Google every 60 seconds. Watching the network for over a minute while measuring showed nothing sent, but that only proves one quiet run.
- *Fix:* the policy lets the page connect only to the API and Cognito, so the browser refuses that address whatever the library tries. Checked in a production build: the logging request was blocked, and measuring still gave the same numbers.
- *Lesson:* "photos never leave the device" covers what my code sends; to be sure of the libraries too, make the browser enforce it.

**The first hosting apply stopped halfway.**
- *Problem:* Terraform created everything up to the CloudFront distribution, then AWS refused it: "Your account must be verified before you can add new CloudFront resources".
- *Cause:* an account-level check. Nothing in the configuration was wrong.
- *Fix:* opened a support case and left the API closed while I waited, since it already refused unsigned requests. Once AWS had verified the account, I planned again and applied the rest.
- *Lesson:* an apply can stop partway, so before saying yes, know what a half-finished one would leave open.

**A rule turned away the check-ins it was meant to protect.**
- *Problem:* a check-in was refused because my arms were at 14.5° against the baseline's 10.3°, even with the live guide deployed.
- *Cause:* the guide needs the app's camera, so an uploaded photo never gets it, and the app still asked for a retake.
- *Fix:* the photo is kept, and the server decides that the check-in doesn't count.
- *Lesson:* the server already stored every photo's arm angle, so the rule belonged there and not in the app.
