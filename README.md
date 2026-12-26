# LiftLens

[![checks](https://github.com/ashutosharma2/LiftLens/actions/workflows/checks.yml/badge.svg)](https://github.com/ashutosharma2/LiftLens/actions/workflows/checks.yml)

**Gym-goers can't objectively track physique progress from photos.**

Progress photos are compared by eye, and lighting, camera distance, posture and memory all get in the way. LiftLens turns a front-facing photo into a measurement you can track and check.

It's a serverless SaaS web app on AWS. Pose detection runs on the user's device for privacy, and the backend is Lambda with DynamoDB and Cognito, all managed with Terraform at $0 a month.

**[Read the project story](docs/project-story.md)**: the problems, decisions and fixes behind LiftLens, in SOART format.

## How it works

The measuring happens in your browser. A pose model runs on your own device, finds your joints and body outline, and measures your shoulder and waist widths. The photo is never uploaded ([ADR-002](docs/adr/002-pose-extraction-in-browser.md), [ADR-007](docs/adr/007-pose-model-outline.md)).

LiftLens tracks one number: your shoulder-to-waist ratio, measured edge to edge on your outline. A ratio doesn't depend on how far away the camera was, so photos taken weeks apart stay comparable ([ADR-004](docs/adr/004-scale-free-measurements.md)).

Each check-in takes three photos, stepping out of frame between them, and uses their average, because how you stand moves one photo's ratio by about 3% ([ADR-009](docs/adr/009-average-three-photos.md)). Your first check-in shows the ratio. Every later one shows the percent change since that first one, along with the formula, the inputs and a one-sentence explanation. A change within ±6.2% is reported as noise rather than progress; that band was calibrated from repeat photos measured by the app itself ([scoring](docs/scoring.md)), because the same model reads a photo about 4% differently on a GPU than on a CPU ([how a photo is measured](docs/how-measuring-works.md#why-the-browser-and-python-disagree)). Photos the numbers can't be trusted on, like a sideways shot or arms touching the waist, get a retake with a reason instead of a number ([ADR-008](docs/adr/008-capture-checks-and-pose-matching.md)).

The angle of your arms changes how wide your shoulders measure. From the second check-in on, a live guide in the app's camera shows during the countdown whether your arms match your first check-in, with colours and arrows you can read from 2 m away. If a photo is still off, you can keep it: the check-in is saved with its ratio but left out of your progress, and its report says why ([ADR-013](docs/adr/013-live-pose-guide.md)). The next experiment, photos at [set arm angles](docs/arm-angle-sweep.md), will show whether those check-ins can be corrected and counted.

Every check-in becomes a poster: your ratio in heavy digits, and the two measured widths as strips of tape drawn to scale. Its colours say whether anything changed, and a rise and a fall look the same ([ADR-014](docs/adr/014-posters-and-a-plain-app.md)). Each check-in also has a report with a figure you can turn, showing what was measured and what wasn't ([ADR-011](docs/adr/011-pages-around-the-score.md), [ADR-012](docs/adr/012-anatomical-body-map.md)).

You're only ever compared with yourself. There's no "ideal body" and no comparison with other users. Running it costs $0 a month, and automatic guardrails stop the app if that ever changes.

## Status

| Milestone | | |
|---|---|---|
| M0 Guardrails | ✅ | Budget alerts, budget action, kill switch and request alarms, deployed and tested |
| M1 Measurement engine | ✅ | Browser measurement (TypeScript) with the same maths as the Python prototype; scoring module |
| M2 Auth, API, data | ✅ | Cognito sign-up, DynamoDB, measurements API live and smoke-tested |
| M3 Frontend | ✅ | Sign-in, guided capture with a live pose guide, measuring on the device, save, history with trend; photo checks, three-photo check-ins and a noise band calibrated on fresh photos; a poster for every check-in |
| M4 Deploy | ⏳ | Live on CloudFront: the app from a private S3 bucket, the API behind `/api/*` and closed to everything else, a Content Security Policy, and CloudFront's Free plan with its firewall since 2026-12-26. A full check-in worked on an iPhone in Chrome on 2026-12-21. Left: a readable address, a look at the posters and the figure on a phone, and letting the firewall block after a check-in from that phone |
| M5 CI/CD | ✅ | Tests and checks run on every pull request, which also shows what it would change in the app stack. Since 2026-12-25 GitHub publishes the site and applies the app stack, each after a merge and my approval. My everyday AWS sign-in only reads since 2026-12-26 |
| M6 Portfolio finish | | Screenshots, cost write-up |

## Architecture

Everything in this diagram is built. **[All 15 architecture diagrams](docs/architecture.md)**: containers, components, infrastructure, identity, trust boundaries, sign-in, capture states, the measurement pipeline, saving, scoring, the data model, guardrails and deployment.

```mermaid
flowchart LR
    subgraph Device["User's device (photo never leaves)"]
        Photo[Photo] --> Models["models.ts<br/>MediaPipe pose (joints + outline)"]
        Models --> Maths["maths.ts<br/>edges, ratio, checks"]
    end

    subgraph AWS["AWS ap-south-1"]
        CF["CloudFront + S3<br/>web app"]
        API["API Lambda<br/>token check, validate, score.py"]
        subgraph Data["Protected data stack"]
            Cognito["Cognito<br/>sign-up, sign-in"]
            DB[("DynamoDB<br/>measurement history")]
        end
    end

    Maths -- "numbers only" --> CF
    CF -- "/api/*" --> API
    API --> DB
    API -- "verifies tokens" --> Cognito

```

CloudFront serves the app and forwards `/api/*` to the API, signing each request; the API's own address answers nothing else ([ADR-010](docs/adr/010-cloudfront-hosting.md)). The local dev server forwards `/api/*` through CloudFront too.

### Cost guardrails

A separate Terraform stack that is never destroyed with the app ([infra/README.md](infra/README.md)).

```mermaid
flowchart LR
    Bill["Monthly spend > $1"] --> Budget["Budget<br/>liftlens-guardrail"]
    Budget --> Email["Email alert"]
    Budget --> SNS["SNS topic"]
    SNS --> Kill["Kill-switch Lambda"]
    Kill --> StopL["App Lambdas:<br/>concurrency 0"]
    Kill --> StopCF["App CloudFront:<br/>disabled"]
    Budget --> Action["Budget action"]
    Action --> Deny["Attach deny-all to<br/>every deploy role"]
    Flood["≥ 1,000 API requests<br/>in 5 minutes"] --> FloodAlarm["Flood alarm"]
    FloodAlarm --> SNS
    FloodAlarm --> Email
```

The kill switch finds app resources by tag (`Project=LiftLens`, `Stack=app`), so it never stops itself or touches stored data. A request flood trips it within minutes instead of waiting hours for the bill, and separate alarms email me about server errors and throttling. Restoring service is a manual step ([infra/README.md](infra/README.md#restoring-after-the-kill-switch)).

## Key decisions

| ADR | Decision | Why |
|---|---|---|
| [001](docs/adr/001-serverless-terraform.md) | Serverless on AWS, managed with Terraform | Always-on servers and databases bill by the hour; Terraform shows exactly what will change before anything is created |
| [002](docs/adr/002-pose-extraction-in-browser.md) | Pose detection runs in the browser | Physique photos are highly sensitive; if LiftLens never receives them there is nothing to leak |
| [003](docs/adr/003-lambda-concurrency-exception.md) | No reserved Lambda concurrency (superseded) | The account's limit of 10 allowed none; now raised, and reservations are set |
| [004](docs/adr/004-scale-free-measurements.md) | Measurements are scale-free | Shoulders and waist are both measured edge to edge, and a photo shows shape, not size, so LiftLens reports ratios instead of centimetres |
| [005](docs/adr/005-store-ingredients-recompute-scores.md) | Store measurement ingredients, recompute scores | Photos are gone after each check-in, so saving the raw numbers lets better formulas apply to the whole history |
| [006](docs/adr/006-protected-data-stack.md) | Protected data stack, DynamoDB inside the free tier | `terraform destroy` on the app must never remove user data or accounts; provisioned capacity is guaranteed $0 and caps cost |
| [007](docs/adr/007-pose-model-outline.md) | Body outline from the pose model; one baseline per method | The video-call segmenter measured furniture as the body in an ordinary room; different methods are different rulers, so scores never mix them |
| [008](docs/adr/008-capture-checks-and-pose-matching.md) | Catch and guide bad photos; match the baseline's pose | Sideways, back, far-away and arms-touching photos gave confident wrong numbers; arm angle moved the ratio more than the noise band |
| [009](docs/adr/009-average-three-photos.md) | Average three photos per check-in; keep the waist at 65% | Fresh photos showed one photo varies about 3%, from how you stand rather than the model; a lower waist row and bigger models didn't help |
| [010](docs/adr/010-cloudfront-hosting.md) | Host the app on CloudFront's Free plan, with the API behind it | A free HTTPS address for phones with no overage charges, and an API that answers only CloudFront's signed requests |
| [011](docs/adr/011-pages-around-the-score.md) | One figure and one score, with a page per check-in | There is only one score, so the pages explain it instead of adding numbers around it; verdicts still come only from the server |
| [012](docs/adr/012-anatomical-body-map.md) | An anatomical figure for the body map, drawn from pictures | A 3D engine would be a large download for one picture; the figure shows the change since the baseline, never the person's own body |
| [013](docs/adr/013-live-pose-guide.md) | A live pose guide during the countdown, and no retakes for the arm angle | Most retakes came from the arm angle; the guide shows it in colour while there's time to fix it, and a photo that's still off is kept with its check-in unscored |
| [014](docs/adr/014-posters-and-a-plain-app.md) | A poster for every check-in, and a plain app around it | The dark dashboard look could have belonged to any app; a poster drawn from the two measured widths can't, and it never claims more than the server's verdict |
| [015](docs/adr/015-own-domain-for-a-year.md) | My own domain for its free first year, then back to CloudFront's address | A name people can read at $0; it's one optional setting, so letting it go doesn't touch the rest of the app |
| [016](docs/adr/016-publish-the-site-from-github.md) | Publish the site from GitHub after an approval | No stored AWS keys, a role that can only replace the site's files, and the same $1 lock as the laptop's role |
| [017](docs/adr/017-app-state-in-s3.md) | Keep the app stack's Terraform state in S3 | GitHub needs it to plan the app stack, and it can't be public |
| [018](docs/adr/018-apply-the-app-stack-from-github.md) | Plan and apply the app stack from GitHub, except permissions | The public log only names what changes, I approve one exact plan, and GitHub can't give itself more access |
| [019](docs/adr/019-compare-the-code-on-a-pull-request.md) | Compare the code on a pull request, without AWS access | A pull request can edit the scripts it runs, so the safe amount of access is none |
| [020](docs/adr/020-two-aws-sign-ins.md) | Two AWS sign-ins, and the everyday one only reads | After one sign-in, any program on the laptop can use every role that user has |

## Repository layout

| Path | Contents |
|---|---|
| `frontend/` | React + TypeScript + Vite app. `src/measure/` is the measurement engine and photo checks, `src/capture/` the camera and upload, `src/screens/` and `src/history/` the pages, `src/poster/` the posters, `src/figure/` the anatomical figure. The look is described in [DESIGN.md](frontend/DESIGN.md) |
| `backend/api/` | Measurements API Lambda: token check, validation, DynamoDB, scores ([contract](docs/api.md)) |
| `backend/scoring/` | Explainable scoring (Python) |
| `backend/kill_switch/` | Cost kill-switch Lambda |
| `infra/guardrails/` | Terraform: budget, budget action, deploy roles, kill switch (deployed), and the bucket for the app's state |
| `infra/data/` | Terraform: measurement table and user pool, deletion-protected (deployed) |
| `infra/app/` | Terraform: API Lambda, site bucket and CloudFront (deployed) |
| `infra/modules/api/` | The API Lambda module used by `infra/app/` |
| `infra/modules/web/` | The site module: private S3 bucket, CloudFront distribution and its route function, and the access controls that let only CloudFront reach the bucket and the API |
| `infra/compare/` | Shows what a pull request would change in the app stack, by planning both versions without AWS |
| `infra/scripts/` | What GitHub runs to plan and apply the app stack, and `show-plan.sh` to read a plan before approving it |
| `dev/` | Python prototype, the reference-number export for the parity tests, and the calibration scripts (`noise.py`, `compare_waist_rows.py`). Thresholds are calibrated in the app itself, at `localhost:5173/calibrate.html` under `npm run dev`, which also prints each side's numbers for the arm-angle sweep |
| `docs/` | [Project story](docs/project-story.md), [how a photo is measured](docs/how-measuring-works.md), [pose model review](docs/pose-model-review.md), [arm-angle sweep plan](docs/arm-angle-sweep.md), [ADRs](docs/adr/), [system design](docs/system-design.md) (requirements, capacity, failure modes, threats), [architecture diagrams](docs/architecture.md), [API contract](docs/api.md) and [scoring](docs/scoring.md). The other files there describe the original FastAPI design and are marked superseded |
| `.github/` | The checks, compare-app, deploy-site and deploy-app workflows, and the pull request template |

## Running locally

You need Node 26, Python 3.13 and Terraform 1.16, the same versions the checks use. All commands run from the repo root.

**Tests**

```sh
# Frontend: tests, lint and production build
(cd frontend && npm ci && npm test && npm run lint && npm run build)

# Python: scoring, API and kill switch
python3 -m venv backend/.venv && backend/.venv/bin/pip install pytest boto3 -r backend/api/requirements.txt
for d in scoring api kill_switch; do (cd backend/$d && ../.venv/bin/python -m pytest); done
(cd infra/scripts && ../../backend/.venv/bin/python -m pytest)
(cd infra/compare && ../../backend/.venv/bin/python -m pytest)   # needs Terraform, but no AWS sign-in
```

To look around without an account, run `npm run dev` in `frontend/` and open `/preview.html`: the real screens with sample check-ins.

The parity tests compare the TypeScript maths with the Python reference on real photos. Photos are never committed, so those tests skip unless you add your own to `dev/fixtures/` and run `dev/export_fixture.py` (see the script for setup).

The same checks run on GitHub Actions for every pull request and every push to `main` ([checks.yml](.github/workflows/checks.yml)), and a pull request can't be merged until they pass. The workflow has no AWS access.

**The app**

Measuring needs MediaPipe's pose model, which isn't kept in this repo. Download it once (5.8 MB); the script also checks that it's the exact file LiftLens was calibrated with:

```sh
frontend/scripts/fetch-model.sh
```

The app signs in against the deployed user pool, and the dev server forwards `/api/*` to the deployed API. Once the data and app stacks exist (see Deploying), write the settings it needs into the gitignored `frontend/.env.local`, then start it:

```sh
AWS_PROFILE=liftlens frontend/scripts/write-env.sh
(cd frontend && npm run dev)
```

`npm run dev` copies the model and MediaPipe's own files into place first. Open the app in a desktop browser at the address it prints. On a phone, use the CloudFront site: over your local network the dev server is plain HTTP, and the camera and sign-in need a secure (HTTPS) page.

## Deploying

Infrastructure is deployed with Terraform from your machine. You sign in through AWS IAM Identity Center, so there are no access keys. Every apply uses a saved plan that has been reviewed first. The site itself is published by GitHub after a merge and an approval ([ADR-016](docs/adr/016-publish-the-site-from-github.md)); `frontend/scripts/deploy.sh`, further down, does the same by hand.

Three AWS CLI profiles are used ([ADR-020](docs/adr/020-two-aws-sign-ins.md)):

- `liftlens`: the everyday sign-in. It only reads, and can't see check-ins or accounts.
- `liftlens-admin`: a separate admin user, signed in only to change something.
- `liftlens-deploy`: a role that only the admin can switch into. It's the one the budget action locks if spending passes $1.

```ini
# ~/.aws/config
[profile liftlens-deploy]
role_arn = arn:aws:iam::<account-id>:role/liftlens-deploy
source_profile = liftlens-admin
region = ap-south-1
```

Setting up both sign-ins, and signing out as the admin, is in [infra/README.md](infra/README.md#reference-the-two-sign-ins).

The guardrails stack is always applied as the admin, so it stays fixable even while the deploy role is locked:

```sh
aws sso login --profile liftlens-admin --no-browser   # open the link in a private window
echo 'alert_email = "you@example.com"' > infra/guardrails/terraform.tfvars     # gitignored
echo 'everyday_user = "your-username"' >> infra/guardrails/terraform.tfvars   # the user that only reads
AWS_PROFILE=liftlens-admin terraform -chdir=infra/guardrails init
AWS_PROFILE=liftlens-admin terraform -chdir=infra/guardrails plan -out=guardrails.tfplan   # review every resource
AWS_PROFILE=liftlens-admin terraform -chdir=infra/guardrails apply guardrails.tfplan
```

The data and app stacks are applied with the deploy role, data first, because the app stack looks up the table and user pool:

```sh
backend/api/build.sh   # package the API for Lambda (Linux arm64)
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/data init
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/data plan -out=data.tfplan
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/data apply data.tfplan
echo "bucket = \"$(terraform -chdir=infra/guardrails output -raw state_bucket)\"" > infra/app/backend.hcl   # gitignored
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/app init -backend-config=backend.hcl
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/app plan -out=app.tfplan
AWS_PROFILE=liftlens-deploy terraform -chdir=infra/app apply app.tfplan
```

Then build the site and publish it to the bucket behind CloudFront. The deploy script downloads the pose model if it's missing, and stops if the build is incomplete:

```sh
AWS_PROFILE=liftlens frontend/scripts/write-env.sh
AWS_PROFILE=liftlens-deploy frontend/scripts/deploy.sh
```

If an apply fails with "No valid credential sources found", the session has expired: sign in again with the same profile (`liftlens-deploy` uses `liftlens-admin`). More fixes are in [infra/README.md](infra/README.md#troubleshooting).

## Cost

Everything is serverless and billed per use, within AWS's always-free allowances. Nothing bills by the hour. If spend ever passes $1 in a month, the guardrails above stop the app and lock deploys.
