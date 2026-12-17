# Measurements API (V1)

## Summary (SOART)

- **Scenario:** the browser measures each photo locally and needs somewhere to save the numbers and get a score back.
- **Obstacle:** the browser runs on a device the user controls, so any request can be edited, and the server can't trust the user ID, the time or a claimed ratio. Photos are also discarded, so anything not saved at check-in is lost.
- **Action:** the user ID comes only from the verified Cognito token. The server stamps the time and works out the ratios and shoulder checks itself. The body holds exactly three photos of six fields each, with strict limits, and the server averages them ([ADR-009](adr/009-average-three-photos.md)). Raw per-photo values are stored and scores are recomputed on every read ([ADR-005](adr/005-store-ingredients-recompute-scores.md)).
- **Result:** one user can never read or write another's history, impossible values never reach the database, and formula improvements apply to the whole history. Tests cover every rule below.
- **Troubleshooting:** unknown paths originally returned 405; they now return 404, with 405 kept for wrong methods. Tests that moved a fake clock forward got 401 because their tokens had expired. The API was right, so the tests now mint tokens from the fake clock.

The rest of this document is the reference contract.

One Lambda behind a Lambda Function URL, served through CloudFront at `/api/*` on the same address as the web app. CloudFront signs every request it forwards, and the Function URL refuses anything it hasn't signed, so calling the Function URL directly gets a 403 before any code runs ([ADR-010](adr/010-cloudfront-hosting.md)). Requests and responses are JSON.

The browser measures the photo and sends only numbers ([ADR-002](adr/002-pose-extraction-in-browser.md)). Every request is treated as untrusted: the browser runs on the user's device, and anyone can edit a request in DevTools.

## Authentication

Every request needs the Cognito ID token in `x-liftlens-token: <token>`. Not `Authorization`: CloudFront's signature overwrites that header, so a token there is ignored. The Lambda verifies the token's signature, issuer, audience and expiry, and takes the user's ID from its `sub` claim.

A request with a body (the POST) also needs `x-amz-content-sha256`: the lowercase hex SHA-256 of the exact body. CloudFront can't sign the request without it. The app's API client adds both headers.

**The user ID never comes from the request body.** If it did, anyone could read or write another user's history by changing one field.

## Data model

DynamoDB table `liftlens-measurements`, provisioned at 5 reads and 5 writes per second inside the free tier ([ADR-006](adr/006-protected-data-stack.md)). One item per check-in.

| Attribute | Type | Key | Meaning |
|---|---|---|---|
| `userId` | string | partition key | Cognito `sub` of the owner |
| `timestamp` | string (ISO 8601, UTC) | sort key | When the server saved it |
| `shoulderToWaist` | number | | Mean of the photos' `shoulderEdgePx ÷ waistEdgePx`, computed by the server |
| `shoulderCheck` | string | | `ok`, `too_wide` or `too_narrow`, computed by the server; not `ok` if any photo's isn't |
| `armAngleDeg` | number | | Mean of the photos' arm angles. For the baseline, the pose later check-ins are compared with: one with a photo more than 2.8° off it is kept but not scored ([ADR-008](adr/008-capture-checks-and-pose-matching.md), [ADR-013](adr/013-live-pose-guide.md)) |
| `methodVersion` | string | | Which measuring method (outline source plus maths) produced the numbers ([ADR-007](adr/007-pose-model-outline.md)) |
| `photos` | list | | The check-in's three photos, each with the fields below |

Each photo:

| Field | Meaning |
|---|---|
| `shoulderEdgePx` | Outer shoulder width, edge to edge |
| `waistEdgePx` | Waist width, edge to edge |
| `shoulderJointPx` | Distance between the shoulder joint landmarks |
| `hipJointPx` | Distance between the hip joint landmarks |
| `torsoLengthPx` | Shoulder line to hip line |
| `armAngleDeg` | Upper arms' angle from straight down (0 to 90°), averaged over both arms |
| `leftArmAngleDeg`, `rightArmAngleDeg` | Optional. Each upper arm's angle from straight down (0 to 90°); left and right are the person's own |
| `leftShoulderHalfPx`, `rightShoulderHalfPx` | Optional. Torso centre to that side's outer shoulder edge (0 to 10,000); together they make `shoulderEdgePx` |
| `torsoTiltDeg` | Optional. The shoulders-to-hips line's angle from straight down (-90 to 90°), positive when the hips sit to the image's right |

