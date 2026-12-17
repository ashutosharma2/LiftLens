"""Building stored measurements and scoring a user's history. Pure functions."""

from dataclasses import asdict, dataclass
from statistics import fmean

from score import (
    POSE_TOLERANCE_DEG,
    ScoreResult,
    flagged_result,
    off_pose_result,
    progress_result,
    ratio_result,
    since_previous_result,
)
from validation import CheckIn, PhotoIngredients

# Same plausible range as SHOULDER_EDGE_TO_JOINT_MIN/MAX in frontend/src/measure/maths.ts.
SHOULDER_EDGE_TO_JOINT_MIN = 1.1
SHOULDER_EDGE_TO_JOINT_MAX = 1.8


def shoulder_check(edge_px: float, joint_px: float) -> str:
    ratio = edge_px / joint_px
    if ratio > SHOULDER_EDGE_TO_JOINT_MAX:
        return "too_wide"
    if ratio < SHOULDER_EDGE_TO_JOINT_MIN:
        return "too_narrow"
    return "ok"


def build_card(user_id: str, timestamp: str, checkin: CheckIn) -> dict:
    """The item stored in DynamoDB: one per check-in, holding every photo's ingredients.

    The ratio is the mean of the photos' ratios and the arm angle the mean of their angles (ADR-009).
    A check-in is flagged if any photo's shoulder outline is, so one odd photo can't move a score.
    Ratios and checks are computed here, never trusted from the client.
    """
    photos = checkin.photos
    checks = [shoulder_check(p.shoulder_edge_px, p.shoulder_joint_px) for p in photos]
    return {
        "userId": user_id,
        "timestamp": timestamp,
        "shoulderToWaist": fmean(p.shoulder_edge_px / p.waist_edge_px for p in photos),
        "armAngleDeg": fmean(p.arm_angle_deg for p in photos),
        "shoulderCheck": next((check for check in checks if check != "ok"), "ok"),
        "methodVersion": checkin.method_version,
        "photos": [_stored_photo(p) for p in photos],
    }


def _stored_photo(p: PhotoIngredients) -> dict:
    """One photo's ingredients, plus whichever optional ones the app sent (older versions send none)."""
    stored = {
        "shoulderEdgePx": p.shoulder_edge_px,
        "waistEdgePx": p.waist_edge_px,
        "shoulderJointPx": p.shoulder_joint_px,
        "hipJointPx": p.hip_joint_px,
        "torsoLengthPx": p.torso_length_px,
        "armAngleDeg": p.arm_angle_deg,
    }
    stored.update(p.extras)
    return stored


@dataclass(frozen=True)
class ScoredHistory:
    """A user's history, each card scored only against cards of its own method (ADR-007)."""

    current_method: str | None  # method of the most recent card
    baseline_timestamp: str | None  # baseline of the current method
    baseline_timestamps: frozenset[str]  # every method's baseline
    baseline_arm_angle_deg: float | None  # mean arm angle of the current method's baseline photos (ADR-008, ADR-009, ADR-013); None before method v2
    items: list[tuple[dict, ScoreResult]]  # oldest first


def _by_method(cards: list[dict]) -> dict[str, list[dict]]:
    """Cards grouped by methodVersion, each group oldest first."""
    groups: dict[str, list[dict]] = {}
    for card in sorted(cards, key=lambda card: card["timestamp"]):
        groups.setdefault(card["methodVersion"], []).append(card)
    return groups


def _baselines(cards: list[dict]) -> dict[str, dict | None]:
    """Each method's baseline: its earliest card whose shoulderCheck is ok."""
    return {
        method: next((card for card in group if card["shoulderCheck"] == "ok"), None)
        for method, group in _by_method(cards).items()
    }


def _off_pose_angle(card: dict, baseline: dict | None) -> float | None:
    """The arm angle of the card's photo furthest from the baseline's mean, if beyond POSE_TOLERANCE_DEG; else None.

    Cards and baselines saved without arm angles (method v1) are never off pose.
    """
    if baseline is None or card is baseline or baseline.get("armAngleDeg") is None:
        return None
    reference = baseline["armAngleDeg"]
    angles = [photo["armAngleDeg"] for photo in card.get("photos", []) if photo.get("armAngleDeg") is not None]
    if not angles:
        return None
    furthest = max(angles, key=lambda angle: abs(angle - reference))
    return furthest if abs(furthest - reference) > POSE_TOLERANCE_DEG else None


def score_history(cards: list[dict]) -> ScoredHistory:
    """Score every card against its method's baseline: that method's earliest card whose shoulderCheck is ok.

    Different methods are different rulers, so a score never compares across them. A card with a
    photo whose arms were outside the pose tolerance of the baseline's is kept but not scored (ADR-013).
    """
    ordered = sorted(cards, key=lambda card: card["timestamp"])
    baselines = _baselines(cards)

    items = []
    for card in ordered:
        baseline = baselines[card["methodVersion"]]
        off_pose = _off_pose_angle(card, baseline)
        if card["shoulderCheck"] != "ok":
            result = flagged_result(card["shoulderToWaist"], card["shoulderCheck"])
        elif card is baseline:
            result = ratio_result(card["shoulderToWaist"])
        elif off_pose is not None:
            result = off_pose_result(card["shoulderToWaist"], off_pose, baseline["armAngleDeg"])
        else:
            result = progress_result(card["shoulderToWaist"], baseline["shoulderToWaist"])
        items.append((card, result))

    current_method = ordered[-1]["methodVersion"] if ordered else None
    current_baseline = baselines.get(current_method)
    return ScoredHistory(
        current_method=current_method,
        baseline_timestamp=current_baseline["timestamp"] if current_baseline else None,
        baseline_timestamps=frozenset(card["timestamp"] for card in baselines.values() if card),
        baseline_arm_angle_deg=current_baseline.get("armAngleDeg") if current_baseline else None,
        items=items,
    )


def since_previous(cards: list[dict]) -> dict[str, ScoreResult]:
    """For each ok card after the first of its method, its change since the previous ok card of the same method.

    Flagged cards, for the shoulder outline or the arm angle, are skipped; the first card of a new method has no previous.
    """
    baselines = _baselines(cards)
    changes = {}
    for method, group in _by_method(cards).items():
        ok_cards = [
            card
            for card in group
            if card["shoulderCheck"] == "ok" and _off_pose_angle(card, baselines[method]) is None
        ]
        for previous, current in zip(ok_cards, ok_cards[1:]):
            changes[current["timestamp"]] = since_previous_result(current["shoulderToWaist"], previous["shoulderToWaist"])
    return changes


def public_card(card: dict, is_baseline: bool) -> dict:
    """What the browser sees. Pixel ingredients and the photos list are never returned."""
    return {
        "timestamp": card["timestamp"],
        "shoulderToWaist": card["shoulderToWaist"],
        "shoulderCheck": card["shoulderCheck"],
        "methodVersion": card["methodVersion"],
        "isBaseline": is_baseline,
    }


def score_dict(result: ScoreResult) -> dict:
    return asdict(result)
