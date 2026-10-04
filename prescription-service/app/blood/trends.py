"""Historical trend analysis across a patient's CBC reports.

Input: reports already converted by structured.build_structured (canonical units,
status vs the applicable reference range, validation flags).

Only values that passed validation (or were confirmed by the user) enter a time
series, and values are only compared when parameter key AND canonical unit match
(e.g. eosinophil % is never compared with absolute eosinophil counts).

Trend types (per parameter):
  persistent_abnormal, gradual_increase, gradual_decrease, stable_abnormal,
  fluctuating, sudden_change, became_abnormal (normal -> abnormal),
  improved (abnormal -> normal), stable
"""

from __future__ import annotations

from datetime import date, datetime

from app.blood.setpoint import is_real_change, personal_normal, project, rcv_pct
from app.blood.structured import DISPLAY_NAMES
from app.blood.units import pretty_unit

MAX_HISTORY_DAYS = 3 * 365      # older reports are not used for trends
LONG_GAP_DAYS = 365             # consecutive reports further apart than this are noted

PLAIN = {"HGB": "hemoglobin", "HCT": "hematocrit", "RBC": "red cell count", "MCV": "red cell size (MCV)",
         "MCH": "hemoglobin per red cell (MCH)", "MCHC": "MCHC", "RDW": "red cell size variation (RDW)",
         "WBC": "white cell count", "PLT": "platelet count", "MPV": "platelet size (MPV)",
         "NEUTp": "neutrophil %", "LYMp": "lymphocyte %", "MONOp": "monocyte %", "EOSp": "eosinophil %",
         "BASOp": "basophil %", "NEUT_abs": "neutrophil count", "LYM_abs": "lymphocyte count",
         "MONO_abs": "monocyte count", "EOS_abs": "eosinophil count", "BASO_abs": "basophil count"}


def parse_date(d) -> date | None:
    if d is None or d == "":
        return None
    if isinstance(d, datetime):
        return d.date()
    if isinstance(d, date):
        return d
    s = str(d)[:10]
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def _fmt(v) -> str:
    if v is None:
        return ""
    t = f"{v:.2f}".rstrip("0").rstrip(".")
    return t or "0"


def duration_text(days: int) -> str:
    if days < 14:
        return f"{days} days"
    if days < 60:
        return f"about {round(days / 7)} weeks"
    months = round(days / 30.4)
    if months < 24:
        return f"about {months} months"
    return f"about {round(days / 365, 1):g} years"


def _significant(delta: float, lo, hi, base: float, key: str | None = None) -> bool:
    """Is a change real? Uses the published Reference Change Value (setpoint.py) when the
    parameter has known biological variation; otherwise 15% of the range width / 5% of the value."""
    r = rcv_pct(key) if key else None
    if r is not None and base:
        return abs(delta) >= r / 100 * abs(base)
    if lo is not None and hi is not None and hi > lo:
        return abs(delta) >= 0.15 * (hi - lo)
    return abs(delta) >= 0.05 * max(abs(base), 1e-9)


def _slope_per_day(points) -> float:
    xs = [p["day"] for p in points]
    ys = [p["value"] for p in points]
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    den = sum((x - mx) ** 2 for x in xs)
    if den == 0:
        return 0.0
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den


def build_series(reports: list[dict]) -> tuple[dict[str, list[dict]], list[dict], list[dict]]:
    """reports: [{reportId, reportDate, results:[structured]}] (any order).

    Returns (series_by_key, used_reports, excluded_values)."""
    dated = []
    for rep in reports:
        d = parse_date(rep.get("reportDate"))
        if d is not None:
            dated.append((d, rep))
    dated.sort(key=lambda t: t[0])
    if not dated:
        return {}, [], []
    latest = dated[-1][0]
    dated = [(d, r) for d, r in dated if (latest - d).days <= MAX_HISTORY_DAYS]
    first = dated[0][0]

    series: dict[str, list[dict]] = {}
    excluded: list[dict] = []
    used = []
    for d, rep in dated:
        used.append({"reportId": rep.get("reportId"), "reportDate": d.isoformat()})
        for r in rep.get("results", []):
            if r.get("suspect") and not r.get("userVerified"):
                excluded.append({"reportId": rep.get("reportId"), "reportDate": d.isoformat(),
                                 "parameter": r["name"], "value": r["value"], "unit": r.get("unit", ""),
                                 "reason": "; ".join(r.get("notes") or []) or "Needs verification (possible reading error)"})
                continue
            pts = series.setdefault(r["key"], [])
            if pts and pts[0]["unit"] != r["normalizedUnit"]:
                excluded.append({"reportId": rep.get("reportId"), "reportDate": d.isoformat(),
                                 "parameter": r["name"], "value": r["value"], "unit": r.get("unit", ""),
                                 "reason": "Unit not comparable with earlier reports"})
                continue
            pts.append({
                "reportId": rep.get("reportId"), "date": d.isoformat(), "day": (d - first).days,
                "value": r["normalizedValue"], "unit": r["normalizedUnit"],
                "displayValue": r["value"], "displayUnit": r.get("unit", ""),
                "status": r["status"], "refLow": r.get("normalizedReferenceLow"),
                "refHigh": r.get("normalizedReferenceHigh"),
                "referenceSource": r.get("referenceSource"),
            })
    return series, used, excluded


