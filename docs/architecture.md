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

Who and what LiftLens interacts with. The photo never leaves the user's device; only numbers reach AWS.

```mermaid
flowchart LR
    User(["Gym-goer"])
    Owner(["Owner / operator"])

    subgraph LiftLens["LiftLens"]
        App["Browser app<br/>measures photos on the device"]
        Backend["AWS backend<br/>accounts, measurements, scores"]
    end

    Inbox["User's email inbox"]
    GitHub["GitHub<br/>code + CI/CD"]

    User -- "takes photo, reads results" --> App
    App -- "numbers only, over HTTPS" --> Backend
    Backend -- "verification and reset codes" --> Inbox
    Owner -- "terraform plan / apply" --> Backend
    Owner -- "pushes commits" --> GitHub
    GitHub -. "deploys (M5)" .-> Backend
    Backend -- "cost alerts" --> Owner
```

## 2. Containers

The deployable pieces and how they talk. Until CloudFront exists (M4), the local dev server forwards `/api/*` to the Function URL, the same path CloudFront will use.

```mermaid
flowchart LR
    subgraph Device["User's device"]
        SPA["React app<br/>Vite, TypeScript, Tailwind"]
        MP["MediaPipe in the browser<br/>pose model: joints + outline (WASM/WebGL)"]
        SPA --> MP
    end

    subgraph Edge["Delivery"]
        Dev["Vite dev server<br/>proxies /api/* (local)"]
        CF["CloudFront + private S3<br/>app, model files, /api/*"]
    end

    subgraph AWS["AWS ap-south-1"]
        URL["Lambda Function URL<br/>public, token checked inside"]
        API["API Lambda<br/>Python 3.13, arm64"]
        Cognito["Cognito user pool<br/>Lite tier"]
        DB[("DynamoDB<br/>liftlens-measurements")]
        Logs["CloudWatch Logs<br/>7-day retention"]
    end

    SPA -- "sign-up / SRP sign-in" --> Cognito
    SPA -- "/api/measurements + ID token" --> Dev
    Dev --> URL
    SPA -.-> CF
    CF -. "/api/*" .-> URL
    URL --> API
    API -- "public keys (cached)" --> Cognito
    API -- "PutItem / Query" --> DB
    API --> Logs

    class CF planned
    classDef planned stroke-dasharray: 5 5
```

## 3. Browser app components

How the frontend code is organised. Pure modules (unit-tested without a browser) are separate from the ones that talk to the camera, the models or the network.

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
    end

    subgraph Measure["measure/"]
        Models["models.ts<br/>MediaPipe wrappers (browser only)"]
        Maths["maths.ts<br/>edges, ratio, checks (pure)"]
        Rules["checkin.ts<br/>retake / flag / measured (pure)"]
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
    MeasureS -- "baseline arm angle" --> Session
    CheckIn --> Flow
    CheckIn --> Camera
    CheckIn --> MeasureS
    CheckIn -- "after 3 photos" --> SaveS
    CheckIn -- "preload on open" --> Models
    MeasureS --> Models
    MeasureS -- "landmarks + mask rows" --> Rules
    Rules --> Maths
    SaveS --> PhotoSet
    SaveS -- "Save" --> Client
    Client --> Amplify
```

## 4. API Lambda components

One Lambda, split so everything except `store.py` and the key download is pure and tested with fakes.

```mermaid
flowchart TB
    Event["Function URL event"] --> App["app.py<br/>route, errors → status codes"]
    App --> Auth["auth.py<br/>verify ID token (PyJWT)"]
    Auth --> Keys["JwksCache<br/>Cognito public keys, fetched once"]
    App --> Val["validation.py<br/>2 KB cap, 3 photos, exact fields, ranges"]
    App --> Meas["measurements.py<br/>mean ratio, shoulder checks, history scoring"]
    Meas --> Score["score.py<br/>ratio, change, flagged results"]
    App --> Store["store.py<br/>DynamoDB, Decimal, 503 on throttling"]
    Store --> DB[("DynamoDB")]
    Keys --> Cognito["Cognito JWKS endpoint"]
