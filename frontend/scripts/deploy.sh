#!/usr/bin/env bash
# Builds the app and publishes it to the site bucket behind CloudFront (ADR-010).
# GitHub does this after each merge that changes the site (ADR-016); this is the
# same thing by hand, for when GitHub can't.
# Usage (from the repo root): AWS_PROFILE=liftlens-deploy frontend/scripts/deploy.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
here="$root/frontend"

"$here/scripts/fetch-model.sh"

SITE_BUCKET="$(terraform -chdir="$root/infra/app" output -raw site_bucket)"
DISTRIBUTION_ID="$(terraform -chdir="$root/infra/app" output -raw distribution_id)"
site_url="$(terraform -chdir="$root/infra/app" output -raw site_url)"
export SITE_BUCKET DISTRIBUTION_ID

(cd "$here" && npm run build)
"$here/scripts/publish.sh"

echo "Published to $site_url (the cache clears within a minute or two)"
