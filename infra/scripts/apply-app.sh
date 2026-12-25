#!/usr/bin/env bash
# Applies the plan I approved for the app stack, and only that plan (ADR-018).
# Terraform's full output goes to the private state bucket, because its errors
# name the account and the log is public.
# Needs STATE_BUCKET, PLAN_NAME, PLAN_SHA256, PACKAGE_SHA256 and AWS credentials.
set -euo pipefail

: "${STATE_BUCKET:?is not set}" "${PLAN_NAME:?is not set}"
: "${PLAN_SHA256:?is not set}" "${PACKAGE_SHA256:?is not set}"
cd "$(dirname "$0")/../.."
app="infra/app"
plans="s3://$STATE_BUCKET/plans/$PLAN_NAME"
work="$(mktemp -d)"

stop() {
  echo "$1" >&2
  exit 1
}
matches() { echo "$1  $2" | shasum -a 256 --check --status; }

for file in app.tfplan api.zip; do
  aws s3 cp --only-show-errors "$plans/$file" "$work/$file" ||
    stop "The saved plan isn't there; plans are deleted after 7 days. Re-run all jobs for a new one."
done
matches "$PLAN_SHA256" "$work/app.tfplan" || stop "This isn't the plan that was approved; nothing was applied."
matches "$PACKAGE_SHA256" "$work/api.zip" || stop "This isn't the API package that was planned; nothing was applied."

# The kill switch may have fired while the plan was waiting for me. Updating the
# distribution now would switch the site back on, so look right before applying.
copies="$(aws lambda get-function --function-name liftlens-api \
  --query Concurrency.ReservedConcurrentExecutions --output text)" || stop "Couldn't check the kill switch; nothing was applied."
if [[ "$copies" == "0" ]]; then
  stop "The kill switch is on; nothing was applied. See \"Restoring after the kill switch\" in infra/README.md."
fi

status=0
{
  terraform -chdir="$app" init -input=false -no-color -backend-config="bucket=$STATE_BUCKET" &&
    mkdir -p "$app/.terraform/build" && cp "$work/api.zip" "$app/.terraform/build/api.zip" &&
    terraform -chdir="$app" apply -input=false -no-color "$work/app.tfplan"
} >"$work/apply.log" 2>&1 || status=$?

saved=0
aws s3 cp --only-show-errors "$work/apply.log" "$plans/apply.log" || saved=$?
# Terraform leaves this file behind when it changed something but couldn't record it.
if [[ -f "$app/errored.tfstate" ]]; then
  aws s3 cp --only-show-errors "$app/errored.tfstate" "$plans/errored.tfstate" ||
    stop "AWS changed but the state couldn't be saved anywhere. Compare AWS with a new plan on the laptop before anything else."
  stop "AWS changed but the state couldn't be recorded. Don't re-run; see \"errored.tfstate\" in infra/README.md."
fi

if [[ $status -ne 0 ]]; then
  if grep -q "Saved plan is stale" "$work/apply.log"; then
    stop "The state changed after this plan was made, so nothing was applied. Re-run all jobs for a new plan."
  fi
  stop "The apply failed, maybe halfway. To see why: infra/scripts/show-plan.sh $PLAN_NAME"
fi
grep '^Apply complete!' "$work/apply.log"
[[ $saved -eq 0 ]] || stop "The change was applied, but its full output couldn't be saved."

# New code can be uploaded fine and still not start. Without a sign-in, a
# working API answers 401 and the site 200.
site="$(terraform -chdir="$app" output -raw site_url 2>/dev/null)" || stop "Applied, but couldn't look up the site to check it."
answer() { curl --silent --output /dev/null --write-out '%{http_code}' --max-time 20 "$site$1" || true; }
for attempt in 1 2 3 4; do
  api="$(answer /api/measurements)"
  page="$(answer /)"
  if [[ "$api" == "401" && "$page" == "200" ]]; then
    echo "Checked: the site and the API answer as they should."
    exit 0
  fi
  [[ $attempt -eq 4 ]] || sleep "${RETRY_SECONDS:-10}"
done
stop "Applied, but the app doesn't answer as it should: the API said $api (expected 401) and the site $page (expected 200)."
