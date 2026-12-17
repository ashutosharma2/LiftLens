"""Explainable scoring for LiftLens.

V1 scores one number, the shoulder-to-waist ratio (edge to edge, see
docs/adr/004-scale-free-measurements.md), against the user's own first check-in:

- ratio_result: the ratio itself, shown from the first check-in on.
- progress_result: percent change since the first check-in, from the second check-in on.
- since_previous_result: percent change since the previous ok check-in.
- flagged_result: a check-in with a photo that failed the shoulder plausibility check; shown, not scored.
- off_pose_result: a check-in with a photo whose arms were held differently from the baseline's; shown, not scored.

Every result carries its formula, its named inputs and a one-sentence
explanation, so any number shown to a user can be recomputed by hand.
See docs/scoring.md.
"""

from dataclasses import dataclass, field
from math import isfinite

# Changes smaller than this (as a fraction) are treated as measurement noise.
# Calibrated on 2026-12-11 from the app's own readings of 12 repeat photos with
# method 2026-10-posemask-v2, for check-ins that average 3 photos: 2 x the SD
# of the gap between two check-ins, rounded up (ADR-009, docs/scoring.md,
# frontend/calibrate.html).
NOISE_THRESHOLD = 0.062

# How far a photo's arm angle may be from the baseline check-in's mean angle,
# in degrees, for its check-in to be scored. The arm angle moves the ratio about
# 1% per degree, so a check-in with a photo outside this is kept but not scored
# (ADR-008, ADR-013). Calibrated with the noise band, from the same 12 photos.
# Same as POSE_TOLERANCE_DEG in frontend/src/measure/checkin.ts.
POSE_TOLERANCE_DEG = 2.8

# Shoulder-to-waist ratios outside this range are rejected as implausible.
MIN_RATIO = 0.8
MAX_RATIO = 3.0


@dataclass(frozen=True)
class ScoreResult:
    name: str
    value: float
    status: str  # "baseline" | "increased" | "decreased" | "no_clear_change" | "flagged"
    formula: str
    inputs: dict[str, float] = field(default_factory=dict)
    explanation: str = ""


def validate_ratio(ratio: float, label: str = "shoulder_to_waist") -> float:
    if isinstance(ratio, bool) or not isinstance(ratio, (int, float)) or not isfinite(ratio):
        raise ValueError(f"{label} must be a finite number, got {ratio!r}")
    if not MIN_RATIO <= ratio <= MAX_RATIO:
        raise ValueError(f"{label} {ratio} is outside the plausible range {MIN_RATIO}–{MAX_RATIO}")
    return float(ratio)


def ratio_result(shoulder_to_waist: float) -> ScoreResult:
    ratio = validate_ratio(shoulder_to_waist)
    return ScoreResult(
        name="shoulder_to_waist",
        value=ratio,
        status="baseline",
        formula="shoulder_width / waist_width (both edge to edge)",
        inputs={"shoulder_to_waist": ratio},
        explanation=f"Your shoulders are {ratio:.2f}× as wide as your waist.",
    )


def flagged_result(shoulder_to_waist: float, shoulder_check: str) -> ScoreResult:
    """A measurement whose shoulder outline looked implausible: shown, not scored."""
    ratio = validate_ratio(shoulder_to_waist)
    return ScoreResult(
        name="shoulder_to_waist",
        value=ratio,
        status="flagged",
        formula="not scored: shoulder outline failed the plausibility check",
        inputs={"shoulder_to_waist": ratio},
        explanation=(
            "This check-in was flagged (your arms may be in the shoulder outline), "
            "so it isn't used for progress."
            if shoulder_check == "too_wide"
            else "This check-in was flagged (the shoulder outline looks too narrow), "
            "so it isn't used for progress."
        ),
    )


def off_pose_result(shoulder_to_waist: float, arm_angle_deg: float, baseline_arm_angle_deg: float) -> ScoreResult:
    """A measurement with a photo's arms outside POSE_TOLERANCE_DEG of the baseline's: shown, not scored.

    arm_angle_deg is the photo furthest from the baseline. The photos' angles are
    stored, so a tested arm-angle correction could score it later.
    """
    ratio = validate_ratio(shoulder_to_waist)
    gap = abs(arm_angle_deg - baseline_arm_angle_deg)
    return ScoreResult(
        name="shoulder_to_waist",
        value=ratio,
        status="flagged",
        formula=f"not scored: a photo's arm angle is more than {format_degrees(POSE_TOLERANCE_DEG)} from the baseline's",
        inputs={
            "shoulder_to_waist": ratio,
            "arm_angle_deg": arm_angle_deg,
            "baseline_arm_angle_deg": baseline_arm_angle_deg,
            "pose_tolerance_deg": POSE_TOLERANCE_DEG,
        },
        explanation=(
            f"This check-in was flagged (in one photo your arms were at {format_degrees(arm_angle_deg)}, "
            f"{format_degrees(gap)} from your baseline's {format_degrees(baseline_arm_angle_deg)}), "
            "so it isn't used for progress."
        ),
    )


def format_degrees(angle: float) -> str:
    """An angle with one decimal, as the app shows it: 10.3 -> "10.3°", 10.0 -> "10°"."""
    return f"{angle:.1f}".removesuffix(".0") + "°"


def format_percent(fraction: float) -> str:
    """A fraction as a percent with up to one decimal: 0.02 -> "2%", 0.025 -> "2.5%"."""
    return f"{fraction * 100:.1f}".removesuffix(".0") + "%"


def _change_result(current: float, reference: float, reference_label: str, since: str, name: str) -> ScoreResult:
    """Percent change from a reference ratio, with the noise rule. Shared by every change score."""
    current = validate_ratio(current, "current")
    reference = validate_ratio(reference, reference_label)

    change = (current - reference) / reference
    percent = change * 100
    numbers = f"({reference:.2f} → {current:.2f})"

    # round() first so float fuzz (1.051 - 1.0 = 0.05099999...) doesn't turn a change of exactly the threshold into noise
    if round(abs(change), 9) < NOISE_THRESHOLD:
        status = "no_clear_change"
        explanation = (
            f"Your shoulder-to-waist ratio changed {percent:+.1f}% since {since} {numbers}, "
            f"within the ±{format_percent(NOISE_THRESHOLD)} measurement noise, so there's no clear change yet."
        )
    elif change > 0:
        status = "increased"
        explanation = f"Your shoulder-to-waist ratio rose {percent:.1f}% since {since} {numbers}."
    else:
        status = "decreased"
        explanation = f"Your shoulder-to-waist ratio fell {abs(percent):.1f}% since {since} {numbers}."

    return ScoreResult(
        name=name,
        value=percent,
        status=status,
        formula=f"(current - {reference_label}) / {reference_label} × 100",
        inputs={"current": current, reference_label: reference, "noise_threshold": NOISE_THRESHOLD},
        explanation=explanation,
    )


def progress_result(current: float, baseline: float) -> ScoreResult:
    """Change since the user's first ok check-in (the baseline)."""
    return _change_result(current, baseline, "baseline", "your first check-in", "shoulder_to_waist_change_percent")


def since_previous_result(current: float, previous: float) -> ScoreResult:
    """Change since the user's previous ok check-in."""
    return _change_result(
        current, previous, "previous", "your previous check-in", "shoulder_to_waist_change_since_previous_percent"
    )