```

## 5. AWS infrastructure and Terraform stacks

Three Terraform roots with different lifecycles. Destroying `app` can never remove cost protection or user data. Tags let the kill switch find app resources without sharing state.

```mermaid
flowchart TB
    subgraph G["infra/guardrails · never destroyed · applied as SSO admin"]
        Budget["Budget liftlens-guardrail ($1)"]
        Action["Budget action"]
        Deny["Policy liftlens-deny-all"]
        DeployRole["Role liftlens-deploy"]
        SNS["SNS liftlens-guardrail-alerts"]
        Kill["Lambda liftlens-kill-switch<br/>reserved 2"]
        KillLogs["Log group (7 days)"]
    end

    subgraph D["infra/data · deletion-protected · applied as liftlens-deploy"]
        Table[("DynamoDB liftlens-measurements<br/>provisioned 5/5")]
        Pool["Cognito liftlens-users<br/>+ app client liftlens-web"]
    end

    subgraph A["infra/app · destroy freely · applied as liftlens-deploy"]
        ApiFn["Lambda liftlens-api<br/>reserved 2, 10 s"]
        FnUrl["Function URL (public)"]
        ApiLogs["Log group (7 days)"]
        ApiRole["Role liftlens-api-role"]
        Web["S3 + CloudFront (M4)"]
    end

    Budget --> SNS --> Kill
    Budget --> Action -- "attach" --> Deny -. "locks" .-> DeployRole
    Kill -- "Stack=app tag" --> ApiFn
    Kill -. "Stack=app tag" .-> Web
    FnUrl --> ApiFn
    ApiFn --> Table
    ApiFn -- "verifies tokens from" --> Pool

    class Web planned
    classDef planned stroke-dasharray: 5 5
```

## 6. Identity and access

Who can do what. People sign in with temporary credentials only, and every service role is limited to what it needs.

```mermaid
flowchart LR
    subgraph People
        Owner(["Owner"])
        AppUser(["App user"])
    end

    Owner -- "passkey MFA" --> Root["Root user<br/>account settings only"]
    Owner -- "SSO + MFA, 4 h" --> Admin["AdministratorAccess<br/>(Identity Center)"]
    Admin -- "AssumeRole, 1 h" --> Deploy["liftlens-deploy<br/>(lockable by budget action)"]
    Admin -- "applies" --> GStack["guardrails stack"]
    Deploy -- "applies" --> DAStack["data + app stacks"]
    CI["GitHub Actions"] -. "OIDC (M5)" .-> Deploy

    AppUser -- "email + password (SRP)" --> Pool["Cognito"]
    Pool -- "ID token (1 h)" --> AppUser

    subgraph Roles["Service roles (least privilege)"]
        ApiR["liftlens-api-role<br/>PutItem + Query on one table, own logs"]
        KillR["liftlens-kill-switch<br/>tag search, concurrency on Stack=app,<br/>CloudFront update on Stack=app, own logs"]
        BudgetR["liftlens-budget-action<br/>attach/detach deny-all on liftlens-deploy only"]
    end
```

## 7. Trust boundaries

What each side trusts. The server treats every request as possibly edited; the photo never crosses the boundary.

```mermaid
flowchart LR
    subgraph Untrusted["User's device (untrusted)"]
        Photo["Photo<br/>stays here"]
        Numbers["Pixel measurements"]
        Token["ID token"]
    end

    subgraph Trusted["AWS (trusted)"]
        Verify["Token check<br/>signature, issuer, client, expiry"]
        Validate["Validation<br/>fields, ranges, 2 KB"]
        Compute["Server computes<br/>userId (from token), timestamp,<br/>ratio, shoulder check, scores"]
        Data[("Stored item")]
    end

    Numbers -- "HTTPS" --> Validate
    Token -- "HTTPS" --> Verify
    Verify --> Compute
    Validate --> Compute
    Compute --> Data
```

## 8. Sign-up and sign-in

Amplify runs SRP, so the password itself is never sent. Tokens refresh in the background, and a 401 sends the user back to sign in.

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

`flow.ts` as a state machine, with the measuring steps inside `ready` (`MeasureStep`). The camera runs only in `opening`, `live` and `countdown`; leaving them, or the screen, turns it off. The models start loading as soon as the screen opens. A check-in goes round this loop three times, stepping out of frame between photos; only the accepted photos' numbers are kept, and the third opens `SaveStep` ([ADR-009](adr/009-average-three-photos.md)).

```mermaid
stateDiagram-v2
    [*] --> setup
    setup --> opening: Open camera
    setup --> review: photo uploaded
    setup --> setup: camera or file problem (message shown)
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
    review --> ready: Use photo
    state ready {
        [*] --> loading_models
        loading_models --> finding_pose
        finding_pose --> finding_outline
        finding_outline --> measuring
        measuring --> result
    }
    ready --> setup: Retake
    ready --> setup: Use photo 1 or 2 (step out of frame)
    ready --> [*]: Use photo 3, then Save on SaveStep, then its Report
