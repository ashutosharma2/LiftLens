#!/usr/bin/env bash
# Uploads an already built site (frontend/dist) and clears CloudFront's cache.
# deploy.sh runs it on a laptop and .github/workflows/deploy-site.yml on GitHub,
# so both publish the same way (ADR-016).
# Needs SITE_BUCKET, DISTRIBUTION_ID and AWS credentials in the environment.
set -euo pipefail

: "${SITE_BUCKET:?is not set}" "${DISTRIBUTION_ID:?is not set}"
dist="$(cd "$(dirname "$0")/.." && pwd)/dist"

# Old files get deleted below, so never start from an incomplete build.
for file in index.html models/pose_landmarker_lite.task; do
  if [[ ! -f "$dist/$file" ]]; then
    echo "dist/$file is missing; nothing was uploaded" >&2
    exit 1
  fi
done
if ! grep -rqE --include='*.js' 'ap-south-1_[A-Za-z0-9]{9}' "$dist/assets"; then
  echo "This build has no user pool in it, so nobody could sign in; nothing was uploaded" >&2
  exit 1
fi

# Hashed build files never change, so browsers may keep them for a year.
upload_assets() {
  aws s3 sync "$dist/assets" "s3://$SITE_BUCKET/assets" "$@" \
    --cache-control "public, max-age=31536000, immutable"
}
# The model and runtime keep their names between versions, so they're rechecked daily.
upload_rest() {
  aws s3 sync "$dist" "s3://$SITE_BUCKET" "$@" --exclude "assets/*" --exclude "index.html" \
    --cache-control "public, max-age=86400"
}

upload_assets
upload_rest
# index.html after them, so it never points at files that aren't there yet; rechecked on every load.
aws s3 cp "$dist/index.html" "s3://$SITE_BUCKET/index.html" --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" \
  --query "Invalidation.Id" --output text >/dev/null

# Old files go last, so a run that stops halfway leaves a site that works.
upload_assets --delete
upload_rest --delete
