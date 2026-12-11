"""Measure a folder of repeat photos the way the app does and print the noise
threshold and pose tolerance they give.

Repeat photos of an unchanged body (one session, re-standing between photos)
should all give the same ratio. For each photo: shrink to 2048 px like the app,
take the pose model's outline, measure the shoulders and the waist at
WAIST_FRACTION, and skip the photos the app would ask to retake (too far, arms
touching the waist). The rest go through dev/noise.py.

Run from the repo root:  dev/.venv/bin/python dev/check_noise.py dev/fixtures/<session folder>
Photos stay in dev/fixtures/, which is gitignored.
"""
import math
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision

from noise import PHOTOS_PER_CHECKIN, pose_tolerance, threshold

# Same values as frontend/src/measure/maths.ts.
WAIST_FRACTION = 0.65
MIN_VISIBILITY = 0.5
MIN_SHOULDER_SHARE = 0.15
TOUCH_HEIGHT_MIN, TOUCH_HEIGHT_MAX = 0.4, 0.9
TOUCH_GAP = 0.1
ARM_JOINTS = {13: "left elbow", 14: "right elbow", 15: "left wrist", 16: "right wrist"}

pose = vision.PoseLandmarker.create_from_options(
    vision.PoseLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path="dev/pose_landmarker_lite.task"), output_segmentation_masks=True
    )
)


def edges(row, cx):
    if not row[cx]:
        return None
    left = cx
    while left > 0 and row[left - 1]:
        left -= 1
    right = cx
    while right < len(row) - 1 and row[right + 1]:
        right += 1
    return left, right


def measure(path: Path):
    """(ratio, arm angle, None) for a photo the app would measure, or (None, None, reason)."""
    bgr = cv2.imread(str(path))
    h, w = bgr.shape[:2]
    s = min(1, 2048 / max(w, h))
    bgr = cv2.resize(bgr, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    h, w = bgr.shape[:2]
    res = pose.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))))
    if not res.pose_landmarks:
        return None, None, "no person"
    L = res.pose_landmarks[0]
    mask = res.segmentation_masks[0].numpy_view().squeeze() >= 0.5
    p = lambda i: (L[i].x * w, L[i].y * h)  # noqa: E731
    sy = (p(11)[1] + p(12)[1]) / 2
    torso = (p(23)[1] + p(24)[1]) / 2 - sy
    cx = int((p(11)[0] + p(12)[0]) / 2)
    shoulders = edges(mask[int(sy)], cx)
    waist = edges(mask[int(sy + WAIST_FRACTION * torso)], cx)
    if not shoulders or not waist:
        return None, None, "no outline"
    shoulder_px = shoulders[1] - shoulders[0]
    if shoulder_px / w < MIN_SHOULDER_SHARE:
        return None, None, "too far"
    middle = (waist[0] + waist[1]) / 2
    for index, name in ARM_JOINTS.items():
        joint = L[index]
        if joint.visibility < MIN_VISIBILITY or not (0 <= joint.x <= 1 and 0 <= joint.y <= 1):
            continue
        if not TOUCH_HEIGHT_MIN <= (joint.y * h - sy) / torso <= TOUCH_HEIGHT_MAX:
            continue
        x = joint.x * w
        if (waist[0] - x if x < middle else x - waist[1]) <= TOUCH_GAP * shoulder_px:
            return None, None, f"arms touching ({name})"
    angle = lambda a, b: abs(math.degrees(math.atan2(p(b)[0] - p(a)[0], p(b)[1] - p(a)[1])))  # noqa: E731
    return shoulder_px / (waist[1] - waist[0]), (angle(11, 13) + angle(12, 14)) / 2, None


def main(folder: str) -> None:
    ratios, angles, retakes = [], [], 0
    for path in sorted(p for p in Path(folder).iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png"}):
        ratio, arm, retake = measure(path)
        if retake:
            retakes += 1
            print(f"{path.name}  retake: {retake}")
            continue
        ratios.append(ratio)
        angles.append(arm)
        print(f"{path.name}  ratio {ratio:.3f}  arms {arm:.1f}°")
    one, checkin = threshold(ratios, per_checkin=1), threshold(ratios)
    pose_ = pose_tolerance(angles)
    print(f"\nmeasured {len(ratios)}, retakes {retakes}")
    print(f"one photo SD:         {one['sd']:.2%}")
    print(f"threshold, 1 photo:   ±{one['threshold']:.1%}")
    print(f"threshold, {PHOTOS_PER_CHECKIN} photos:  ±{checkin['threshold']:.1%}  (NOISE_THRESHOLD {checkin['threshold']:.3f})")
    print(f"arm angle SD:         {pose_['sd']:.2f}°")
    print(f"pose tolerance:       ±{pose_['tolerance']:.1f}°  (POSE_TOLERANCE_DEG)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: dev/.venv/bin/python dev/check_noise.py dev/fixtures/<session folder>")
    main(sys.argv[1])