```

## 10. Measurement pipeline

From photo to ratio, all on the device. Meaningless photos can only be retaken, each with a message saying how to fix it, and only the first failing check is shown ([ADR-008](adr/008-capture-checks-and-pose-matching.md)). A suspicious shoulder outline can be used flagged, which flags the whole check-in. Only each photo's five pixel ingredients and arm angle, and the method version, are sent, once all three photos are in.

```mermaid
flowchart LR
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
    Angle --> Check
    Check -- "yes" --> Off{"arms within 2.8°<br/>of baseline's mean?"}
    Off -- "yes" --> Send["Use photo; after 3, Save:<br/>POST 3 photos + methodVersion"]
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
    participant API as API Lambda
    participant DB as DynamoDB

    App->>API: POST /api/measurements (3 photos' ingredients + ID token)
    API->>API: verify token → userId = sub
    API->>API: validate body (3 photos, exact fields, 1 to 10,000 px, each ratio 0.8 to 3.0, ≤ 2 KB)
    API->>API: mean ratio, mean arm angle, shoulderCheck (flagged if any photo is), server timestamp
    API->>DB: PutItem
    alt over provisioned capacity
        DB-->>API: throttled
        API-->>App: 503 busy, try again
    end
    API->>DB: Query userId (all pages)
    DB-->>API: user's items
    API->>API: baseline = first ok item, score each item, sinceLast
    API-->>App: 201 measurement + score + sinceLast
```

## 12. Scoring decisions

How each stored item gets its score, recomputed on every read. Items are only ever compared with items of the same `methodVersion` ([ADR-007](adr/007-pose-model-outline.md)).

```mermaid
flowchart TB
    Item["Stored item"] --> Ok{"shoulderCheck = ok?"}
    Ok -- "no" --> Flagged["flagged_result<br/>shown greyed, not scored"]
    Ok -- "yes" --> First{"first ok item<br/>of its method?"}
    First -- "yes" --> Base["ratio_result<br/>'Your shoulders are 1.78× as wide as your waist.'"]
    First -- "no" --> Prog["progress_result vs<br/>its method's baseline"]
    First -- "no" --> Since["since_previous_result vs previous<br/>ok item of the same method"]
    Prog --> Noise{"|change| < noise<br/>threshold?"}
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
    }
    MEASUREMENT {
        string userId PK "partition key = Cognito sub"
        string timestamp PK "sort key, server UTC"
        number shoulderToWaist "mean of the photos, computed by server"
        list photos "3 photos: five pixel ingredients + arm angle each"
        number armAngleDeg "mean of the photos, pose reference"
        string shoulderCheck "ok, too_wide, too_narrow"
        string methodVersion "e.g. 2026-10-posemask-v2"
    }
```

## 14. Cost guardrails

What happens when the month's bill passes $1, or the API gets 1,000 requests in 5 minutes. The kill switch only touches `Stack=app` resources; restoring service is manual ([steps](../infra/README.md#restoring-after-the-kill-switch)). Separate alarms email server errors and throttling through their own topic, which can't reach the kill switch.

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
    participant D as liftlens-deploy role

    Note over B: actual spend > $1 (hours of billing lag)
    B->>E: alert email
    B->>S: publish
    Note over A: ≥ 1,000 API requests in 5 min (about 2 min to fire)
    A->>E: alarm email
    A->>S: publish
    S->>K: invoke (reserved concurrency 2)
    K->>T: find Project=LiftLens, Stack=app
    K->>L: reserved concurrency → 0
    K-->>CF: disable (M4)
    B->>D: budget action attaches liftlens-deny-all
    Note over D: deploys locked until the owner detaches it
```

## 15. Deployment

How changes reach AWS. Every pull request and every push to `main` runs the checks on GitHub Actions, with no AWS access. Plan and apply in CI come with M4; until then they run locally with SSO, and every apply follows a reviewed plan.

```mermaid
flowchart LR
    Code["Commit on main"] --> Build["backend/api/build.sh<br/>Linux arm64 package"]
    Build --> Plan["terraform plan"]
    Plan --> Review{"Owner reviews plan<br/>says yes"}
    Review --> Apply["terraform apply"]
    Apply --> Smoke["Smoke test<br/>401 without token, real sign-in"]

    Code -- "pull request, push" --> Checks["GitHub Actions checks<br/>tests, lint, build, fmt, validate"]
    Checks -. "merge (with M4)" .-> CIPlan["terraform plan in CI"]
    CIPlan -.-> Approve["Protected environment<br/>manual approval"]
    Approve -. "OIDC, liftlens-deploy" .-> CIApply["apply + build frontend<br/>sync to S3, invalidate CloudFront"]

    class CIPlan,Approve,CIApply planned
    classDef planned stroke-dasharray: 5 5
```
