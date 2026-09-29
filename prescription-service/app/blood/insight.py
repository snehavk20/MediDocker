"""Simple health insight for the Reports page.

Takes the patient's last 3 CBC reports (the selected one + up to 2 earlier ones) and
produces one easy-to-read summary:

    1. glance    - what is out of range in the latest report
    2. trend     - how the 6 key values moved across the last 3 reports
    3. match     - which disease GROUP the latest values look closest to
                   (Random Forest trained on data/cbc_disease_dataset.csv)
    4. heading   - if the trend continues one more step, what the values would resemble
    5. advice    - hints, doctor, tests, diet and exercise for the matched group

Why groups and not one disease name?
    The dataset has 40 diseases but only 6 CBC values per record. Six values cannot tell
    apart e.g. B12 vs folate deficiency, so exact-disease accuracy is low (~56%) while the
    group is right ~81% of the time and the true disease is in the top 3 ~88% of the time
    (5-fold cross-validation, see data/disease_model_meta.json). We therefore show the
    group first and the 3 closest conditions second, and never call it a diagnosis.

Only validated values are used (suspect OCR readings are excluded upstream).

Re-check model accuracy:   python -m app.blood.insight --evaluate
"""

from __future__ import annotations

import csv
import json
import logging
import threading
from functools import lru_cache
from pathlib import Path

from app.blood.trends import analyze_trends, parse_date
from app.blood.units import pretty_unit

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parent / "data"
DATASET_PATH = DATA_DIR / "cbc_disease_dataset.csv"
GROUPS_PATH = DATA_DIR / "disease_groups.json"
ADVICE_PATH = DATA_DIR / "advice.json"
META_PATH = DATA_DIR / "disease_model_meta.json"

WINDOW = 3                     # number of reports used for the trend
MAX_PROJECTION_DAYS = 180      # never project further than ~6 months ahead

# (canonical key used by structured.py, dataset column, plain name)
FEATURES = [
    ("HGB", "Hb", "Hemoglobin"),
    ("WBC", "WBC", "White blood cells"),
    ("PLT", "Platelets", "Platelets"),
    ("RBC", "RBC", "Red blood cells"),
    ("HCT", "HCT", "Hematocrit"),
    ("MCV", "MCV", "Red cell size (MCV)"),
]
KEYS = [k for k, _, _ in FEATURES]
SHORT = {"HGB": "Hemoglobin", "WBC": "WBC", "PLT": "Platelets", "RBC": "RBC", "HCT": "Hematocrit", "MCV": "MCV"}
COLUMNS = [c for _, c, _ in FEATURES]
PLAIN = {k: p for k, _, p in FEATURES}
MIN_FEATURES = 4               # need at least 4 of the 6 values to match a pattern

# Plain-language reason for each abnormal key value
REASON = {
    ("HGB", "LOW"): "Hemoglobin is low", ("HGB", "HIGH"): "Hemoglobin is high",
    ("WBC", "LOW"): "White blood cells are low", ("WBC", "HIGH"): "White blood cells are high",
    ("PLT", "LOW"): "Platelets are low", ("PLT", "HIGH"): "Platelets are high",
    ("RBC", "LOW"): "Red blood cell count is low", ("RBC", "HIGH"): "Red blood cell count is high",
    ("HCT", "LOW"): "Hematocrit is low", ("HCT", "HIGH"): "Hematocrit is high",
    ("MCV", "LOW"): "Red cells are smaller than normal", ("MCV", "HIGH"): "Red cells are larger than normal",
}

DISCLAIMER = ("This is a pattern match to help you understand your results - it is not a diagnosis. "
              "Diet and exercise tips are general guidance. Please talk to a doctor about your report.")

_model_lock = threading.Lock()
_model_cache: dict = {}


# ─── resources ────────────────────────────────────────────────────────────

@lru_cache
def _groups() -> dict:
    data = json.loads(GROUPS_PATH.read_text(encoding="utf-8"))["groups"]
    disease_to_group = {d: gid for gid, g in data.items() for d in g["diseases"]}
    return {"groups": data, "disease_to_group": disease_to_group}


@lru_cache
def _advice() -> dict:
    return json.loads(ADVICE_PATH.read_text(encoding="utf-8"))["groups"]