The optional fields are stored only when the app sends them, from 2026-12-17 on, so a tested arm-angle correction could score a photo later ([sweep plan](arm-angle-sweep.md)). Nothing uses them yet.

Items saved with method `2026-10-posemask-v1` hold one photo's five pixel fields at the top level instead of `photos`, and no arm angle. They stay readable.

Not stored: the photo (it never leaves the device), the user's email (Cognito has it), and scores (recomputed on every read, see [ADR-005](adr/005-store-ingredients-recompute-scores.md)).

Pixel values are never shown to users, because they depend on camera distance ([ADR-004](adr/004-scale-free-measurements.md)). They are stored as ingredients, so ratios and rulers invented later can be computed for old photos too.

**Baseline:** each `methodVersion` has its own, which is the earliest item of that method with `shoulderCheck = "ok"`, found by reading the user's items in order. Different methods are different rulers, so scores never compare across them ([ADR-007](adr/007-pose-model-outline.md)). A user adds about one item a week, so reading them all stays small.

## `POST /api/measurements`

Saves one check-in of three photos and returns it with its score.

**Request body.** These fields, plus the optional photo fields above; unknown fields are rejected.

```json
{
  "photos": [
    {"shoulderEdgePx": 1029, "waistEdgePx": 577, "shoulderJointPx": 690, "hipJointPx": 364, "torsoLengthPx": 905, "armAngleDeg": 10.2},
    {"shoulderEdgePx": 1012, "waistEdgePx": 590, "shoulderJointPx": 684, "hipJointPx": 361, "torsoLengthPx": 898, "armAngleDeg": 9.6},
    {"shoulderEdgePx": 1035, "waistEdgePx": 581, "shoulderJointPx": 693, "hipJointPx": 366, "torsoLengthPx": 910, "armAngleDeg": 10.9}
  ],
  "methodVersion": "2026-10-posemask-v2"
}
```

**Validation**

| Rule | Error |
|---|---|
| Body larger than 2 KB | 413 |
| Body isn't a JSON object, a field is missing, or an unknown field is present, in the body or in a photo | 400 |
| `photos` isn't a list of exactly 3, or a photo isn't an object | 400 |
| Any pixel value isn't a finite number between 1 and 10,000 | 400 |
| `armAngleDeg` isn't a finite number between 0 and 90 | 400 |
| An optional photo field is present but isn't a finite number in its range | 400 |
| `methodVersion` isn't the current version (`2026-10-posemask-v2`); earlier methods stay readable but can't be added to | 400 |
| A photo's `shoulderEdgePx ÷ waistEdgePx` is outside 0.8 to 3.0 | 400 |

Error responses name the field and its photo: `{"error": "photos[1].waistEdgePx must be between 1 and 10000"}`.

**Server-side steps**

1. Verify the token; take `userId` from `sub`.
2. Validate the body.
3. Compute each photo's ratio and shoulder check (outer shoulder ÷ shoulder joints, plausible range 1.1 to 1.8). `shoulderToWaist` is the mean of the ratios, `armAngleDeg` the mean of the angles, and `shoulderCheck` is `ok` only if every photo's is.
4. Stamp `timestamp` with the server's current UTC time.
5. Save the item.
6. Read the user's items, find the baseline of this item's method, compute the score.

**Response `201`**

