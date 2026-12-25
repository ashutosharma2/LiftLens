# LiftLens architecture diagrams

## Summary (SOART)

- **Scenario:** LiftLens turns a front-facing photo into a shoulder-to-waist measurement and tracks it over time, on AWS, at $0/month.
- **Obstacle:** the design decisions are spread across the ADRs, the API contract and the scoring spec, with no single picture of how the pieces fit. The previous version of this file also described an abandoned FastAPI design.
- **Action:** one diagram per view of the system, each drawn from the code and Terraform as they are today. Solid lines and boxes are built; dashed ones are planned.
- **Result:** the whole system can be followed from the photo to the stored number, from sign-up to a saved measurement, and from a $1 bill to a stopped app.
- **Troubleshooting:** the diagrams are only useful while they're accurate, so they're updated at the end of every milestone, alongside the README.

The requirements, capacity check, failure modes and threat model are in [system-design.md](system-design.md).

**Contents**

1. [System context](#1-system-context)
2. [Containers](#2-containers)
3. [Browser app components](#3-browser-app-components)
4. [API Lambda components](#4-api-lambda-components)
5. [AWS infrastructure and Terraform stacks](#5-aws-infrastructure-and-terraform-stacks)
6. [Identity and access](#6-identity-and-access)
7. [Trust boundaries](#7-trust-boundaries)
8. [Sign-up and sign-in](#8-sign-up-and-sign-in)
9. [Check-in capture states](#9-check-in-capture-states)
10. [Measurement pipeline](#10-measurement-pipeline)
11. [Saving a measurement](#11-saving-a-measurement)
12. [Scoring decisions](#12-scoring-decisions)
13. [Data model](#13-data-model)
14. [Cost guardrails](#14-cost-guardrails)
15. [Deployment](#15-deployment)

---

## 1. System context

Who and what LiftLens interacts with. The photo never leaves the user's device; only the numbers measured from it reach AWS.

```mermaid
flowchart LR
    User(["Gym-goer"])
    Owner(["Owner / operator"])

    subgraph LiftLens["LiftLens"]
        App["Browser app<br/>measures photos on the device"]
        Backend["AWS<br/>website, accounts, measurements, scores"]
    end

    Inbox["User's email inbox"]
    GitHub["GitHub<br/>code, tests and checks"]

    User -- "takes photos, reads results" --> App
    App -- "loads the app, sends numbers only, over HTTPS" --> Backend
    Backend -- "verification and reset codes" --> Inbox
    Owner -- "terraform apply, site deploy" --> Backend
    Owner -- "pushes commits" --> GitHub
    GitHub -. "deploys (M5)" .-> Backend
    Backend -- "cost, error and flood alerts" --> Owner
```

## 2. Containers

The deployable pieces and how they talk. CloudFront is the only way in: it serves the app from a private bucket and signs each `/api/*` request, and the API's own address refuses anything unsigned ([ADR-010](adr/010-cloudfront-hosting.md)). Its firewall checks every request, and for now only counts the suspicious ones. The local dev server forwards `/api/*` through CloudFront too, so development takes the same path.

```mermaid
flowchart LR
    subgraph Device["User's device"]
        SPA["React app<br/>Vite, TypeScript, Tailwind"]
        MP["MediaPipe in the browser<br/>pose model: joints + outline (WASM/WebGL)"]
        SPA --> MP
    end

    Dev["Vite dev server<br/>local development only"]
    CF["CloudFront, Free plan<br/>one HTTPS address, firewall that counts"]

    subgraph AWS["AWS ap-south-1"]
        S3["Private S3 bucket<br/>app, MediaPipe and model files"]
        URL["Lambda Function URL<br/>answers only CloudFront (AWS_IAM)"]
        API["API Lambda<br/>Python 3.13, arm64"]
        Cognito["Cognito user pool<br/>Lite tier"]
        DB[("DynamoDB<br/>liftlens-measurements")]
        Logs["CloudWatch Logs<br/>7-day retention"]
    end

    SPA -- "sign-up / SRP sign-in" --> Cognito
    SPA -- "app files, /api/measurements + ID token" --> CF
    SPA -- "in development" --> Dev
    Dev -- "/api/*" --> CF
    CF -- "everything else, signed" --> S3
    CF -- "/api/*, signed" --> URL
    URL --> API
    API -- "public keys (cached)" --> Cognito
    API -- "PutItem / Query" --> DB
    API --> Logs
```

## 3. Browser app components

How the frontend code is organised. Pure modules (unit-tested without a browser) are separate from the ones that talk to the camera, the models or the network. Shared buttons and layout in `ui/`, and the development-only pages (`preview.html`, `calibrate.html`), are left out.

```mermaid
flowchart TB
    subgraph Screens["screens/"]
        Auth["SignIn · SignUp · Verify · ForgotPassword"]
        Layout["AppLayout<br/>signed-in guard"]
        Pages["Overview · Progress · Report<br/>Settings"]
        CheckIn["CheckIn"]
        MeasureS["MeasureStep<br/>steps, result, Use photo"]
        SaveS["SaveStep<br/>3 photos, average, Save"]
    end

    subgraph Capture["capture/"]
        Flow["flow.ts<br/>state machine (pure)"]
        Camera["camera.ts · photo.ts · countdown.ts · beep.ts"]
        Live["LiveGuide<br/>colours and arrows over the camera"]
    end

    subgraph Measure["measure/"]
        Models["models.ts<br/>MediaPipe wrapper (browser only)"]
        Maths["maths.ts<br/>edges, ratio, angles (pure)"]
        Rules["checkin.ts<br/>retake / flag / off-angle / measured (pure)"]
        Guide["guide.ts<br/>which arm to move, and how far off (pure)"]
        PhotoSet["photoSet.ts<br/>3 photos per check-in (pure)"]
    end

    subgraph HistoryM["history/"]
        Trend["trend.ts · report.ts · words.ts · exportData.ts<br/>display helpers (pure)"]
        Charts["TrendChart · BodyMap · CheckInRow"]
    end

    subgraph PosterM["poster/"]
        Design["design.ts<br/>what goes where on a poster (pure)"]
        Poster["Poster · PosterLink<br/>SVG"]
    end

    subgraph FigureM["figure/ · score/"]
        Body["BodyFigure<br/>anatomical figure (WebGL)"]
        Gauge["ChangeGauge<br/>a change next to the noise band"]
    end

    subgraph Infra["auth/ · api/"]
        Session["SessionProvider<br/>history and profile, loaded once"]
        Amplify["amplify.ts · session.ts<br/>Amplify Auth (SRP, token refresh)"]
        Client["client.ts<br/>API client"]
    end

    Auth --> Amplify
    Auth -- "example body" --> Body
    Layout --> Amplify
    Layout --> Session
    Session --> Client
    Pages --> Session
    Pages --> Trend
    Pages --> Charts
    Pages --> Poster
    Charts --> Poster
    Poster --> Design
    Pages --> Gauge
    Charts -- "body map" --> Body
    CheckIn --> Flow
    CheckIn --> Camera
    CheckIn -- "during the countdown" --> Live
    CheckIn --> MeasureS
    CheckIn -- "after 3 photos" --> SaveS
    CheckIn -- "preload on open" --> Models
    Live -- "joints from camera frames" --> Models
    Live --> Guide
    Live -- "baseline arm angle" --> Session
    Guide -- "same limits as the photo check" --> Rules
    MeasureS -- "baseline arm angle" --> Session
    MeasureS --> Models
    MeasureS -- "landmarks + mask rows" --> Rules
    Rules --> Maths
    SaveS --> PhotoSet
    SaveS -- "Save" --> Client
    SaveS -- "reload history" --> Session
    Client -- "ID token" --> Amplify
```

## 4. API Lambda components

One Lambda, split so everything except `store.py` and the key download is pure and tested with fakes.

```mermaid
flowchart TB
    Event["Function URL event<br/>signed by CloudFront"] --> App["app.py<br/>route, errors → status codes"]
    App --> Auth["auth.py<br/>verify ID token (PyJWT)"]
    Auth --> Keys["JwksCache<br/>Cognito public keys, kept while warm"]
    App --> Val["validation.py<br/>2 KB cap, 3 photos, known fields only, ranges"]
    App --> Meas["measurements.py<br/>mean ratio and arm angle, shoulder and<br/>arm-angle checks, history scoring"]
    Meas --> Score["score.py<br/>ratio, change, flagged results"]
    App --> Store["store.py<br/>DynamoDB, Decimal, 503 on throttling"]
    Store --> DB[("DynamoDB")]
    Keys --> Cognito["Cognito JWKS endpoint"]
```

## 5. AWS infrastructure and Terraform stacks

Three Terraform roots with different lifecycles. Destroying `app` can never remove cost protection or user data. Tags let the kill switch find app resources without sharing state.

```mermaid
flowchart TB
    subgraph G["infra/guardrails · never destroyed · applied by the admin user"]
        Budget["Budget liftlens-guardrail ($1)"]
        Action["Budget action"]
        Deny["Policy liftlens-deny-all"]
        DeployRole["Role liftlens-deploy"]
        GhRole["Role liftlens-github-deploy"]
        GhApp["Roles liftlens-github-plan<br/>and liftlens-github-apply"]
        Flood["Alarm liftlens-api-flood<br/>1,000 requests in 5 min"]
        Alarms["Alarms for API errors,<br/>API throttles, table throttles"]
        SNS["SNS liftlens-guardrail-alerts"]
        Ops["SNS liftlens-ops-alerts<br/>email only"]
        Kill["Lambda liftlens-kill-switch<br/>reserved 2, logs kept 7 days"]
        State["Private S3 bucket<br/>the app stack's Terraform state"]
        ReadOnly["Sign-in liftlens-read-only<br/>for my everyday user"]
    end

    subgraph D["infra/data · deletion-protected · applied as liftlens-deploy"]
        Table[("DynamoDB liftlens-measurements<br/>provisioned 5/5")]
        Pool["Cognito liftlens-users<br/>+ app client liftlens-web"]
    end

    subgraph A["infra/app · destroy freely · applied as liftlens-deploy"]
        Dist["CloudFront distribution<br/>+ function for the app's page addresses<br/>+ firewall (made in the console, not here)"]
        Bucket["Private S3 bucket<br/>the built app"]
        FnUrl["Function URL<br/>AWS_IAM, this distribution only"]
        ApiFn["Lambda liftlens-api<br/>role liftlens-api-role<br/>reserved 2, 10 s, logs kept 7 days"]
    end

    Budget --> SNS --> Kill
    Budget --> Action -- "attaches" --> Deny -- "locks" --> DeployRole
    Deny -- "locks" --> GhRole
    Deny -- "locks" --> GhApp
    GhApp -- "reads the state,<br/>saves plans" --> State
    Flood --> SNS
    Flood --> Ops
    Alarms --> Ops
    Kill -- "Stack=app tag:<br/>concurrency 0" --> ApiFn
    Kill -- "Stack=app tag:<br/>disable" --> Dist
    Dist -- "signed" --> Bucket
    Dist -- "/api/*, signed" --> FnUrl
    FnUrl --> ApiFn
    ApiFn --> Table
    ApiFn -- "verifies tokens from" --> Pool
```

## 6. Identity and access

Who can do what. People sign in with temporary credentials only, and every service role is limited to what it needs. The owner has two sign-ins ([ADR-020](adr/020-two-aws-sign-ins.md)): an everyday user that only reads, without check-ins or accounts, and an admin user for the changes GitHub can't make. The deploy role keeps full access, but only the admin user can switch into it. GitHub has its own narrow role for the site ([ADR-016](adr/016-publish-the-site-from-github.md)), and two more for planning and applying the app stack ([ADR-018](adr/018-apply-the-app-stack-from-github.md)).

```mermaid
flowchart LR
    subgraph People
        Owner(["Owner"])
        AppUser(["App user"])
    end

    Owner -- "passkey MFA" --> Root["Root user<br/>account settings only"]
    Owner -- "every day: SSO + MFA, 4 h" --> ReadOnly["liftlens-read-only<br/>settings and logs, no user data"]
    Owner -- "to change something: separate user,<br/>own password + MFA, 4 h" --> Admin["AdministratorAccess<br/>(Identity Center)"]
    Admin -- "AssumeRole, 1 h" --> Deploy["liftlens-deploy<br/>(lockable by budget action)"]
    Admin -- "applies" --> GStack["guardrails stack"]
    Deploy -- "applies" --> DAStack["data + app stacks"]
    CI["GitHub Actions<br/>jobs from main only"] -- "approved, 15 min" --> GhDeploy["liftlens-github-deploy<br/>site files + cache only"]
    CI -- "from main, before approval" --> GhPlan["liftlens-github-plan<br/>reads the app's settings"]
    CI -- "approved plan, 30 min" --> GhApply["liftlens-github-apply<br/>changes settings, never permissions"]

    AppUser -- "email + password (SRP)" --> Pool["Cognito"]
    Pool -- "ID token (1 h)" --> AppUser

    subgraph Roles["Service roles (least privilege)"]
        ApiR["liftlens-api-role<br/>PutItem + Query on one table, own logs"]
        KillR["liftlens-kill-switch<br/>tag search, concurrency on Stack=app,<br/>CloudFront update on Stack=app, own logs"]
        BudgetR["liftlens-budget-action<br/>attach/detach deny-all on the deploy roles only"]
    end

    subgraph Grants["Resource permissions (no role)"]
        CFG["The app's CloudFront distribution<br/>read the site bucket, call the API"]
    end
```

## 7. Trust boundaries

What each side trusts. The server treats every request as possibly edited; the photo never crosses the boundary.

```mermaid
flowchart LR
    subgraph Untrusted["User's device (untrusted)"]
        Photo["Photo<br/>stays here"]
        Numbers["Pixel measurements<br/>and angles"]
        Token["ID token"]
        Photo -- "measured here" --> Numbers
    end

    subgraph Trusted["AWS (trusted)"]
        Edge["CloudFront<br/>firewall counts suspicious requests,<br/>signs /api/* requests"]
        Gate["Function URL<br/>403 unless CloudFront signed it"]
        Verify["Token check<br/>signature, issuer, client, expiry"]
        Validate["Validation<br/>fields, ranges, 2 KB"]
        Compute["Server computes<br/>userId (from token), timestamp, ratio,<br/>shoulder and arm-angle checks, scores"]
        Data[("Stored item")]
    end

    Numbers -- "HTTPS" --> Edge
    Token -- "HTTPS" --> Edge
    Edge --> Gate --> Verify --> Validate --> Compute --> Data
```

## 8. Sign-up and sign-in

Amplify runs SRP, so the password itself is never sent. Tokens refresh in the background, and a 401 sends the user back to sign in. API calls go through CloudFront, as in [diagram 2](#2-containers).

```mermaid
sequenceDiagram
    actor U as User
    participant App as Browser app (Amplify)
    participant C as Cognito
    participant M as Email
    participant API as API Lambda

    U->>App: email + new password
    App->>C: SignUp
    C->>M: 6-digit code
    U->>App: enter code
    App->>C: ConfirmSignUp
    U->>App: email + password
    App->>C: SRP sign-in (password not sent)
    C-->>App: ID token (1 h) + refresh token (30 days)
    App->>API: GET /api/measurements + ID token
    API->>API: verify token with cached public keys
    API-->>App: 200 history
    Note over App,C: Before expiry, Amplify refreshes the ID token
    API-->>App: 401 if token expired or invalid
    App->>U: back to Sign in, then return to the same page
```

## 9. Check-in capture states

`flow.ts` as a state machine, with the measuring steps inside `ready` (`MeasureStep`). During `countdown` the live guide shows how far the arms are from the baseline's; it only advises, and the photo is taken at zero either way ([ADR-013](adr/013-live-pose-guide.md)). The camera runs only in `opening`, `live` and `countdown`; leaving them, or the screen, turns it off. The models start loading as soon as the screen opens. A check-in goes round this loop three times, stepping out of frame between photos; only the accepted photos' numbers are kept, and the third opens `save`, which is its own screen (`SaveStep`) rather than a `flow.ts` state ([ADR-009](adr/009-average-three-photos.md)).

```mermaid
stateDiagram-v2
    [*] --> setup
    setup --> opening: Open camera
    setup --> review: photo uploaded
    setup --> setup: file problem (message shown)
    opening --> live: camera ready
    opening --> setup: failed / cancel
    live --> countdown: Start (10 s)
    live --> setup: cancel / failed
    countdown --> countdown: tick
    countdown --> review: captured
    countdown --> live: cancel
    countdown --> setup: failed
    review --> opening: Retake (camera)
    review --> setup: Retake (upload)
    review --> ready: Measure it
    state ready {
        [*] --> loading_model
        loading_model --> finding_pose_and_outline
        finding_pose_and_outline --> measuring
        measuring --> result
    }
    ready --> setup: Retake
    ready --> setup: Use photo 1 or 2 (step out of frame)
    ready --> save: Use photo 3
    save --> setup: Start over
    save --> [*]: Save, then the new check-in's report
```

## 10. Measurement pipeline

From photo to ratio, all on the device. Meaningless photos can only be retaken, each with a message saying how to fix it, and only the first failing check is shown ([ADR-008](adr/008-capture-checks-and-pose-matching.md)). A suspicious shoulder outline can be used flagged, which flags the whole check-in, and so does an arm angle too far from the baseline's ([ADR-013](adr/013-live-pose-guide.md)). Only numbers are sent, once all three photos are in: each photo's five pixel ingredients and arm angle, the per-side numbers a later correction would need (each arm's angle, the two shoulder halves, the torso's tilt), and the method version.

```mermaid
flowchart LR
    Live["Live guide in the countdown<br/>arm angle vs baseline, advice only"] --> Photo
    Photo["Photo (canvas)<br/>≤ 2048 px"] --> Pose["Pose landmarker<br/>33 landmarks"]
    Photo -- "wider than tall" --> Retake
    Pose --> Seg["Its own mask<br/>person where ≥ 50% sure (ADR-007)"]
    Pose --> Pts["Shoulder + hip joints<br/>(pixels)"]
    Pts --> Rows["Shoulder line y<br/>waist y = 65% to hips<br/>torso centre x"]
    Seg --> Rows
    Rows --> Edges["Walk each mask row<br/>outward to the body edges"]
    Edges --> Widths["Shoulder edge width<br/>waist edge width"]
    Pts --> Joints["Shoulder joint width<br/>hip joint width<br/>torso length"]
    Pose -- "nobody found" --> Retake["Retake only<br/>with a fix-it message"]
    Pts -- "joint cut off or<br/>visibility < 0.5" --> Retake
    Pts -- "left shoulder on<br/>the image's left (back)" --> Retake
    Edges -- "outline not found" --> Retake
    Widths -- "shoulders < 15%<br/>of photo width" --> Retake
    Widths -- "hand at the<br/>shoulder line" --> Retake
    Widths -- "wrist or elbow at<br/>the waist edge" --> Retake
    Pose --> Angle["Upper-arm angle"]
    Angle -- "first check-in:<br/>outside 5 to 35°" --> Retake
    Widths --> Check{"edge ÷ joint<br/>1.1 – 1.8?"}
    Joints --> Check
    Check -- "yes" --> Off{"arms within 2.8°<br/>of baseline's mean?"}
    Angle --> Off
    Off -- "yes, or first check-in" --> Send["Use photo; after 3, Save:<br/>POST 3 photos + methodVersion"]
    Off -- "no" --> Kept["Use photo or retake;<br/>the server won't score it"]
    Kept --> Send
    Check -- "no" --> Flag["Use flagged or retake"]
    Flag --> Send
```

## 11. Saving a measurement

The server, not the browser, decides the user, the time, the ratio and every score.

```mermaid
sequenceDiagram
    participant App as Browser app
    participant CF as CloudFront
    participant API as API Lambda
    participant DB as DynamoDB

    App->>CF: POST /api/measurements (3 photos' ingredients, ID token, body's SHA-256)
    CF->>API: the same request, signed
    API->>API: verify token → userId = sub
    API->>API: validate body (3 photos, known fields only, 1 to 10,000 px, angles in range, each ratio 0.8 to 3.0, ≤ 2 KB)
    API->>API: mean ratio, mean arm angle, shoulderCheck (flagged if any photo is), server timestamp
    API->>DB: PutItem
    alt over provisioned capacity
        DB-->>API: throttled
        API-->>App: 503 busy, try again
    end
    API->>DB: Query userId (all pages)
    DB-->>API: user's items
    API->>API: baseline = first ok item of each method, score each item, sinceLast
    API-->>App: 201 measurement + score + sinceLast
    App->>CF: GET /api/measurements, then open the new check-in's report
```

## 12. Scoring decisions

How each stored item gets its score, recomputed on every read. Items are only ever compared with items of the same `methodVersion` ([ADR-007](adr/007-pose-model-outline.md)). Items saved before arm angles were stored skip the arm-angle check.

```mermaid
flowchart TB
    Item["Stored item"] --> Ok{"shoulderCheck = ok?"}
    Ok -- "no" --> Flagged["flagged_result<br/>kept with its ratio, not scored"]
    Ok -- "yes" --> First{"first ok item<br/>of its method?"}
    First -- "yes" --> Base["ratio_result<br/>'Your shoulders are 1.78× as wide as your waist.'"]
    First -- "no" --> Pose{"every photo's arms within<br/>2.8° of the baseline's mean?"}
    Pose -- "no" --> Off["off_pose_result<br/>flagged with the angles, not scored"]
    Pose -- "yes" --> Prog["progress_result vs<br/>its method's baseline"]
    Pose -- "yes" --> Since["since_previous_result vs the previous<br/>unflagged item of the same method"]
    Prog --> Noise{"|change| < 6.2%<br/>noise threshold?"}
    Since --> Noise
    Noise -- "yes" --> NC["no_clear_change"]
    Noise -- "no" --> Dir["increased / decreased"]
```

## 13. Data model

One DynamoDB item per check-in, keyed by the Cognito user's `sub` and the server's timestamp. Scores are never stored. Items from method v1 hold one photo's pixel fields at the top level instead of `photos`.

```mermaid
erDiagram
    COGNITO_USER ||--o{ MEASUREMENT : "sub = userId"
    COGNITO_USER {
        string sub PK "permanent user ID"
        string email "verified"
        string name "optional, for display"
    }
    MEASUREMENT {
        string userId PK "partition key = Cognito sub"
        string timestamp PK "sort key, server UTC"
        number shoulderToWaist "mean of the photos, computed by server"
        list photos "3 photos: five pixel ingredients + arm angle each, plus per-side numbers on newer check-ins"
        number armAngleDeg "mean of the photos, pose reference"
        string shoulderCheck "ok, too_wide, too_narrow"
        string methodVersion "e.g. 2026-10-posemask-v2"
    }
```

## 14. Cost guardrails

What happens when the month's bill passes $1, or the API gets 1,000 requests in 5 minutes. Either one takes the whole app offline, site included. The kill switch only touches `Stack=app` resources; restoring service is manual ([steps](../infra/README.md#restoring-after-the-kill-switch)). Separate alarms email server errors and throttling through their own topic, which can't reach the kill switch.

```mermaid
sequenceDiagram
    participant B as AWS Budgets
    participant A as Flood alarm
    participant E as Owner's email
    participant S as SNS topic
    participant K as Kill-switch Lambda
    participant T as Tagging API
    participant L as App Lambdas
    participant CF as App CloudFront
    participant D as The deploy roles

    Note over B: actual spend > $1 (hours of billing lag)
    B->>E: alert email
    B->>S: publish
    Note over A: ≥ 1,000 API requests in 5 min (about 2 min to fire)
    A->>E: alarm email
    A->>S: publish
    S->>K: invoke (reserved concurrency 2)
    K->>T: find Project=LiftLens, Stack=app
    K->>L: reserved concurrency → 0
    K->>CF: disable the distribution
    B->>D: budget action attaches liftlens-deny-all
    Note over D: deploys locked until the owner detaches it
```

## 15. Deployment

How changes reach AWS. Every pull request and every push to `main` runs the checks on GitHub Actions, with no AWS access. A merge that changes the site also starts `deploy-site`, which builds it and publishes after the owner approves ([ADR-016](adr/016-publish-the-site-from-github.md)). A merge that changes the API or the app's settings starts `deploy-app`, which plans, stops if a permission would change, and applies the exact plan the owner approves ([ADR-018](adr/018-apply-the-app-stack-from-github.md)). Permissions, the data stack and the guardrails stack are still applied from the owner's laptop, signed in as the admin user ([ADR-020](adr/020-two-aws-sign-ins.md)), after a reviewed plan. The guardrails stack runs as the admin itself and not as `liftlens-deploy`, so it can still be fixed while the deploy roles are locked. A pull request that touches the app stack also runs `compare-app`, which names what it would change without any AWS access ([ADR-019](adr/019-compare-the-code-on-a-pull-request.md)).

```mermaid
flowchart LR
    PR["Branch + pull request"] --> Checks["GitHub Actions checks<br/>tests, lint, build, fmt, validate"]
    PR -- "touches the app stack" --> Compare["GitHub Actions compare-app<br/>names what would change, no AWS access"]
    Checks -- "must pass" --> Merge["Owner merges to main"]
    Compare -- "to read" --> Merge

    subgraph GitHub["GitHub Actions, deploy-site"]
        CIBuild["build<br/>tests, model check, no AWS access"] --> Approve{"Owner approves<br/>production"}
        Approve -- "15 min role" --> CIPublish["publish<br/>upload to S3, clear CloudFront's cache"]
    end

    subgraph Laptop["Owner's laptop, signed in as the admin user"]
        Build["backend/api/build.sh<br/>Linux arm64 package"] --> Plan["terraform plan"]
        Plan --> Review{"Owner reviews plan<br/>says yes"}
        Review --> Apply["terraform apply"]
    end

    Merge -- "site" --> CIBuild
    Merge -- "permissions, data,<br/>guardrails" --> Build
    CIPublish --> Smoke["Smoke test<br/>pages load, 401 without token, real sign-in"]
    Apply --> Smoke

    subgraph App["GitHub Actions, deploy-app"]
        AppPlan["test, build, plan<br/>log names only what changes"] --> Gate{"Permissions, new or<br/>deleted resources?"}
        Gate -- "no" --> AppApprove{"Owner reads the plan,<br/>approves production-app"}
        AppApprove -- "30 min role" --> AppApply["apply that exact plan"]
    end

    Merge -- "API or app settings" --> AppPlan
    Gate -- "yes: stop" --> Build
    AppApply --> Smoke
```
