"""Validation of the POST /api/measurements body. See docs/api.md."""

import json
from dataclasses import dataclass, field
from math import isfinite

from errors import ApiError
from score import MAX_RATIO, MIN_RATIO

MAX_BODY_BYTES = 2048
MIN_PX = 1
MAX_PX = 10_000
# A check-in averages this many photos, each taken after stepping away and back (ADR-009).
PHOTOS_PER_CHECKIN = 3
PIXEL_FIELDS = ("shoulderEdgePx", "waistEdgePx", "shoulderJointPx", "hipJointPx", "torsoLengthPx")
# Upper arms' angle from straight down: the pose, compared with the baseline's when scoring (ADR-008, ADR-013).
ANGLE_FIELD = "armAngleDeg"
MAX_ANGLE_DEG = 90
PHOTO_FIELDS = (*PIXEL_FIELDS, ANGLE_FIELD)
# Stored so a tested arm-angle correction could score a photo later (ADR-013), each with its allowed range.
# Optional, so photos from older versions of the app still save. Halves run from the torso centre to
# each outer shoulder edge, so one can be 0; the torso's tilt is signed.
OPTIONAL_PHOTO_FIELDS = {
    "leftArmAngleDeg": (0, MAX_ANGLE_DEG),
    "rightArmAngleDeg": (0, MAX_ANGLE_DEG),
    "leftShoulderHalfPx": (0, MAX_PX),
    "rightShoulderHalfPx": (0, MAX_PX),
    "torsoTiltDeg": (-MAX_ANGLE_DEG, MAX_ANGLE_DEG),
}
FIELDS = ("photos", "methodVersion")
# Methods a new measurement may use: only the current one, so an outdated app
# can't add check-ins measured with an old ruler. Stored cards of earlier
# methods stay readable (ADR-007). Same as METHOD_VERSION in frontend/src/measure/maths.ts.
KNOWN_METHOD_VERSIONS = {"2026-10-posemask-v2"}


@dataclass(frozen=True)
class PhotoIngredients:
    shoulder_edge_px: float
    waist_edge_px: float
    shoulder_joint_px: float
    hip_joint_px: float
    torso_length_px: float
    arm_angle_deg: float
    # Whichever OPTIONAL_PHOTO_FIELDS the app sent, by their API names.
    extras: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class CheckIn:
    photos: tuple[PhotoIngredients, ...]
    method_version: str


def _check_fields(obj: dict, fields: tuple[str, ...], prefix: str, optional: tuple[str, ...] = ()) -> None:
    unknown = sorted(set(obj) - set(fields) - set(optional))
    if unknown:
        raise ApiError(400, f"Unknown field: {prefix}{unknown[0]}")
    missing = [name for name in fields if name not in obj]
    if missing:
        raise ApiError(400, f"Missing field: {prefix}{missing[0]}")


def _is_number(value) -> bool:
    return not isinstance(value, bool) and isinstance(value, (int, float)) and isfinite(value)


def _parse_photo(photo, index: int) -> PhotoIngredients:
    prefix = f"photos[{index}]."
    if not isinstance(photo, dict):
        raise ApiError(400, f"photos[{index}] must be an object")
    _check_fields(photo, PHOTO_FIELDS, prefix, tuple(OPTIONAL_PHOTO_FIELDS))

    pixels = {}
    for name in PIXEL_FIELDS:
        value = photo[name]
        if not _is_number(value) or not MIN_PX <= value <= MAX_PX:
            raise ApiError(400, f"{prefix}{name} must be a number between {MIN_PX} and {MAX_PX}")
        pixels[name] = float(value)

    angle = photo[ANGLE_FIELD]
    if not _is_number(angle) or not 0 <= angle <= MAX_ANGLE_DEG:
        raise ApiError(400, f"{prefix}{ANGLE_FIELD} must be a number between 0 and {MAX_ANGLE_DEG}")

    ratio = pixels["shoulderEdgePx"] / pixels["waistEdgePx"]
    if not MIN_RATIO <= ratio <= MAX_RATIO:
        raise ApiError(400, f"{prefix}shoulderEdgePx ÷ waistEdgePx must be between {MIN_RATIO} and {MAX_RATIO}")

    extras = {}
    for name, (low, high) in OPTIONAL_PHOTO_FIELDS.items():
        if name not in photo:
            continue
        value = photo[name]
        if not _is_number(value) or not low <= value <= high:
            raise ApiError(400, f"{prefix}{name} must be a number between {low} and {high}")
        extras[name] = float(value)

    return PhotoIngredients(
        shoulder_edge_px=pixels["shoulderEdgePx"],
        waist_edge_px=pixels["waistEdgePx"],
        shoulder_joint_px=pixels["shoulderJointPx"],
        hip_joint_px=pixels["hipJointPx"],
        torso_length_px=pixels["torsoLengthPx"],
        arm_angle_deg=float(angle),
        extras=extras,
    )


def parse_body(raw: str | None) -> CheckIn:
    if raw is None or raw == "":
        raise ApiError(400, "Body is required")
    if len(raw.encode("utf-8")) > MAX_BODY_BYTES:
        raise ApiError(413, f"Body must be at most {MAX_BODY_BYTES} bytes")

    try:
        body = json.loads(raw)
    except ValueError:
        raise ApiError(400, "Body must be valid JSON")
    if not isinstance(body, dict):
        raise ApiError(400, "Body must be a JSON object")
    _check_fields(body, FIELDS, "")

    photos = body["photos"]
    if not isinstance(photos, list) or len(photos) != PHOTOS_PER_CHECKIN:
        raise ApiError(400, f"photos must be a list of {PHOTOS_PER_CHECKIN} photos")

    version = body["methodVersion"]
    if not isinstance(version, str) or version not in KNOWN_METHOD_VERSIONS:
        raise ApiError(400, "methodVersion is not a known version")

    return CheckIn(photos=tuple(_parse_photo(photo, i) for i, photo in enumerate(photos)), method_version=version)
