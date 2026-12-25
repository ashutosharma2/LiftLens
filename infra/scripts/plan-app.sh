#!/usr/bin/env bash
# Plans the app stack on GitHub (ADR-018). The log is public, so it only names
# what would change. The plan itself, the API package it needs and Terraform's
# full output go to the private state bucket.
# Needs STATE_BUCKET, AWS credentials, and a package built by backend/api/build.sh.
set -euo pipefail

: "${STATE_BUCKET:?is not set}" "${GITHUB_RUN_ID:?}" "${GITHUB_RUN_ATTEMPT:?}"
: "${GITHUB_OUTPUT:?}" "${GITHUB_STEP_SUMMARY:?}"
cd "$(dirname "$0")/../.."
app="infra/app"
name="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
work="$(mktemp -d)"

save() { aws s3 cp --only-show-errors "$1" "s3://$STATE_BUCKET/plans/$name/$(basename "$1")"; }
fingerprint() { shasum -a 256 "$1" | cut -d' ' -f1; }
say() { tee -a "$GITHUB_STEP_SUMMARY"; }

# -lock=false: a plan writes no state, so its role has no access to the lock
# file. If the state changes after this, Terraform refuses to apply the plan.
status=0
{
  terraform -chdir="$app" init -input=false -no-color -backend-config="bucket=$STATE_BUCKET" &&
    terraform -chdir="$app" plan -input=false -no-color -lock=false -detailed-exitcode -out="$work/app.tfplan"
} >"$work/plan.log" 2>&1 || status=$?

if [[ $status -eq 0 ]]; then
  echo "changes=false" >>"$GITHUB_OUTPUT"
  echo "No changes: AWS already matches main." | say
  exit 0
fi

save "$work/plan.log"
if [[ $status -ne 2 ]]; then
  echo "Terraform couldn't make a plan. To see why: \`infra/scripts/show-plan.sh $name\`" | say
  exit 1
fi

# The saved plan only points at the package, so the two travel together.
cp "$app/.terraform/build/api.zip" "$work/api.zip"
save "$work/app.tfplan"
save "$work/api.zip"

terraform -chdir="$app" show -json "$work/app.tfplan" >"$work/plan.json" 2>>"$work/plan.log"
verdict=0
python3 infra/scripts/plan_summary.py <"$work/plan.json" >"$work/summary.md" || verdict=$?
say <"$work/summary.md"
{
  echo
  echo "The full plan, on the laptop: \`infra/scripts/show-plan.sh $name\`"
  echo
  echo "Its fingerprint: \`$(fingerprint "$work/app.tfplan")\`"
} | say
if [[ $verdict -ne 0 ]]; then
  exit 1
fi

{
  echo "changes=true"
  echo "plan_name=$name"
  echo "plan_sha256=$(fingerprint "$work/app.tfplan")"
  echo "package_sha256=$(fingerprint "$work/api.zip")"
} >>"$GITHUB_OUTPUT"