```json
{
  "measurement": {
    "timestamp": "2026-10-10T09:30:00Z",
    "shoulderToWaist": 1.823,
    "shoulderCheck": "ok",
    "methodVersion": "2026-10-posemask-v2",
    "isBaseline": false
  },
  "score": {
    "name": "shoulder_to_waist_change_percent",
    "value": 7.24,
    "status": "increased",
    "formula": "(current - baseline) / baseline × 100",
    "inputs": {"current": 1.823, "baseline": 1.7, "noise_threshold": 0.062},
    "explanation": "Your shoulder-to-waist ratio rose 7.2% since your first check-in (1.70 → 1.82)."
  },
  "sinceLast": {
    "name": "shoulder_to_waist_change_since_previous_percent",
    "value": 6.61,
    "status": "increased",
    "formula": "(current - previous) / previous × 100",
    "inputs": {"current": 1.823, "previous": 1.71, "noise_threshold": 0.062},
    "explanation": "Your shoulder-to-waist ratio rose 6.6% since your previous check-in (1.71 → 1.82)."
  }
}
```

The photos' ingredients are stored but not returned.

## `GET /api/measurements`

Returns all of the signed-in user's measurements, oldest first, each with its score recomputed.

**Response `200`**

```json
{
  "currentMethodVersion": "2026-10-posemask-v2",
  "baselineTimestamp": "2026-09-01T08:00:00Z",
  "baselineArmAngleDeg": 20.5,
  "noiseThreshold": 0.062,
  "measurements": [
    {
      "timestamp": "2026-09-01T08:00:00Z",
      "shoulderToWaist": 1.7,
      "shoulderCheck": "ok",
      "methodVersion": "2026-10-posemask-v2",
      "isBaseline": true,
      "score": {"status": "baseline", "explanation": "Your shoulders are 1.70× as wide as your waist.", "...": "..."},
      "sinceLast": null
    },
    {
      "timestamp": "2026-09-08T08:00:00Z",
      "shoulderToWaist": 2.1,
      "shoulderCheck": "too_wide",
      "methodVersion": "2026-10-posemask-v2",
      "isBaseline": false,
      "score": {"status": "flagged", "explanation": "This check-in was flagged (your arms may be in the shoulder outline), so it isn't used for progress.", "...": "..."},
      "sinceLast": null
    }
  ]
}
```

`currentMethodVersion` is the method of the most recent item (`null` with no items); the app's trend shows only items of this method. `baselineTimestamp` is that method's baseline, `null` until it has an `ok` measurement. `isBaseline` is true for every method's baseline. `baselineArmAngleDeg` is that baseline's mean arm angle (`null` without one, or for methods before arm angles were stored); a check-in with a photo whose arms are more than 2.8° off it is kept and flagged, and the app says so before it's saved. `noiseThreshold` is the server's noise band (0.062 = ±6.2%), so the app's chart always matches the score.

`sinceLast` is the change since the previous `ok` measurement of the same method (flagged ones, for either reason, are skipped), scored with the same rule as the main score. It's `null` for flagged items and for the first `ok` item of each method. The app only displays it and never computes it.

## Scores per item

| Item | Score |
|---|---|
| Flagged (`shoulderCheck` isn't `ok`) | Status `flagged`, no percent change; shown greyed out |
| A method's baseline | `ratio_result`, status `baseline` |
| An `ok` item with a photo whose `armAngleDeg` is more than 2.8° from the baseline's mean | `off_pose_result`, status `flagged`, naming the photo furthest off; `shoulderCheck` stays `ok`, which tells the app the reason |
| Any other `ok` item | `progress_result` against the baseline of its own method |
| An `ok` item when its method has no baseline yet | Can't happen: the first `ok` item of each method is its baseline |

Formulas and wording are in [scoring.md](scoring.md).

## Errors

| Status | When |
|---|---|
| 400 | Invalid body (message names the field) |
| 401 | Missing, invalid or expired token (`Missing sign-in token` when `x-liftlens-token` is absent) |
| 403 | Sent to the Function URL directly instead of through CloudFront, or a POST without a matching `x-amz-content-sha256` (from AWS, before the Lambda runs) |
| 404 | Any path other than `/api/measurements` |
| 405 | Any method other than `GET` or `POST` |
| 413 | Body larger than 2 KB |
| 503 | The table's free-tier capacity is momentarily exceeded; try again ([ADR-006](adr/006-protected-data-stack.md)) |
| 500 | Unexpected error (details only in the Lambda's logs) |
