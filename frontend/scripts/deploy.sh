#!/usr/bin/env bash
# Builds the app and publishes it to the site bucket behind CloudFront (ADR-010).
# The model file only exists on this machine (dev/, see dev/landmark_test.py),
# which is why deploys run from here for now.
# Usage (from the repo root): AWS_PROFILE=liftlens-deploy frontend/scripts/deploy.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
here="$root/frontend"

if [[ ! -f "$root/dev/pose_landmarker_lite.task" ]]; then
  echo "dev/pose_landmarker_lite.task is missing, so measuring wouldn't work; see dev/landmark_test.py" >&2
  exit 1
fi

bucket="$(terraform -chdir="$root/infra/app" output -raw site_bucket)"
distribution="$(terraform -chdir="$root/infra/app" output -raw distribution_id)"
site_url="$(terraform -chdir="$root/infra/app" output -raw site_url)"

(cd "$here" && npm run build)

# Hashed build files never change, so browsers may keep them for a year.
aws s3 sync "$here/dist/assets" "s3://$bucket/assets" --delete \
  --cache-control "public, max-age=31536000, immutable"
# The model and runtime keep their names between versions, so they're rechecked daily.
aws s3 sync "$here/dist" "s3://$bucket" --delete --exclude "assets/*" --exclude "index.html" \
  --cache-control "public, max-age=86400"
# index.html last, so it never points at files that aren't uploaded yet; rechecked on every load.
aws s3 cp "$here/dist/index.html" "s3://$bucket/index.html" --cache-control "no-cache"

aws cloudfront create-invalidation --distribution-id "$distribution" --paths "/*" \
  --query "Invalidation.Id" --output text >/dev/null
echo "Published to $site_url (the cache clears within a minute or two)"