def analyze_parameter(key: str, pts: list[dict]) -> dict:
    """Describe how one parameter behaves across reports."""
    name = DISPLAY_NAMES.get(key, key)
    plain = PLAIN.get(key, name)
    out = {"key": key, "name": name, "unit": pretty_unit(pts[-1]["unit"]) if pts else "",
           "values": [p["value"] for p in pts], "dates": [p["date"] for p in pts],
           "statuses": [p["status"] for p in pts], "points": len(pts), "types": [],
           "direction": None, "sentence": ""}
    if not pts:
        return out
    latest = pts[-1]
    lo, hi = latest["refLow"], latest["refHigh"]
    out.update(firstValue=pts[0]["value"], lastValue=latest["value"], latestStatus=latest["status"],
               refLow=lo, refHigh=hi)
    abnormal = [p["status"] in ("LOW", "HIGH") for p in pts]
    out["abnormalCount"] = sum(abnormal)

    # consecutive abnormal (same direction) up to the latest report
    run, direction_ab = 0, latest["status"]
    for p in reversed(pts):
        if p["status"] == direction_ab and direction_ab in ("LOW", "HIGH"):
            run += 1
        else:
            break
    out["consecutiveAbnormal"] = run

    if len(pts) == 1:
        out["sentence"] = f"Only one report so far for {plain}."
        return out

    days = pts[-1]["day"] - pts[0]["day"]
    out["durationDays"] = days
    out["durationText"] = duration_text(days)
    delta = latest["value"] - pts[0]["value"]
    out["change"] = round(delta, 4)
    out["changePct"] = round(delta / pts[0]["value"] * 100, 1) if pts[0]["value"] else None
    gaps = [b["day"] - a["day"] for a, b in zip(pts, pts[1:])]
    out["longGaps"] = sum(1 for g in gaps if g > LONG_GAP_DAYS)
    types = []
    series_txt = " → ".join(_fmt(p["displayValue"]) for p in pts)

    if len(pts) == 2:
        sig = _significant(delta, lo, hi, pts[0]["value"], key)
        out["direction"] = ("increasing" if delta > 0 else "decreasing") if sig else "stable"
        if sig:
            types.append("gradual_increase" if delta > 0 else "gradual_decrease")
        else:
            types.append("stable")
    else:
        slope = _slope_per_day(pts)
        fitted_change = slope * days if days else delta
        sig = _significant(fitted_change, lo, hi, pts[0]["value"], key) and _significant(delta, lo, hi, pts[0]["value"], key)
        steps = [b["value"] - a["value"] for a, b in zip(pts, pts[1:])]
        sig_steps = [s for s in steps if _significant(s, lo, hi, pts[0]["value"], key)]
        same_dir = sum(1 for s in steps if s * fitted_change > 0) / len(steps) if fitted_change else 0
        sign_changes = sum(1 for a, b in zip(sig_steps, sig_steps[1:]) if a * b < 0)
        last = steps[-1]
        earlier = [abs(s) for s in steps[:-1]] or [0]
        width = (hi - lo) if (lo is not None and hi is not None and hi > lo) else abs(pts[0]["value"]) or 1
        sudden = abs(last) >= 0.5 * width and abs(last) >= 2 * max(earlier)
        earlier_quiet = not any(_significant(s, lo, hi, pts[0]["value"], key) for s in steps[:-1])
        if sign_changes >= 2 or (sign_changes >= 1 and abs(delta) < 0.5 * max(abs(x) for x in sig_steps)):
            # goes up and down more than it moves overall
            out["direction"] = "fluctuating"
            types.append("fluctuating")
        elif sudden and earlier_quiet:
            # steady, then one large jump - not a gradual trend
            out["direction"] = "increasing" if last > 0 else "decreasing"
        elif sig and same_dir >= 0.66:
            out["direction"] = "increasing" if fitted_change > 0 else "decreasing"
            types.append("gradual_increase" if fitted_change > 0 else "gradual_decrease")
        else:
            out["direction"] = "stable"
            types.append("stable")
        if sudden:
            types.append("sudden_change")

    # status transitions and persistence
    prev_ab = any(abnormal[:-1])
    if abnormal[-1] and not any(abnormal[:-1]):
        types.append("became_abnormal")
    if not abnormal[-1] and prev_ab and abnormal[-2]:
        types.append("improved")
    if run >= 2:
        types.append("persistent_abnormal")
        if "stable" in types:
            types.append("stable_abnormal")
    out["types"] = types
    out["seriesText"] = series_txt
    # trend statistics (setpoint.py): real change, personal normal, projection
    out["realChange"] = bool(is_real_change(key, pts[0]["value"], latest["value"])) \
        if is_real_change(key, pts[0]["value"], latest["value"]) is not None else "stable" not in types
    out["lastStepReal"] = bool(is_real_change(key, pts[-2]["value"], latest["value"]))
    pn = personal_normal(key, [p["value"] for p in pts[:-1]])
    if pn:
        pn["latestOutside"] = not (pn["low"] <= latest["value"] <= pn["high"])
    out["personalNormal"] = pn
    out["projection"] = project(pts, lo, hi, out["direction"], key) if len(pts) >= 3 else None

    # one-sentence interpretation
    unit = pretty_unit(pts[-1]["displayUnit"])
    arrow = {"increasing": "↑", "decreasing": "↓"}.get(out["direction"], "")
    if "persistent_abnormal" in types:
        word = "below" if latest["status"] == "LOW" else "above"
        s = f"Your {plain} has been {word} the range in your last {run} results"
        s += (f" and is still {'falling' if out['direction'] == 'decreasing' else 'rising'}"
              if out["direction"] in ("increasing", "decreasing") and
              ((out["direction"] == "decreasing") == (latest["status"] == "LOW")) else "")
        s += f" ({series_txt} {unit})."
    elif "became_abnormal" in types:
        word = "below" if latest["status"] == "LOW" else "above"
        s = f"Your {plain} was within the range before and is now {word} it ({series_txt} {unit})."
    elif "improved" in types:
        s = f"Your {plain} was outside the range before and is now back within it ({series_txt} {unit})."
    elif out["direction"] in ("increasing", "decreasing"):
        s = (f"Your {plain} has gradually {'increased' if out['direction'] == 'increasing' else 'decreased'} "
             f"over {out['durationText']} ({series_txt} {unit}){', but is still within the range' if latest['status'] == 'NORMAL' else ''}.")
    elif out["direction"] == "fluctuating":
        s = f"Your {plain} has gone up and down between reports ({series_txt} {unit})."
    else:
        s = f"Your {plain} has stayed about the same ({series_txt} {unit})."
    if "sudden_change" in types:
        s += " The most recent change was larger than earlier ones."
    out["sentence"] = s
    out["arrow"] = arrow
    return out


