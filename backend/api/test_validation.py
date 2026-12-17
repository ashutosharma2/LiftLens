import json

import pytest

from conftest import body_json, checkin, photo
from errors import ApiError
from validation import MAX_BODY_BYTES, PHOTOS_PER_CHECKIN, parse_body


def error_of(raw):
    with pytest.raises(ApiError) as err:
        parse_body(raw)
    return err.value


def test_valid_body_is_parsed():
    parsed = parse_body(body_json())
    assert len(parsed.photos) == PHOTOS_PER_CHECKIN
    assert parsed.photos[0].shoulder_edge_px == 1029.0
    assert parsed.method_version == "2026-10-posemask-v2"


def test_photos_keep_their_own_values():
    parsed = parse_body(json.dumps(checkin(photos=[photo(waistEdgePx=570), photo(waistEdgePx=577), photo(waistEdgePx=590)])))
    assert [p.waist_edge_px for p in parsed.photos] == [570.0, 577.0, 590.0]


def test_body_over_2kb_is_413():
    raw = json.dumps({**checkin(), "pad": "x" * MAX_BODY_BYTES})
    assert error_of(raw).status == 413


@pytest.mark.parametrize("raw", [None, "", "not json", "[1, 2]", "42"])
def test_missing_or_non_object_body_is_400(raw):
    assert error_of(raw).status == 400


@pytest.mark.parametrize("count", [0, 1, 2, 4])
def test_a_check_in_has_exactly_three_photos(count):
    err = error_of(json.dumps(checkin(photos=[photo()] * count)))
    assert (err.status, err.message) == (400, "photos must be a list of 3 photos")


@pytest.mark.parametrize("photos", [{"a": 1}, "photos", None])
def test_photos_must_be_a_list(photos):
    raw = json.dumps({**checkin(), "photos": photos})
    assert error_of(raw).message == "photos must be a list of 3 photos"


def test_photos_are_required():
    raw = json.dumps({"methodVersion": "2026-10-posemask-v2"})
    assert error_of(raw).message == "Missing field: photos"


def test_each_photo_must_be_an_object():
    err = error_of(json.dumps(checkin(photos=[photo(), 42, photo()])))
    assert err.message == "photos[1] must be an object"


def test_missing_field_is_named_with_its_photo():
    err = error_of(json.dumps(checkin(photos=[photo(), photo(), photo(waistEdgePx=None)])))
    assert (err.status, err.message) == (400, "Missing field: photos[2].waistEdgePx")


def test_unknown_field_is_rejected():
    err = error_of(json.dumps({**checkin(), "userId": "someone-else"}))
    assert (err.status, err.message) == (400, "Unknown field: userId")


def test_client_cannot_send_its_own_ratio():
    err = error_of(json.dumps({**checkin(), "shoulderToWaist": 9.9}))
    assert err.message == "Unknown field: shoulderToWaist"
    err = error_of(json.dumps(checkin(photos=[{**photo(), "shoulderToWaist": 9.9}, photo(), photo()])))
    assert err.message == "Unknown field: photos[0].shoulderToWaist"


@pytest.mark.parametrize("bad", [0, 0.5, 10_001, -3, float("inf"), "1029", True])
def test_pixel_values_must_be_numbers_in_range(bad):
    err = error_of(json.dumps(checkin(photos=[photo(), photo(hipJointPx=bad), photo()])))
    assert (err.status, err.message) == (400, "photos[1].hipJointPx must be a number between 1 and 10000")


@pytest.mark.parametrize("version", ["2026-10-posemask-v1", "2026-10-edge-v1", "2020-01-old", "", 1])
def test_method_version_must_be_known(version):
    err = error_of(body_json(methodVersion=version))
    assert err.message == "methodVersion is not a known version"


def test_method_version_is_required():
    assert error_of(body_json(methodVersion=None)).message == "Missing field: methodVersion"


@pytest.mark.parametrize("shoulder,waist", [(500, 1000), (3100, 1000)])
def test_each_photos_ratio_must_be_plausible(shoulder, waist):
    err = error_of(json.dumps(checkin(photos=[photo(), photo(), photo(shoulderEdgePx=shoulder, waistEdgePx=waist)])))
    assert err.status == 400
    assert err.message.startswith("photos[2].")
    assert "between 0.8 and 3.0" in err.message


@pytest.mark.parametrize("angle", [-1, 90.5, True, "20", float("nan")])
def test_arm_angle_must_be_a_plausible_number(angle):
    err = error_of(body_json(armAngleDeg=angle))  # json.dumps writes NaN, which json.loads accepts
    assert err.message == "photos[0].armAngleDeg must be a number between 0 and 90"


def test_arm_angle_is_required():
    err = error_of(body_json(armAngleDeg=None))
    assert err.message == "Missing field: photos[0].armAngleDeg"


OPTIONAL = {"leftArmAngleDeg": 9.5, "rightArmAngleDeg": 11.25, "leftShoulderHalfPx": 520.5, "rightShoulderHalfPx": 0, "torsoTiltDeg": -1.5}


def test_optional_photo_numbers_are_accepted_and_kept():
    parsed = parse_body(json.dumps(checkin(photos=[photo(**OPTIONAL), photo(), photo()])))
    assert parsed.photos[0].extras == {name: float(value) for name, value in OPTIONAL.items()}
    assert parsed.photos[1].extras == {}


@pytest.mark.parametrize(
    "name,bad,limits",
    [
        ("leftArmAngleDeg", 91, "0 and 90"),
        ("rightArmAngleDeg", -0.5, "0 and 90"),
        ("leftShoulderHalfPx", 10_001, "0 and 10000"),
        ("rightShoulderHalfPx", "500", "0 and 10000"),
        ("torsoTiltDeg", -91, "-90 and 90"),
        ("torsoTiltDeg", True, "-90 and 90"),
    ],
)
def test_optional_photo_numbers_must_be_in_range(name, bad, limits):
    err = error_of(json.dumps(checkin(photos=[photo(), photo(**{name: bad}), photo()])))
    assert (err.status, err.message) == (400, f"photos[1].{name} must be a number between {limits}")


def test_a_full_precision_body_with_every_optional_number_fits_the_size_limit():
    # The app sends JavaScript numbers unrounded: up to 17 significant digits each.
    px, angle = 1234.5678901234567, 12.345678901234567
    full = {name: px for name in ("shoulderJointPx", "hipJointPx", "torsoLengthPx", "leftShoulderHalfPx", "rightShoulderHalfPx")}
    full.update({name: angle for name in ("armAngleDeg", "leftArmAngleDeg", "rightArmAngleDeg")})
    full.update(shoulderEdgePx=1029, waistEdgePx=577, torsoTiltDeg=-1.2345678901234567)
    raw = json.dumps(checkin(photos=[photo(**full) for _ in range(PHOTOS_PER_CHECKIN)]))
    assert len(raw.encode("utf-8")) < MAX_BODY_BYTES
    assert len(parse_body(raw).photos) == PHOTOS_PER_CHECKIN
