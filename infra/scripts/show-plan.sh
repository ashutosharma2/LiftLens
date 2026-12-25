#!/usr/bin/env bash
# Shows the full plan of a GitHub run, to read before approving it (ADR-018).
# GitHub's page gives the run's name and the plan's fingerprint.
# Usage, from the laptop: AWS_PROFILE=liftlens-deploy infra/scripts/show-plan.sh <run>
set -euo pipefail

name="${1:?usage: infra/scripts/show-plan.sh <run>, for example 51804329840-1}"
cd "$(dirname "$0")/../.."
app="infra/app"
bucket="$(sed -nE 's/^bucket *= *"([^"]+)"$/\1/p' "$app/backend.hcl")"
: "${bucket:?infra/app/backend.hcl has no bucket in it; see infra/README.md}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

aws s3 cp --only-show-errors --recursive "s3://$bucket/plans/$name/" "$work/" --exclude "*.zip"
if [[ -z "$(ls -A "$work")" ]]; then
  echo "Nothing saved for $name. Plans are deleted after 7 days." >&2
  exit 1
fi

if [[ -f "$work/apply.log" ]]; then
  cat "$work/apply.log"
elif [[ -f "$work/app.tfplan" ]]; then
  terraform -chdir="$app" show "$work/app.tfplan"
  echo
  echo "Fingerprint, the same as on GitHub's page if this is the plan you're approving:"
  shasum -a 256 "$work/app.tfplan" | cut -d' ' -f1
else
  cat "$work/plan.log"
fi