def analyze_trends(reports: list[dict]) -> dict:
    series, used, excluded = build_series(reports)
    n = len(used)
    mode = "single" if n <= 1 else "pair" if n == 2 else "trend"
    params = {k: analyze_parameter(k, pts) for k, pts in series.items() if pts}
    notes = []
    if mode == "single":
        notes.append("More CBC reports over time will allow MediDocker to identify trends and persistent patterns.")
    elif mode == "pair":
        notes.append("With two reports we can show basic changes. A third report makes trend analysis more reliable.")
    if any(p.get("longGaps") for p in params.values()):
        notes.append("Some of your reports are more than a year apart, so changes between them may reflect "
                     "different situations.")
    if n >= 2:
        span = (parse_date(used[-1]["reportDate"]) - parse_date(used[0]["reportDate"])).days
        if span < 14:
            notes.append("Your reports are less than two weeks apart, so the changes may be short-term.")
    persistent = [p for p in params.values() if "persistent_abnormal" in p["types"]]
    return {"mode": mode, "reportCount": n, "reports": used, "parameters": params,
            "persistentAbnormalities": [
                {"key": p["key"], "name": p["name"], "status": p["latestStatus"],
                 "reports": p["consecutiveAbnormal"], "sentence": p["sentence"]} for p in persistent],
            "excluded": excluded, "notes": notes}