@lru_cache
def _meta() -> dict:
    try:
        return json.loads(META_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _load_dataset():
    """-> (X: float array [n, 6], y: disease-name array). Uses only numpy + csv (no pandas)."""
    import numpy as np

    with open(DATASET_PATH, encoding="utf-8-sig", newline="") as f:
        rows = [{(k or "").strip(): (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f)]
    X, y = [], []
    for r in rows:
        try:
            X.append([float(r[c]) for c in COLUMNS])
            y.append(r["Disease"])
        except (KeyError, ValueError):
            continue  # skip malformed rows
    return np.array(X, dtype=float), np.array(y)


def get_model():
    """Train once per process (1,500 rows - takes about a second) and cache."""
    if "clf" in _model_cache:
        return _model_cache
    with _model_lock:
        if "clf" in _model_cache:
            return _model_cache
        import numpy as np
        from sklearn.ensemble import RandomForestClassifier

        X, y = _load_dataset()
        unknown = set(y.tolist()) - set(_groups()["disease_to_group"])
        if unknown:
            logger.warning("Diseases without a group (shown as-is): %s", sorted(unknown))
        clf = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, random_state=42, n_jobs=1)
        clf.fit(X, y)
        healthy = X[y == "Healthy"]
        base = healthy if len(healthy) else X
        med, lo, hi = np.median(base, axis=0), X.min(axis=0), X.max(axis=0)
        _model_cache.update(
            clf=clf,
            classes=[str(c) for c in clf.classes_],
            healthy_median={c: float(med[i]) for i, c in enumerate(COLUMNS)},
            col_min={c: float(lo[i]) for i, c in enumerate(COLUMNS)},
            col_max={c: float(hi[i]) for i, c in enumerate(COLUMNS)},
        )
        logger.info("Health-insight model trained on %d CBC records (%d conditions)",
                    len(y), len(_model_cache["classes"]))
    return _model_cache


# ─── model helpers ────────────────────────────────────────────────────────

def _match(values: dict[str, float]) -> dict | None:
    """values: {canonical key: value}. Returns group + top conditions, or None."""
    present = [k for k in KEYS if values.get(k) is not None]
    if len(present) < MIN_FEATURES:
        return None
    m = get_model()
    row = [values[k] if values.get(k) is not None else m["healthy_median"][c] for k, c, _ in FEATURES]
    probs = m["clf"].predict_proba([row])[0]
    by_disease = sorted(zip(m["classes"], (float(p) for p in probs)), key=lambda t: -t[1])

    d2g = _groups()["disease_to_group"]
    by_group: dict[str, float] = {}
    for d, p in by_disease:
        g = d2g.get(d, "normal")
        by_group[g] = by_group.get(g, 0.0) + p
    groups = sorted(by_group.items(), key=lambda t: -t[1])
    return {"groups": groups, "diseases": by_disease,
            "missing": [PLAIN[k] for k in KEYS if values.get(k) is None]}


def _level(p: float) -> str:
    return "Strong match" if p >= 0.6 else "Moderate match" if p >= 0.35 else "Weak match"


def _group_card(gid: str, p: float, by_disease: list) -> dict:
    g = _groups()["groups"].get(gid, {"title": gid, "short": "", "diseases": []})
    conditions = [] if gid == "normal" else [
        {"name": d, "match": round(pr * 100)} for d, pr in by_disease
        if _groups()["disease_to_group"].get(d) == gid and pr >= 0.03][:3]
    return {"id": gid, "title": g["title"], "short": g.get("short", ""),
            "match": round(p * 100), "level": _level(p), "conditions": conditions}


# ─── trend helpers ────────────────────────────────────────────────────────

def _towards(status: str, direction: str, value, lo, hi, previous_statuses: list) -> str:
    """improving | worsening | drifting | steady | unchanged_abnormal"""
    if direction in ("increasing", "decreasing"):
        up = direction == "increasing"
        if status == "LOW":
            return "improving" if up else "worsening"
        if status == "HIGH":
            return "worsening" if up else "improving"
        if any(s in ("LOW", "HIGH") for s in previous_statuses):
            return "improving"
        if lo is not None and hi is not None and hi > lo and value is not None:
            pos = (value - lo) / (hi - lo)
            if (not up and pos <= 0.25) or (up and pos >= 0.75):
                return "drifting"
        return "steady"
    if status in ("LOW", "HIGH"):
        return "unchanged_abnormal"
    return "steady"


def _slope(points: list[dict]) -> float:
    xs = [p["day"] for p in points]
    ys = [p["value"] for p in points]
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    den = sum((x - mx) ** 2 for x in xs)
    return 0.0 if den == 0 else sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den


def _join(names: list[str], limit: int = 3) -> str:
    if len(names) <= limit:
        return ", ".join(names)
    return ", ".join(names[:limit]) + f" and {len(names) - limit} more"


def _fmt(v) -> str:
    if v is None:
        return ""
    return f"{v:.2f}".rstrip("0").rstrip(".") or "0"


# ─── main entry ───────────────────────────────────────────────────────────

def build_insight(reports_upto: list[dict], patient: dict | None = None) -> dict:
    """reports_upto: structured reports [{reportId, reportDate, results}] sorted by date,
    ending with the report the user selected."""
    patient = patient or {}
    dated = [r for r in reports_upto if parse_date(r.get("reportDate"))]
    if not dated:
        return {"available": False, "reason": "No dated CBC report found."}
    window = dated[-WINDOW:]
    latest = window[-1]
    results = latest["results"]
    by_key = {r["key"]: r for r in results}

    # ── 1. at a glance ────────────────────────────────────────────────────
    usable = [r for r in results if not r.get("suspect") or r.get("userVerified")]
    abnormal = [r for r in usable if r.get("status") in ("LOW", "HIGH")]
    abnormal.sort(key=lambda r: (r["key"] not in KEYS, KEYS.index(r["key"]) if r["key"] in KEYS else 0))
    glance = {
        "total": len(usable),
        "normalCount": sum(1 for r in usable if r.get("status") == "NORMAL"),
        "needsCheck": sum(1 for r in results if r.get("suspect") and not r.get("userVerified")),
        "abnormal": [{"key": r["key"], "name": r["name"], "value": r["value"], "unit": pretty_unit(r.get("unit", "")),
                      "status": r["status"]} for r in abnormal],
    }
    values_now = {k: by_key[k]["normalizedValue"] for k in KEYS
                  if k in by_key and (not by_key[k].get("suspect") or by_key[k].get("userVerified"))}
    key_abnormal = [k for k in KEYS if k in values_now and by_key[k]["status"] in ("LOW", "HIGH")]

    # ── 2. trend over the last 3 reports ─────────────────────────────────
    trend = {"mode": "single", "reportsUsed": [{"reportId": r["reportId"], "date": r["reportDate"]} for r in window],
             "rows": [], "overall": "none", "sentence": ""}
    series = {}
    if len(window) >= 2:
        t = analyze_trends(window)
        trend["mode"] = "pair" if t["reportCount"] == 2 else "trend"
        counts = {"improving": 0, "worsening": 0, "drifting": 0}
        for k in KEYS:
            p = t["parameters"].get(k)
            if not p or p["points"] < 2:
                continue
            series[k] = p
            where = _towards(p["latestStatus"], p["direction"] or "stable", p["lastValue"],
                             p.get("refLow"), p.get("refHigh"), p["statuses"][:-1])
            if where in counts:
                counts[where] += 1
            trend["rows"].append({
                "key": k, "name": PLAIN[k], "unit": pretty_unit(by_key.get(k, {}).get("normalizedUnit", "")),
                "values": [round(v, 2) for v in p["values"]], "dates": p["dates"], "statuses": p["statuses"],
                "direction": p["direction"] or "stable",
                "arrow": {"increasing": "↑", "decreasing": "↓"}.get(p["direction"], "→"),
                "towards": where, "refLow": p.get("refLow"), "refHigh": p.get("refHigh"),
            })
        bad = counts["worsening"] + counts["drifting"]
        worse = [SHORT[r["key"]] for r in trend["rows"] if r["towards"] in ("worsening", "drifting")]
        better = [SHORT[r["key"]] for r in trend["rows"] if r["towards"] == "improving"]
        if not worse and not better:
            trend["overall"], trend["sentence"] = "stable", "Values are stable across your reports."
        elif len(worse) > len(better):
            trend["overall"] = "worsening"
            trend["sentence"] = f"{_join(worse)} {'is' if len(worse) == 1 else 'are'} moving away from normal."
        elif len(better) > len(worse):
            trend["overall"] = "improving"
            trend["sentence"] = f"{_join(better)} {'is' if len(better) == 1 else 'are'} improving."
        else:
            trend["overall"] = "mixed"
            trend["sentence"] = f"{_join(better)} improving, {_join(worse)} getting worse."

    # ── tiles: one per key value, with its series for a small line graph ─
    rows_by_key = {r["key"]: r for r in trend["rows"]}
    tiles = []
    for k in KEYS:
        r = by_key.get(k)
        if not r or (r.get("suspect") and not r.get("userVerified")):
            continue
        row = rows_by_key.get(k)
        points = row["values"] if row else [round(r["normalizedValue"], 2)]
        tiles.append({
            "key": k, "name": SHORT[k], "value": round(r["normalizedValue"], 2),
            "unit": pretty_unit(r.get("normalizedUnit", "")), "status": r.get("status"),
            "series": points, "dates": row["dates"] if row else [latest["reportDate"]],
            "statuses": row["statuses"] if row else [r.get("status")],
            "refLow": r.get("normalizedReferenceLow"), "refHigh": r.get("normalizedReferenceHigh"),
            "change": round(points[-1] - points[0], 2) if len(points) > 1 else None,
            "direction": row["direction"] if row else None,
            "towards": row["towards"] if row else None,
        })

    # ── 3. pattern match on the latest values ────────────────────────────
    match = None
    raw = _match(values_now)
    notes = []
    if raw:
        groups = raw["groups"]
        top_gid, top_p = groups[0]
        if not key_abnormal:
            # every key value is within range -> never label a disease pattern
            top_gid, top_p = "normal", max(dict(groups).get("normal", 0.0), 0.6)
        elif top_gid == "normal":
            alt = next(((g, p) for g, p in groups if g != "normal"), None)
            if alt and alt[1] >= 0.25:
                top_gid, top_p = alt
            else:
                notes.append("Only small changes were found - your values are still close to a healthy profile.")
        card = _group_card(top_gid, top_p, raw["diseases"])
        why = [f"{REASON[(k, by_key[k]['status'])]} ({_fmt(by_key[k]['value'])} "
               f"{pretty_unit(by_key[k].get('unit', ''))})".replace(" )", ")") for k in key_abnormal]
        for r in trend["rows"]:
            if r["towards"] == "worsening":
                why.append(f"{r['name']} has been {'rising' if r['direction'] == 'increasing' else 'falling'} "
                           f"across your last {len(r['values'])} reports")
        others = [_group_card(g, p, raw["diseases"]) for g, p in groups if g not in (top_gid, "normal") and p >= 0.15][:2]
        match = {**card, "why": why[:5], "alsoPossible": others, "missing": raw["missing"]}
        if raw["missing"]:
            notes.append("Not in your report, so treated as normal: " + ", ".join(raw["missing"]) + ".")
    else:
        notes.append("Your report has fewer than 4 of the 6 key values (Hemoglobin, WBC, Platelets, RBC, "
                     "Hematocrit, MCV), so no pattern match was made.")

    # ── 4. where is it heading? (needs 3 reports and a real change) ──────
    heading = {"available": False, "sentence": ""}
    if match and trend["mode"] == "trend":
        changing = [k for k, p in series.items() if p["direction"] in ("increasing", "decreasing")]
        if not changing:
            heading = {"available": True, "sentence": "Stable — no new pattern forming."}
        elif trend["overall"] == "improving":
            heading = {"available": True, "sentence": "Heading back toward normal."}
        else:
            m = get_model()
            days = [parse_date(r["reportDate"]) for r in window]
            gap = min(MAX_PROJECTION_DAYS, max(1, sum((b - a).days for a, b in zip(days, days[1:])) / (len(days) - 1)))
            projected = dict(values_now)
            for k in changing:
                pts = [{"day": (parse_date(d) - days[0]).days, "value": v}
                       for d, v in zip(series[k]["dates"], series[k]["values"])]
                col = dict((kk, c) for kk, c, _ in FEATURES)[k]
                nxt = values_now.get(k, pts[-1]["value"]) + _slope(pts) * gap
                projected[k] = min(max(nxt, m["col_min"][col]), m["col_max"][col])
            praw = _match(projected)
            if praw:
                pg, pp = praw["groups"][0]
                pcard = _group_card(pg, pp, praw["diseases"])
                months = round(gap / 30.4) or 1
                if pg == match["id"]:
                    sentence = f"If nothing changes, this pattern gets stronger in ~{months} month{'s' if months > 1 else ''}."
                elif pg == "normal":
                    sentence = "Stays close to a healthy profile."
                else:
                    sentence = f"If nothing changes: may turn into a {pcard['title'].lower()} in ~{months} month{'s' if months > 1 else ''}."
                heading = {"available": True, "sentence": sentence, "group": pcard,
                           "inDays": round(gap),
                           "projected": [{"key": k, "name": PLAIN[k], "value": round(projected[k], 2)}
                                         for k in changing]}

    # ── 5. status + advice ───────────────────────────────────────────────
    alerts = []
    v = values_now
    if v.get("HGB") is not None and v["HGB"] < 7:
        alerts.append("Hemoglobin is very low.")
    if v.get("HGB") is not None and v["HGB"] > 20:
        alerts.append("Hemoglobin is very high.")
    if v.get("PLT") is not None and v["PLT"] < 50:
        alerts.append("Platelets are very low - there is a risk of bleeding.")
    if v.get("WBC") is not None and (v["WBC"] < 2 or v["WBC"] > 30):
        alerts.append("White blood cells are far outside the normal range.")

    gid = match["id"] if match else ("normal" if not abnormal else None)
    adv = dict(_advice().get(gid, {})) if gid else {}
    urgency = adv.get("urgency", "routine")
    if alerts:
        urgency = "urgent"
    if urgency == "urgent":
        adv["exercise"] = ["No exercise plan is suggested for now - please see a doctor first."]
        if adv.get("quick"):
            adv["quick"] = {**adv["quick"], "move": []}
    tone = ("see_doctor" if urgency == "urgent" else
            "watch" if (urgency == "soon" or abnormal or trend["overall"] in ("worsening", "mixed")) else "good")
    headline = {"see_doctor": "Please see a doctor soon",
                "watch": "A few things need attention",
                "good": "Your blood count looks healthy"}[tone]
    if tone == "good" and trend["overall"] == "improving":
        headline = "Your blood count is back on track"

    meta = _meta()
    return {
        "available": True,
        "tone": tone,
        "headline": headline,
        "alerts": alerts,
        "glance": glance,
        "tiles": tiles,
        "trend": trend,
        "match": match,
        "heading": heading,
        "advice": {k: adv.get(k) for k in ("explain", "doctor", "tests", "diet", "exercise", "redFlags", "quick")} if adv else None,
        "urgency": urgency,
        "notes": notes,
        "model": {
            "name": "Random Forest",
            "trainedOn": meta.get("trainedOn", "1,500 CBC records, 40 conditions, 11 groups"),
            "groupAccuracy": meta.get("groupAccuracy"),
            "top3Accuracy": meta.get("top3Accuracy"),
            "exactAccuracy": meta.get("exactAccuracy"),
        },
        "disclaimer": DISCLAIMER,
    }


# ─── evaluation (python -m app.blood.insight --evaluate) ──────────────────

def evaluate(save: bool = True) -> dict:
    import numpy as np
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.model_selection import StratifiedKFold, cross_val_predict

    X, y = _load_dataset()
    clf = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, random_state=42, n_jobs=1)
    cv = StratifiedKFold(5, shuffle=True, random_state=42)
    proba = cross_val_predict(clf, X, y, cv=cv, method="predict_proba")
    classes = np.array(sorted(set(y)))
    pred = classes[proba.argmax(1)]
    d2g = _groups()["disease_to_group"]
    top3 = np.argsort(-proba, 1)[:, :3]
    gid = sorted(set(d2g.values()))
    gp = np.zeros((len(y), len(gid)))
    for j, d in enumerate(classes):
        gp[:, gid.index(d2g.get(d, "normal"))] += proba[:, j]
    gpred = np.array(gid)[gp.argmax(1)]
    meta = {
        "trainedOn": f"{len(y):,} CBC records, {len(classes)} conditions, {len(gid)} groups",
        "features": COLUMNS,
        "protocol": "5-fold stratified cross-validation, Random Forest (300 trees)",
        "exactAccuracy": round(float((pred == y).mean()), 3),
        "top3Accuracy": round(float(np.mean([y[i] in classes[top3[i]] for i in range(len(y))])), 3),
        "groupAccuracy": round(float((gpred == np.array([d2g.get(d, "normal") for d in y])).mean()), 3),
    }
    if save:
        META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


if __name__ == "__main__":
    import sys

    logging.basicConfig(level=logging.INFO)
    if "--evaluate" in sys.argv:
        print(json.dumps(evaluate(), indent=2))
    else:
        print(__doc__)
