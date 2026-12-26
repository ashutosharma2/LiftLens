# ADR-010: Host the app on CloudFront's Free plan, with the API behind it

- Status: Accepted
- Date: 2026-12-11. On the Free plan since 2026-12-26

## Scenario

The app only ran on my laptop. A phone can't use it over the local network, because the camera and sign-in need a secure (HTTPS) page. M4 puts the app on a public HTTPS address at $0, and closes the gap the system design found: anyone could call the API's address directly.

## Obstacle

1. **No domain to buy.** Route 53 domains are off-limits, so the app needs an address and certificate it doesn't pay for.
2. **S3 isn't free on this account,** and CloudFront's pay-as-you-go tier charges once a month passes 10M requests or 1 TB, so a flood on the static files would only be caught by the budget, hours later.
3. **The API answered anyone.** Its Function URL had no authentication; only the token check inside the code stopped strangers, and every rejected call still ran and was billed.
4. **CloudFront's signature replaces `Authorization`.** When CloudFront signs requests to a Function URL, it overwrites the viewer's `Authorization` header, which is where the app sent its sign-in token. A POST also has to carry the SHA-256 of its body in `x-amz-content-sha256`, or the signature can't be built ([AWS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html)).
5. **The app's pages exist only in the app.** `/history` and `/check-in` aren't files, so opening or refreshing them must still load `index.html`.

## Action

- **CloudFront's flat-rate Free plan** ([AWS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html)): $0 a month, no overage charges even under attack, and a 5 GB S3 storage credit that covers the 45 MB bucket. The distribution starts on the always-free pay-as-you-go tier and is subscribed to the plan in the console, because I found no Terraform support for the subscription. The plan attaches its own AWS WAF web ACL, a firewall that checks every request, and Terraform ignores it.
- **The firewall counts before it blocks** (2026-12-26). It came with three of AWS's rule groups: bad IP addresses, common attacks and known bad inputs. All three are set to count, so they flag a request and let it through. They stay that way until I've checked a check-in from my iPhone. That one happens in a private Safari tab, because the storage test in [ADR-014](014-posters-and-a-plain-app.md) needs LiftLens left alone in Chrome and on the home screen until 2027-01-01, and a private tab shares no storage with either. If nothing real is flagged, I switch them to block. I'm waiting because a person blocked by mistake would only read "LiftLens isn't reachable right now", which doesn't say why.
- **The firewall never records a sign-in token.** It keeps the details of recent requests for three hours, headers included, and the app sends its token in one. My everyday AWS sign-in can read those records, so it could have used a token to reach check-ins, which [ADR-020](020-two-aws-sign-ins.md) rules out. The firewall now writes `REDACTED` in place of that header. The records still show visitors' IP addresses.
- **The default `*.cloudfront.net` address,** with CloudFront's certificate. No domain, no certificate of my own. An optional name on top of it came later ([ADR-015](015-own-domain-for-a-year.md)).
- **A private bucket that only this distribution can read,** through an origin access control. The project rule to expire uploads after 30 days doesn't apply: the bucket holds the app itself, and expiring it would take the site down. Only unfinished uploads are cleaned up, after a day.
- **The API behind the same address at `/api/*`,** never cached. CloudFront signs every request it forwards, and the Function URL now requires that signature (`AWS_IAM`), so direct calls are refused before the code runs. Only this distribution may invoke it.
- **The sign-in token moves to its own header, `x-liftlens-token`,** and the app adds `x-amz-content-sha256` to every request with a body. AWS's ready-made "all viewer headers except Host" rule forwards both.
- **A CloudFront Function serves `index.html` for any path without a file extension,** on the app's routes only, so the API's own errors are never hidden. CloudFront Functions are CloudFront's built-in feature, not Lambda@Edge.
- **Only AWS's ready-made cache, forwarding and response-header policies,** because the Free plan doesn't allow custom ones. The security headers policy adds HSTS, nosniff and frame protection; the Content Security Policy goes in the built page instead (below).
- **A Content Security Policy in the built page** (`frontend/csp.ts`, added 2026-12-15). The page may run only its own scripts and compile WebAssembly, and may connect only to the API and Cognito, so an injected script couldn't send the sign-in token anywhere. It's a `<meta>` tag, not a header, because the Free plan allows only ready-made header policies. A tag can't forbid other sites from framing the app, but the ready-made policy's `X-Frame-Options` does that; it also can't report violations. Production builds only, since the dev server adds inline scripts for live reloading.
- **MediaPipe's usage logger is blocked by that policy.** `@mediapipe/tasks-vision` 1.1.0 creates a logger for every task that can send usage events to Google (`odml.pa.googleapis.com/v1/log`) every 60 seconds. Nothing was sent while two photos were measured and the page was watched for over 70 seconds, but the code is there, and under the policy the browser refuses that connection.
- **A deploy script on my laptop** (`frontend/scripts/deploy.sh`): build with the model files, upload with cache headers (`index.html` rechecked on every load, hashed files kept for a year), and clear CloudFront's cache. Deploying from CI comes with M5.
- **Everything lives in a `web` module in the app stack,** tagged `Stack=app`, so the kill switch can disable the distribution.

Alternatives considered:

- **Pay-as-you-go CloudFront:** free up to 10M requests and 1 TB, but billed beyond, and the bucket costs about $0.001 a month.
- **A shared secret header instead of signing:** simpler, but the API still runs for every direct call.
- **The browser calling the API directly:** no forwarding, but the bypass stays open and it needs CORS.
- **A custom 403/404 error page instead of the function:** it would turn real API errors into the app's home page.
- **Hash URLs (`/#/history`):** no infrastructure, but a routing change and uglier addresses.
- **Deploying from GitHub Actions now:** pulls M5's OIDC role, model files in CI and public-log questions into M4.
- **Turning the records off instead of hiding the token:** nothing would leak, but I couldn't see which requests were flagged, and I need that before I let it block.
- **Blocking from the first day:** safer against attacks, but the only visit checked so far came from my laptop.
- **Subscribing from the command line** (AWS has a command for it now): the firewall has to exist first, and it's billed on its own until the plan covers it. The console makes both in one step.

## Result

- The app gets an HTTPS address that works on a phone, at $0.
- The API's address answers only CloudFront. Strangers are refused before any code runs.
- Local development forwards `/api/*` through CloudFront as well, so it exercises the same path as production.
- In a production build under the policy, a request to Google's logging address and an injected inline script were both refused. Sign-in, WebAssembly, the fonts and the 3D figure all worked with no violations, and measuring two photos gave the same 1.591 and 1.534 as before.
- The plan is active and covers the distribution and its firewall. Terraform still sees no changes in any stack.
- A check-in saved from my laptop went through the firewall with none of its 8 requests flagged. A request sent on purpose without a browser name was flagged, so the counting works.
- The firewall lives only in the console. Nothing in this repository would bring its settings back, so they're written down in the [runbook](../../infra/README.md#reference-the-free-plan-and-its-firewall).
- A distribution on a pricing plan can't be deleted until the plan is cancelled, so a full `terraform destroy` of the app stack now needs that one manual step first. Cancelling also moves the web ACL the plan attached to [normal pricing](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html), and Terraform doesn't manage it, so it has to be deleted by hand or it will be billed every month.
