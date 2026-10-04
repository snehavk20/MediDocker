"""Trend statistics - is a change REAL, what is YOUR normal, how fast, and where is it heading.

No training and no guessing: every number here comes from published laboratory science.

1. Real change vs noise - Reference Change Value (RCV)
   Every result wobbles a little: the analyzer has measurement error (CVa) and the body
   varies day to day (CVi, "biological variation"). Two results only differ for real
   when the difference is bigger than
        RCV % = 1.96 x sqrt(2) x sqrt(CVa^2 + CVi^2)        (Fraser, 95 % two-sided)
   CVi values: EFLM Biological Variation Database (biologicalvariation.eu), rounded.
   CVa values: typical modern haematology analyzer imprecision.
   Example: hemoglobin CVi 2.7 %, CVa 1.0 % -> RCV ~ 8 %. 13.0 -> 12.2 (-6 %) is noise,
   13.0 -> 11.8 (-9 %) is a real drop.

2. Personal normal ("set point")
   With 3+ earlier results, a person's own usual level is the median of those results and
   their personal range is median +- 1.96 x sqrt(CVa^2 + CVi^2). A value can be inside the
   lab range but clearly below THEIR normal - that is the earliest warning
   (Foy et al., Nature 2025: haematological set points are stable and person-specific).

3. Speed - Theil-Sen slope (median of all pairwise slopes): one odd result can't bend it.

4. Projection - only the VALUE, never a disease, and only when:
   3+ results, a steady trend in one direction, value still inside the lab range and
   moving toward a limit, crossing within 12 months. Given as a date RANGE using the
   spread of the pairwise slopes.
"""

from __future__ import annotations

import math
from datetime import date, timedelta
from statistics import median

# key: (CVi %, CVa %)
BIO_VARIATION = {
    "HGB": (2.7, 1.0), "HCT": (2.8, 1.5), "RBC": (3.2, 1.2), "MCV": (0.8, 0.6), "MCH": (1.0, 0.8),
    "MCHC": (1.1, 1.0), "RDW": (1.9, 1.5), "WBC": (11.1, 2.5), "PLT": (7.3, 3.0), "MPV": (2.5, 2.0),
    "NEUT_abs": (14.1, 3.0), "LYM_abs": (10.4, 3.5), "MONO_abs": (13.0, 8.0), "EOS_abs": (15.0, 10.0),
    "BASO_abs": (12.0, 20.0), "NEUTp": (6.0, 3.0), "LYMp": (9.0, 4.0), "MONOp": (10.0, 8.0),
    "EOSp": (15.0, 10.0), "BASOp": (15.0, 20.0),
}
Z95 = 1.96
MAX_PROJECTION_DAYS = 365


def total_cv(key: str) -> float | None:
    bv = BIO_VARIATION.get(key)
    return math.sqrt(bv[0] ** 2 + bv[1] ** 2) if bv else None


def rcv_pct(key: str) -> float | None:
    cv = total_cv(key)
    return Z95 * math.sqrt(2) * cv if cv else None


def is_real_change(key: str, old: float, new: float) -> bool | None:
    """True/False for keys with published variation, None if unknown."""
    r = rcv_pct(key)
    if r is None or not old:
        return None
    return abs(new - old) / abs(old) * 100 >= r


def personal_normal(key: str, earlier_values: list[float]) -> dict | None:
    """Needs 3+ earlier results (the latest one is NOT included)."""
    cv = total_cv(key)
    if cv is None or len(earlier_values) < 3:
        return None
    sp = median(earlier_values)
    half = Z95 * cv / 100 * abs(sp)
    return {"value": round(sp, 2), "low": round(sp - half, 2), "high": round(sp + half, 2),
            "basedOn": len(earlier_values)}


def theil_sen(days: list[float], values: list[float]) -> dict | None:
    slopes = [(values[j] - values[i]) / (days[j] - days[i])
              for i in range(len(days)) for j in range(i + 1, len(days)) if days[j] != days[i]]
    if not slopes:
        return None
    slopes.sort()
    q = lambda p: slopes[min(len(slopes) - 1, max(0, int(round(p * (len(slopes) - 1)))))]  # noqa: E731
    return {"perDay": median(slopes), "low": q(0.25), "high": q(0.75)}


def project(points: list[dict], ref_low, ref_high, direction: str | None, key: str = "") -> dict | None:
    """points: [{"day", "value", "date"}] oldest -> newest (canonical units)."""
    if len(points) < 3 or direction not in ("increasing", "decreasing"):
        return None
    last = points[-1]
    v = last["value"]
    if ref_low is None or ref_high is None or not (ref_low <= v <= ref_high):
        return None                                   # already outside -> no projection needed
    s = theil_sen([p["day"] for p in points], [p["value"] for p in points])
    if not s or s["perDay"] == 0:
        return None
    falling = direction == "decreasing"
    if (s["perDay"] < 0) != falling:
        return None
    limit = ref_low if falling else ref_high
    fast = s["low"] if falling else s["high"]         # steepest plausible slope
    slow = s["high"] if falling else s["low"]         # gentlest plausible slope
    d_mid = (limit - v) / s["perDay"]
    d_fast = (limit - v) / fast if fast and (fast < 0) == falling else d_mid
    d_slow = (limit - v) / slow if slow and (slow < 0) == falling else None
    if d_mid <= 0 or d_fast > MAX_PROJECTION_DAYS:
        return None
    # measurement noise of the fitted latest level, converted into days
    cv = total_cv(key) or 0.0
    noise_days = Z95 * (cv / 100 * abs(v) / math.sqrt(len(points))) / abs(s["perDay"])
    lo_days = max(30, min(d_fast, d_mid - noise_days))
    hi_days = max(d_slow or 0, d_mid + noise_days)
    start = date.fromisoformat(last["date"])
    earliest = start + timedelta(days=round(lo_days))
    latest = start + timedelta(days=round(hi_days)) if hi_days <= MAX_PROJECTION_DAYS else None
    return {"limit": "lower" if falling else "upper", "limitValue": limit,
            "perYear": round(s["perDay"] * 365, 2),
            "earliest": earliest.isoformat(), "latest": latest.isoformat() if latest else None}


def month_text(iso: str) -> str:
    return date.fromisoformat(iso).strftime("%b %Y")
