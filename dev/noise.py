"""Turn repeat shoulder-to-waist ratios into a noise threshold.

Take repeat front photos of an unchanged body in one session (walk away,
re-stand and re-prop the phone between each). The calibration page
(localhost:5173/calibrate.html, under `npm run dev`) measures them with the
app's own code and prints the same numbers. To work from readings instead,
read each ratio from the local app to 3 decimals and run from the repo root:

    python3 dev/noise.py 1.783 1.771 1.790 ...

The rule (see docs/scoring.md):
- wobble of one photo = sample standard deviation, as a fraction of the average
- a check-in averages PHOTOS_PER_CHECKIN photos, so its wobble is sqrt(N) times smaller
- a change compares two check-ins, so its wobble is sqrt(2) times larger
- threshold = 2 x that, rounded up to the nearest 0.1%

The pose tolerance uses the same recipe on the photos' arm angles, in degrees:
2 x the gap SD between two photos, rounded up to the nearest 0.1°.
"""

import math
import statistics
import sys

MARGIN = 2  # how many gap wobbles a change must exceed
RECOMMENDED_PHOTOS = 10
# Same as PHOTOS_PER_CHECKIN in backend/api/validation.py.
PHOTOS_PER_CHECKIN = 3


def _round_up(value: float, step: float) -> float:
    # round() first so float fuzz (0.0250000001) doesn't round up a whole step
    return math.ceil(round(value / step, 6)) * step


def threshold(ratios: list[float], per_checkin: int = PHOTOS_PER_CHECKIN) -> dict[str, float]:
    if len(ratios) < 2:
        raise ValueError("need at least 2 ratios")
    mean = statistics.fmean(ratios)
    sd = statistics.stdev(ratios) / mean  # divides by n - 1
    checkin_sd = sd / math.sqrt(per_checkin)
    gap_sd = checkin_sd * math.sqrt(2)
    raw = MARGIN * gap_sd
    rounded_up = round(_round_up(raw, 0.001), 3)
    return {"mean": mean, "sd": sd, "checkin_sd": checkin_sd, "gap_sd": gap_sd, "raw": raw, "threshold": rounded_up}


def pose_tolerance(angles: list[float]) -> dict[str, float]:
    if len(angles) < 2:
        raise ValueError("need at least 2 angles")
    sd = statistics.stdev(angles)
    raw = MARGIN * sd * math.sqrt(2)
    return {"sd": sd, "raw": raw, "tolerance": round(_round_up(raw, 0.1), 1)}


def main(args: list[str]) -> None:
    ratios = [float(a) for a in args]
    r = threshold(ratios)
    print(f"photos:           {len(ratios)}")
    print(f"range:            {min(ratios):.3f} – {max(ratios):.3f}")
    print(f"average:          {r['mean']:.4f}")
    print(f"one photo SD:     {r['sd']:.2%}")
    print(f"check-in SD (÷√{PHOTOS_PER_CHECKIN}): {r['checkin_sd']:.2%}")
    print(f"gap SD (x1.41):   {r['gap_sd']:.2%}")
    print(f"2 x gap SD:       {r['raw']:.2%}")
    print(f"NOISE_THRESHOLD:  {r['threshold']:.3f}  (±{r['threshold']:.1%})")
    if len(ratios) < RECOMMENDED_PHOTOS:
        print(f"note: fewer than {RECOMMENDED_PHOTOS} photos; the SD estimate is rough")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit("usage: python3 dev/noise.py RATIO RATIO [RATIO ...]")
    main(sys.argv[1:])
