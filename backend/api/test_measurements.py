import pytest

from measurements import build_card, public_card, score_history, shoulder_check, since_previous
from validation import CheckIn, PhotoIngredients


def photo(shoulder=1029.0, waist=577.0, joint=690.0, angle=20.5):
    return PhotoIngredients(shoulder, waist, joint, 364.0, 905.0, angle)


def ing(*photos):
    return CheckIn(photos or (photo(), photo(), photo()), "2026-10-posemask-v2")


def card(ts, ratio, check="ok", method="v1"):
    return {"timestamp": ts, "shoulderToWaist": ratio, "shoulderCheck": check, "methodVersion": method}


def posed(ts, ratio, angles, check="ok"):
    """A method v2 card with each photo's arm angle, as stored."""
    return {
        **card(ts, ratio, check, method="v2"),
        "armAngleDeg": sum(angles) / len(angles),
        "photos": [{"armAngleDeg": angle} for angle in angles],
    }


def test_server_computes_ratio_and_check():
    c = build_card("user-1", "2026-10-10T09:30:00.000Z", ing())
    assert c["shoulderToWaist"] == pytest.approx(1029 / 577)
    assert c["shoulderCheck"] == "ok"  # 1029 / 690 = 1.49
    assert c["userId"] == "user-1"


def test_check_in_ratio_is_the_mean_of_its_photos_ratios():
    c = build_card("user-1", "t1", ing(photo(waist=600), photo(waist=577), photo(waist=560)))
    assert c["shoulderToWaist"] == pytest.approx((1029 / 600 + 1029 / 577 + 1029 / 560) / 3)


def test_check_in_arm_angle_is_the_mean_of_its_photos():
    c = build_card("user-1", "t1", ing(photo(angle=9.0), photo(angle=10.0), photo(angle=11.5)))
    assert c["armAngleDeg"] == pytest.approx(10.1666, abs=1e-3)


def test_every_photos_ingredients_are_stored():
    c = build_card("user-1", "t1", ing(photo(waist=600), photo(waist=577), photo(waist=560)))
    assert [p["waistEdgePx"] for p in c["photos"]] == [600, 577, 560]
    assert set(c["photos"][0]) == {"shoulderEdgePx", "waistEdgePx", "shoulderJointPx", "hipJointPx", "torsoLengthPx", "armAngleDeg"}


def test_optional_photo_numbers_are_stored_when_sent():
    extras = {"leftArmAngleDeg": 9.5, "rightArmAngleDeg": 11.0, "leftShoulderHalfPx": 520.0, "rightShoulderHalfPx": 509.0, "torsoTiltDeg": -1.2}
    sent = PhotoIngredients(1029.0, 577.0, 690.0, 364.0, 905.0, 10.25, extras)
    c = build_card("user-1", "t1", ing(sent, photo(), photo()))
    assert {k: c["photos"][0][k] for k in extras} == extras
    assert "leftArmAngleDeg" not in c["photos"][1]


@pytest.mark.parametrize("joint,expected", [(500, "too_wide"), (1000, "too_narrow")])
def test_one_flagged_photo_flags_the_whole_check_in(joint, expected):
    c = build_card("user-1", "t1", ing(photo(), photo(joint=joint), photo()))
    assert c["shoulderCheck"] == expected


@pytest.mark.parametrize("edge,joint,expected", [(1029, 690, "ok"), (1400, 690, "too_wide"), (700, 690, "too_narrow")])
def test_shoulder_check(edge, joint, expected):
    assert shoulder_check(edge, joint) == expected


def test_empty_history_has_no_baseline():
    history = score_history([])
    assert (history.current_method, history.baseline_timestamp, history.items) == (None, None, [])


def test_first_ok_card_is_the_baseline_and_later_cards_are_scored_against_it():
    history = score_history([card("2026-09-08", 1.82), card("2026-09-01", 1.70)])
    assert history.baseline_timestamp == "2026-09-01"
    statuses = [(c["timestamp"], r.status) for c, r in history.items]
    assert statuses == [("2026-09-01", "baseline"), ("2026-09-08", "increased")]


def test_flagged_cards_are_kept_but_never_the_baseline():
    history = score_history(
        [card("2026-09-01", 2.1, "too_wide"), card("2026-09-08", 1.70), card("2026-09-15", 1.71)]
    )
    assert history.baseline_timestamp == "2026-09-08"
    assert [r.status for _, r in history.items] == ["flagged", "baseline", "no_clear_change"]


def test_only_flagged_cards_means_no_baseline():
    history = score_history([card("2026-09-01", 2.1, "too_wide")])
    assert history.baseline_timestamp is None
    assert history.items[0][1].status == "flagged"


