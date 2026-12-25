#!/usr/bin/env bash
# Puts MediaPipe's pose model in dev/ and checks its fingerprint. The model
# isn't kept in the repo, and another model would measure differently, so
# anything but this exact file is refused.
# Usage: frontend/scripts/fetch-model.sh   (downloads 5.8 MB, only if it's missing)
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
model="$root/dev/pose_landmarker_lite.task"
url="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"
sha256="59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"

matches() { echo "$sha256  $1" | shasum -a 256 --check --status; }

if [[ ! -f "$model" ]]; then
  echo "Downloading the pose model"
  curl --fail --silent --show-error --location --retry 3 --output "$model.part" "$url"
  if ! matches "$model.part"; then
    rm -f "$model.part"
    echo "The downloaded pose model isn't the one LiftLens was calibrated with; nothing was saved" >&2
    exit 1
  fi
  mv "$model.part" "$model"
fi

if ! matches "$model"; then
  echo "$model isn't the pose model LiftLens was calibrated with; delete it and run this again" >&2
  exit 1
fi
echo "Pose model is in place"
