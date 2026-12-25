# Backlog (ideas parked so they don't hijack a session)

## M0 guardrails (must finish before any deploy)
- [x] M0.2 IAM Identity Center user + `aws configure sso`; verify `aws sts get-caller-identity`
- [x] M0.3 infra/ skeleton: versions.tf, providers.tf, main.tf; local state; .gitignore checked
- [x] M0.4 Budget Action in Terraform: at $1 actual, attach deny-all policy to build user + CI role
- [x] M0.5 Kill-switch Lambda: on budget SNS alert -> Lambda reserved concurrency 0 + disable CloudFront
- [x] M0.6 ADR-001: Serverless + Terraform (vs FastAPI/Postgres and vs the CDK scaffold)

## Later
- [x] M4: serve the MediaPipe runtime and model files from S3 + CloudFront (live since 2026-12-16, uploaded by frontend/scripts/deploy.sh)
- [x] After M3: system-design doc (non-functional requirements decided by Ashu, capacity check, failure modes, threat model, accepted risks) + free CloudWatch alarms on API errors and throttling (docs/system-design.md, infra/guardrails/alarms.tf)
- [ ] M3: once the browser signs in with SRP, decide whether to keep USER_PASSWORD_AUTH on the app client (currently there for CLI smoke tests)
- [ ] Consider lowering the API Lambda to 128 MB (peak use 110 MB) after M3 load is known
- [ ] Steadier ruler for the indexes (combine joints and torso length, or median of 3 photos); recompute history from stored pixel ingredients
- [x] Calibrate the scoring noise threshold: 10 repeat front photos, 2x the gap SD -> ±2.4% (docs/scoring.md)
- [ ] Arms against the sides merge with the torso in the mask, so the waist is measured edge of arm to edge of arm (seen: ratio 0.74, offered Save; the server rejects < 0.8). Decide how the browser detects it (retake, per "retake what's meaningless") and check the 0.8-3.0 range before offering Save
- [ ] The outline model (selfie_segmenter, built for close-up video calls) merges dark furniture touching the body into the person in a cluttered room at distance (seen 2026-10-15: chair and bedding painted as person, ratios 1.06 and 0.80 vs 1.78 against a plain wall). Decide how the browser detects a bad outline (e.g. waist edges reaching the wrist landmarks) and whether the setup tips need "plain wall behind you"; a sideways (landscape) photo was also accepted without a warning
- [ ] Back photos as a feature (decided 2026-10-15): front and back each get their own baseline and are never compared, like method versions (ADR-007). Still to decide: how the app knows the view (user picks or detected from the face landmarks), where the waist is measured from behind, and a separate noise calibration for back photos. Until then a back photo is treated as a front one
- [ ] Too close? A distance simulation (2026-10-16, shrinking front1/front2 inside a plain canvas) found no drift from distance down to 14% shoulder share, but both unpadded originals, where the body runs into the frame edges, read 3-5% lower than every padded copy. Test with real photos: one with the body touching the frame edges, one with space around it
- [ ] Side-on photos have no check of their own: a side-on mirror selfie (2026-10-17) was rejected only because the far arm was hidden ("your arms aren't fully in the photo... step back"), so the message gives the wrong fix. Detect side-on (shoulder joints close together relative to torso length, one arm unseen) and say "face the camera"
- [ ] Flexed poses pass when the upper arms are in range: a front flex with fists together at the waistband (2026-10-17) read 1.76, close to relaxed photos in the same room (1.71-1.77), so no check yet. If a harder flex (lat spread) distorts the outline, catch it with forearm direction (relaxed: hanging down; flexed: pointing inward)
- [x] Waist row at 55% instead of 65% (2026-10-17): validated on a fresh session (2026-12-11) and rejected, 3.78% against 65%'s 3.10% (ADR-009)
- [ ] Fewer retakes with the full pose model (2026-12-11): same noise as lite, but 3 arms-touching retakes in 28 repeat photos against lite's 6. Costs a bigger download (9.4 MB vs 5.8 MB), a slower measure on phones and a new method version, so a new baseline
- [ ] A fixed standing spot: distance from the camera and standing off-centre moved the ratio in both calibration sessions. Test a floor mark, or a retake when the shoulder share or position differs from the baseline check-in's, before adding either
- [ ] History loads read a user's whole history. After about a year of weekly check-ins one load needs the table's full 5 reads a second (docs/system-design.md). Read only recent check-ins or page them. (Done in the redesign, ADR-011: one load per visit, shared by every screen, instead of one per photo)
- [x] M4: Content Security Policy, as a tag in the built page because CloudFront's Free plan doesn't allow custom headers (frontend/csp.ts, ADR-010). It also blocks MediaPipe's usage logger
- [x] Find why the app and the Python reference differ per photo (2026-12-11). Found on 2026-12-16: mostly GPU (browser) against CPU (Python) on the same pixels, about 3% to 4.5% per photo and most of the arms-touching disagreements; then the browser converting the iPhone's colour profile, about 1.7%; the resize method itself is about 1%. The browser's CPU matches Python to 0.01 px ([how a photo is measured](docs/how-measuring-works.md#why-the-browser-and-python-disagree))
- [ ] Check whether a phone's GPU reads photos like a laptop's (2026-12-16). If not, a baseline on one device and a check-in on another adds wobble. Test: the same 17 calibration photos through calibrate.html on a phone. Safari's own code is checked (2026-12-17, iPhone simulator on the Mac's GPU): on Chrome's exact pixels it matches Chrome to 3 decimals; on the original photos its resampling moves each ratio 1.5% on average and 3.4% at most, with the same spread ([Safari on iOS](docs/how-measuring-works.md#safari-on-ios)). Still to do: a real phone
- [ ] Shrink photos with the app's own code instead of the browser's (2026-12-17), so every browser measures the same pixels. Safari and Chrome resample differently, up to 3.4% on one photo. Costs a new method version, so a new baseline
- [ ] Live pose guide, steps 2 and 4 (ADR-013, 2026-12-17). Steps 1 and 3 are built: the arm angle during the countdown, and an off-angle photo kept with its check-in unscored instead of retaken. Left: arm to waist gap, facing and framing as live signals with limits set on the calibration photos, and the outline's arms at the baseline angle; then optional spoken cues with a voice on the device
- [ ] Arm-angle sweep (2026-12-17): photos at set arm angles on two days, then a per-side correction that would let off-angle check-ins count, under a new method version. Plan in docs/arm-angle-sweep.md; calibrate.html prints the per-side numbers since 2026-12-24, so session A's photos are next
- [ ] The guide's live arm angle reads up to 1.4° away from the photo's on the same image, mostly lower (2026-12-17), so it can show amber for a photo that passes. MediaPipe warns in video mode about projecting landmarks without the image size; try passing it, then compare again
- [ ] About 1 in 3 relaxed photos gets an arms-touching retake (5 of 17 on 2026-12-11). Watch it in real use; the full pose model and the setup tip (arms slightly out) are the levers
- [x] When the Lambda concurrency quota increase is approved: add reserved concurrency (kill switch, API) and close the ADR exception
- [ ] ADR (later): move the app into a separate member AWS account (SCPs apply there; keeps management account empty)
- [x] ADR-002: pose extraction in browser (MediaPipe JS) vs container-image Lambda
- [ ] Update docs/ to the serverless architecture
- [x] M5: publish the site from GitHub after an approval (ADR-016, step 1). First run on 2026-12-25
- [ ] M5: move the app stack's state to S3 (ADR-017). Written on 2026-12-25; still to do: create the bucket, then move the state, then merge
- [ ] M5: plan and apply the app stack from GitHub (ADR-016, steps 2 and 3): apply after a merge and my approval, plan on the pull request with a role that never reads user data. Decided on 2026-12-25: the public log names the resources and settings that change but never their values, and the full plan stays in the private state bucket. If a plan changes permissions the run stops, I apply those from my laptop, and then re-run it. Removing a permission takes two merges: the code that uses it goes first
- [ ] M5: replace the AdministratorAccess permission set with a custom least-privilege set built from the actions Terraform actually used (CloudTrail)
- [ ] Find end-sem exam dates and shift milestones
- [ ] Measure more muscle groups on the body map (later version); needs a method that's reliable from photos before anything is shown
- [ ] Compare any two check-ins with a verdict: the API scores each one against the baseline and the one before it only, so the Progress page shows other pairs without one (ADR-011)
- [ ] Delete a check-in: needs the API, and a decision about the numbers in saved links (ADR-011)
- [ ] A female version of the anatomical figure (ADR-012)
- [ ] Framing moves one photo's ratio: the 3D figure, whose real ratio is 2.00, read 1.84 to 1.99 in the app when only its position, size and background changed (2026-12-13, one photo each, synthetic pictures). The app vs Python gap above doesn't explain it, since that's GPU against CPU on the same picture, and the figure gives a way to test it with a known answer. On 2026-12-22 the same figure on a plain grey background read 1.62 to 1.92 when it moved by 2 px or less, almost all of it at the waist's edges; the same pixels always read the same
- [ ] Photo posters, made and kept on the phone, with Save to Photos (ADR-014, step 2). First test storage on my iPhone: Chrome after a week, and an app on the home screen
- [ ] Tape strips on the Progress page and a new design for the signed-out pages (ADR-014, step 3)