def test_each_method_has_its_own_baseline_and_scores_never_cross_methods():
    history = score_history(
        [card("2026-09-01", 1.70, method="v1"), card("2026-09-08", 1.78, method="v1"), card("2026-10-15", 1.75, method="v2")]
    )
    assert history.current_method == "v2"
    assert history.baseline_timestamp == "2026-10-15"
    assert history.baseline_timestamps == {"2026-09-01", "2026-10-15"}
    results = {c["timestamp"]: r for c, r in history.items}
    assert results["2026-09-08"].inputs["baseline"] == 1.70  # still scored within v1
    assert results["2026-10-15"].status == "baseline"  # not compared with any v1 card


def test_current_method_is_the_latest_cards_even_before_it_has_a_baseline():
    history = score_history([card("2026-09-01", 1.70, method="v1"), card("2026-10-15", 2.1, "too_wide", method="v2")])
    assert history.current_method == "v2"
    assert history.baseline_timestamp is None
    assert history.baseline_timestamps == {"2026-09-01"}


def test_public_card_never_includes_pixels():
    full = build_card("user-1", "t1", ing())
    shown = public_card(full, is_baseline=True)
    assert not any(key.endswith("Px") for key in shown)
    assert "photos" not in shown
    assert "userId" not in shown
    assert shown["isBaseline"] is True


def test_since_previous_pairs_consecutive_ok_cards_and_skips_flagged():
    changes = since_previous(
        [card("2026-09-01", 1.70), card("2026-09-08", 2.1, "too_wide"), card("2026-09-15", 1.78)]
    )
    assert list(changes) == ["2026-09-15"]  # the baseline has no previous; the flagged card is skipped
    assert changes["2026-09-15"].inputs["previous"] == 1.70
    assert "since your previous check-in" in changes["2026-09-15"].explanation


def test_since_previous_never_compares_across_methods():
    changes = since_previous(
        [card("2026-09-01", 1.70, method="v1"), card("2026-09-08", 1.78, method="v1"), card("2026-10-15", 1.75, method="v2")]
    )
    assert list(changes) == ["2026-09-08"]  # the first v2 card has no previous of its own method


def test_baseline_arm_angle_comes_from_the_current_methods_baseline():
    old = card("2026-10-15", 1.80, method="v1")  # stored before arm angles existed
    first = {**card("2026-10-17", 1.90, method="v2"), "armAngleDeg": 21.0}
    later = {**card("2026-10-24", 1.91, method="v2"), "armAngleDeg": 23.0}
    assert score_history([old]).baseline_arm_angle_deg is None
    assert score_history([old, first, later]).baseline_arm_angle_deg == 21.0


def test_a_photo_off_the_baselines_arm_angle_keeps_the_check_in_but_never_scores_it():
    baseline = posed("2026-12-01", 1.60, [10.0, 10.3, 10.6])  # mean 10.3
    close = posed("2026-12-08", 1.62, [9.0, 12.75, 10.0])
    off = posed("2026-12-15", 1.71, [10.5, 14.5, 9.0])
    results = {c["timestamp"]: r for c, r in score_history([baseline, close, off]).items}
    assert results["2026-12-08"].status == "no_clear_change"
    assert results["2026-12-15"].status == "flagged"
    assert results["2026-12-15"].inputs["arm_angle_deg"] == 14.5  # the photo furthest from the baseline
    assert results["2026-12-15"].inputs["baseline_arm_angle_deg"] == pytest.approx(10.3)


def test_the_baseline_is_never_off_its_own_pose_and_stays_the_baseline():
    baseline = posed("2026-12-01", 1.60, [6.0, 10.0, 14.0])
    later = posed("2026-12-08", 1.75, [11.0, 9.0, 10.0])
    history = score_history([later, baseline])
    assert history.baseline_timestamp == "2026-12-01"
    assert [r.status for _, r in history.items] == ["baseline", "increased"]


def test_a_doubtful_shoulder_outline_keeps_its_own_explanation_when_also_off_pose():
    baseline = posed("2026-12-01", 1.60, [10.0, 10.0, 10.0])
    both = posed("2026-12-08", 2.10, [20.0, 20.0, 20.0], check="too_wide")
    result = dict((c["timestamp"], r) for c, r in score_history([baseline, both]).items)["2026-12-08"]
    assert result.status == "flagged"
    assert "shoulder outline" in result.explanation


def test_since_previous_skips_check_ins_off_the_baselines_pose():
    changes = since_previous(
        [
            posed("2026-12-01", 1.60, [10.0, 10.0, 10.0]),
            posed("2026-12-08", 1.90, [15.0, 15.0, 15.0]),
            posed("2026-12-15", 1.64, [10.5, 9.5, 10.0]),
        ]
    )
    assert list(changes) == ["2026-12-15"]
    assert changes["2026-12-15"].inputs["previous"] == 1.60
