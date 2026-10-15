"""Health summary for the Reports page - ONE simple screen built from all of a user's reports.

    status        one line: good / watch / see_doctor
    alerts        dangerous values (fixed medical cut-offs) - always first
    outOfRange    single report only: values outside the lab range
    changing      up to 3 values that are REALLY changing (setpoint.py: change > lab noise),
                  with personal normal, meaning, "if it keeps going" and a cautious projection
    pointsTo      up to 2 patterns: medical rules (rules.py) + validated screening models
                  (risk_models.py, trained on real lab-confirmed data). Never a disease guess.
    todo          checklist: confirm test, doctor, 2 food tips, when to repeat the CBC
    warningSigns  when to get help sooner
    steady        reassurance - values that are stable and in range
    footer        what this is based on + disclaimer

Every sentence comes from data/explanations.json or data/advice.json (doctor-reviewable text);
nothing is invented at run time.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from app.blood import risk_models
from app.blood.setpoint import month_text
from app.blood.trends import duration_text, parse_date
from app.blood.units import pretty_unit

DATA = Path(__file__).resolve().parent / "data"
MAX_CHANGING, MAX_POINTS_TO = 3, 2
# order of importance when choosing which values to show
IMPORTANT = ["HGB", "PLT", "WBC", "NEUT_abs", "MCV", "RDW", "LYM_abs", "MCH", "MCHC", "RBC", "HCT", "EOS_abs"]
REDUNDANT_WITH_HGB = {"HCT", "RBC"}          # move together with hemoglobin - don't show 3 cards for one change
CERTAINTY = {"Strong": "Clear pattern", "Moderate": "Early sign"}
DISCLAIMER = "This shows patterns in your results, not a diagnosis. Please discuss them with your doctor."


@lru_cache
def _text() -> dict:
    return json.loads((DATA / "explanations.json").read_text(encoding="utf-8"))


@lru_cache
def _advice() -> dict:
    return json.loads((DATA / "advice.json").read_text(encoding="utf-8"))["groups"]


def _fmt(v) -> str:
    if v is None:
        return ""
    return f"{v:.2f}".rstrip("0").rstrip(".") or "0"


def _usable(r: dict) -> bool:
    return not r.get("suspect") or r.get("userVerified")


# ─── critical values (same cut-offs as current_report.critical_alerts) ───

def _alerts(values: dict) -> list[str]:
    out = []
    if values.get("HGB") is not None and values["HGB"] < 7:
        out.append(f"Hemoglobin is very low ({_fmt(values['HGB'])} g/dL). Please see a doctor today.")
    if values.get("PLT") is not None and values["PLT"] < 20:
        out.append(f"Platelets are very low ({_fmt(values['PLT'])}). This raises bleeding risk - please seek care today.")
    elif values.get("PLT") is not None and values["PLT"] < 50:
        out.append(f"Platelets are low ({_fmt(values['PLT'])}). Please see a doctor within a day or two.")
    anc = values.get("NEUT_abs")
    if anc is None and values.get("WBC") is not None and values.get("NEUTp") is not None:
        anc = values["WBC"] * values["NEUTp"] / 100
    if anc is not None and anc < 0.5:
        out.append("Infection-fighting cells (neutrophils) are very low. If you get a fever, seek care immediately.")
    if values.get("WBC") is not None and values["WBC"] > 50:
        out.append(f"White cell count is extremely high ({_fmt(values['WBC'])}). Please see a doctor today.")
    return out


# ─── "What's changing" ────────────────────────────────────────────────────

def _change_card(key: str, t: dict, mode: str) -> dict | None:
    """t = trends.analyze_parameter() output. Returns a card only for a REAL change."""
    text = _text()["parameters"].get(key)
    if not text or t.get("points", 0) < 2:
        return None
    latest = t["latestStatus"]
    direction = t.get("direction")
    pn = t.get("personalNormal") if mode == "trend" else None
    moving = direction in ("increasing", "decreasing") and t.get("realChange")
    outside_personal = bool(pn and pn.get("latestOutside"))
    abnormal = latest in ("LOW", "HIGH")
    if not (moving or outside_personal or "persistent_abnormal" in t["types"] or "became_abnormal" in t["types"]
            or "improved" in t["types"]):
        return None

    improving = "improved" in t["types"] or (abnormal and (
        (latest == "LOW" and direction == "increasing") or (latest == "HIGH" and direction == "decreasing")))
    if direction == "decreasing" or (not moving and (latest == "LOW" or (pn and t["lastValue"] < pn["low"]))):
        side = "low"
    else:
        side = "high"
    if improving:
        headline, tone = "improving", "good"
    elif moving:
        headline = "falling" if direction == "decreasing" else "rising"
        tone = "bad" if abnormal else "watch"
    elif abnormal:
        headline, tone = f"staying {'low' if latest == 'LOW' else 'high'}", "bad"
    else:
        headline = f"{'below' if side == 'low' else 'above'} your usual level"
        tone = "watch"

    days = t.get("durationDays") or 0
    card = {
        "key": key, "name": text["name"], "headline": headline, "tone": tone,
        "arrow": {"increasing": "↑", "decreasing": "↓"}.get(direction, "→"),
        "values": [round(v, 2) for v in t["values"]], "dates": t["dates"], "statuses": t["statuses"],
        "unit": _show_unit(key, t.get("unit", "")), "refLow": t.get("refLow"), "refHigh": t.get("refHigh"),
        "changeText": f"{t.get('seriesText', '')} {_show_unit(key, t.get('unit', ''))}".strip()
                      + (f" over {duration_text(days)}" if days else ""),
        "realChange": bool(t.get("realChange")),
        "badge": "Real change" if t.get("realChange") else ("Below your usual level" if outside_personal and side == "low"
                                                           else "Above your usual level" if outside_personal else
                                                           "Out of range"),
        "personalNormal": ({"low": pn["low"], "high": pn["high"]} if pn else None),
        "meaning": "Moving back toward the normal range." if improving else text[side]["meaning"],
        "ifContinues": None if improving else text[side]["ifContinues"],
        "projection": None,
        "_rank": (0 if tone == "bad" else 1 if tone == "watch" else 2,
                  IMPORTANT.index(key) if key in IMPORTANT else 99),
    }
    pr = t.get("projection")
    if pr and mode == "trend" and not improving:
        when = (f"between {month_text(pr['earliest'])} and {month_text(pr['latest'])}" if pr.get("latest")
                else f"from about {month_text(pr['earliest'])}")
        card["projection"] = (f"If it keeps changing at this speed, it may go "
                              f"{'below' if pr['limit'] == 'lower' else 'above'} the normal range {when}.")
    return card


def _out_of_range(results: list[dict]) -> list[dict]:
    """Single-report view: which values are outside the lab range, in plain words."""
    out = []
    for r in results:
        text = _text()["parameters"].get(r["key"])
        if not text or not _usable(r) or r.get("status") not in ("LOW", "HIGH"):
            continue
        side = "low" if r["status"] == "LOW" else "high"
        out.append({"key": r["key"], "name": text["name"], "value": r["value"], "unit": _show_unit(r["key"], r.get("unit", "")),
                    "status": r["status"], "range": r.get("referenceDisplay") or "",
                    "meaning": text[side]["meaning"].replace(" than before", "").replace(" before", ""),
                    "_rank": IMPORTANT.index(r["key"]) if r["key"] in IMPORTANT else 99})
    out.sort(key=lambda c: c["_rank"])
    for c in out:
        c.pop("_rank")
    return out[:MAX_CHANGING]


# ─── "What this may point to" ─────────────────────────────────────────────

def _reasons(p: dict, params: dict, by_key: dict) -> list[str]:
    names = _text()["parameters"]
    out = []
    for k in p.get("keys", []):
        n = names.get(k, {}).get("name")
        if not n:
            continue
        t = params.get(k, {})
        r = by_key.get(k)
        if t.get("points", 0) >= 2 and t.get("realChange") and t.get("direction") in ("increasing", "decreasing"):
            out.append(f"{n} {'falling' if t['direction'] == 'decreasing' else 'rising'} ({t.get('seriesText', '')})")
        elif r and r.get("status") in ("LOW", "HIGH"):
            out.append(f"{n} {'low' if r['status'] == 'LOW' else 'high'} ({_fmt(r['value'])})")
        if len(out) == 3:
            break
    return out


def _points_to(patterns: list[dict], screening: list[dict], params: dict, by_key: dict) -> list[dict]:
    lib, scr_lib = _text()["patterns"], _text()["screening"]
    cards = {}
    for p in patterns:
        info = lib.get(p["id"])
        if not info or p["strength"] not in CERTAINTY:
            continue                      # weak / single-marker patterns stay as "changing" cards only
        cards[p["id"]] = {"id": p["id"], "title": info["title"], "certainty": CERTAINTY[p["strength"]],
                          "why": _reasons(p, params, by_key), "whyItMatters": info["whyItMatters"],
                          "confirmTest": info["confirmTest"], "doctor": info["doctor"], "when": info["when"],
                          "urgent": bool(info.get("urgent")), "advice": info.get("advice"),
                          "warningSigns": info.get("warningSigns", []), "model": None,
                          "basedOn": p.get("basedOn"), "keys": p.get("keys", []), "_score": p["score"]}
    for s in screening:
        if not s.get("applicable") or s["id"] not in scr_lib:
            continue
        link = scr_lib[s["id"]]
        m = s.get("model") or {}
        met = m.get("metrics") or {}
        ppv = met.get("ppvLikely")
        note = ("Blood-count check tested on real lab data"
                + (f": {round(ppv * 100)}% of people it flagged really had it" if ppv else ""))
        existing = cards.get(link["pattern"])
        if s["zone"] == "likely":
            if existing:
                existing["certainty"] = "Clear pattern"
                existing["why"] = (existing["why"] + [note])[:4]
                existing["model"] = s
                existing["_score"] += 20
            else:
                info = lib[link["pattern"]]
                names = _text()["parameters"]
                why = [f"{names.get(f['feature'], {}).get('name') or f['name'][0].upper() + f['name'][1:]} "
                       f"{_fmt(f['value'])}" for f in s.get("topFactors", [])][:3]
                cards[s["id"]] = {"id": s["id"], "title": link["title"], "certainty": "Clear pattern",
                                  "why": why + [note], "whyItMatters": info["whyItMatters"],
                                  "confirmTest": s.get("confirmTest") or info["confirmTest"], "doctor": info["doctor"],
                                  "when": info["when"], "urgent": False, "advice": link.get("advice"),
                                  "warningSigns": info.get("warningSigns", []), "model": s,
                                  "basedOn": "Your latest report", "keys": [f["feature"] for f in s.get("topFactors", [])],
                                  "_score": 50}
        elif s["zone"] == "unlikely" and existing and existing["certainty"] == "Early sign":
            existing["why"].append("Blood-count check: no clear sign yet - the confirm test will tell")
    out = sorted(cards.values(), key=lambda c: (not c["urgent"], -c["_score"]))[:MAX_POINTS_TO]
    for c in out:
        c.pop("_score")
    return out


# ─── main entry ───────────────────────────────────────────────────────────

def build_insight(reports_upto: list[dict], patient: dict | None, trends: dict, patterns: list[dict]) -> dict:
    """reports_upto: structured reports sorted by date, ending with the selected one.
    trends: trends.analyze_trends(reports_upto). patterns: rules.run_patterns(...)['patterns']."""
    patient = patient or {}
    dated = [r for r in reports_upto if parse_date(r.get("reportDate"))]
    if not dated:
        return {"available": False, "reason": "No dated CBC report found."}
    latest = dated[-1]
    results = latest["results"]
    by_key = {r["key"]: r for r in results if _usable(r)}
    values = {k: r["normalizedValue"] for k, r in by_key.items()}
    mode, n = trends["mode"], trends["reportCount"]
    params = trends["parameters"]

    alerts = _alerts(values)

    # what's changing
    changing, out_of_range = [], []
    if mode == "single":
        out_of_range = _out_of_range(results)
    else:
        cards = [c for k, t in params.items() if (c := _change_card(k, t, mode))]
        keys = {c["key"] for c in cards}
        if "HGB" in keys:
            cards = [c for c in cards if c["key"] not in REDUNDANT_WITH_HGB]
        cards.sort(key=lambda c: c["_rank"])
        changing = cards[:MAX_CHANGING]
        for c in changing:
            c.pop("_rank")

    # screening models (only validated models, only for people inside their tested population)
    screening = risk_models.screen(values, patient.get("sex"), patient.get("age"), patient.get("pregnant"))
    points_to = _points_to(patterns, screening, params, by_key)

    # status
    worsening = [c for c in changing if c["tone"] == "bad"]
    urgent_pattern = any(p["urgent"] for p in points_to)
    if alerts or urgent_pattern:
        level, headline = "see_doctor", "Please see a doctor soon."
    elif points_to or worsening or out_of_range or any(c["tone"] == "watch" for c in changing):
        k = len([c for c in changing if c["tone"] != "good"]) or len(out_of_range) or len(points_to)
        what = "changing" if changing else "outside the normal range"
        headline = f"{k} thing{'s' if k != 1 else ''} {what} - worth a check-up." if k else "Worth a check-up."
        level = "watch"
    else:
        level = "good"
        headline = ("All steady - your blood count looks healthy." if mode != "single"
                    else "Your blood count is within the normal range.")
        if any(c["tone"] == "good" for c in changing):
            headline = "Your blood count is back on track."

    # to-do checklist
    todo = []
    if alerts:
        todo.append({"kind": "doctor", "text": "See a doctor today about the urgent result above."})
    for p in points_to:
        todo.append({"kind": "test", "text": f"Ask your doctor for this test: {p['confirmTest']}", "when": p["when"]})
    if points_to:
        todo.append({"kind": "doctor", "text": f"See a {points_to[0]['doctor'].lower()}"})
        quick = (_advice().get(points_to[0].get("advice") or "", {}) or {}).get("quick", {})
        for prefix, tips in (("Eat more: ", quick.get("eat")), ("Avoid: ", quick.get("avoid"))):
            if tips:
                todo.append({"kind": "diet", "text": prefix + tips[0][0].lower() + tips[0][1:]})
    # model says "can't tell" while red-cell values are off -> suggest the test that gives a clear answer
    red_off = any(by_key.get(k, {}).get("status") in ("LOW", "HIGH") for k in ("HGB", "MCV", "MCH", "MCHC", "RDW"))
    shown_ids = {p["id"] for p in points_to} | {_text()["screening"].get(p["id"], {}).get("pattern") for p in points_to}
    for sc in screening:
        link = _text()["screening"].get(sc["id"], {})
        if (sc.get("applicable") and sc.get("zone") == "uncertain" and red_off and sc.get("action")
                and sc["id"] not in shown_ids and link.get("pattern") not in shown_ids):
            todo.append({"kind": "test", "text": sc["action"]})
    if not points_to and not alerts and level == "watch" and (out_of_range or worsening):
        todo.append({"kind": "doctor", "text": "Show these results to a general physician"})
    if level == "good":
        todo.append({"kind": "recheck", "text": "Routine CBC once a year", "recheckInDays": 365})
    elif not alerts:
        todo.append({"kind": "recheck", "recheckInDays": 90,
                     "text": "Repeat your CBC in 3 months to " + ("confirm the trend" if mode != "single"
                                                                  else "see whether it changes")})

    warning = []
    for p in points_to:
        warning += [w for w in p["warningSigns"] if w not in warning]

    # steady & healthy
    shown = {c["key"] for c in changing} | {c["key"] for c in out_of_range}
    steady_names = []
    for k in ["HGB", "WBC", "PLT", "MCV", "RDW", "NEUT_abs", "LYM_abs"]:
        r, t = by_key.get(k), params.get(k, {})
        if not r or k in shown or r.get("status") != "NORMAL":
            continue
        if mode != "single" and t.get("realChange") and t.get("direction") in ("increasing", "decreasing"):
            continue
        steady_names.append(_text()["parameters"][k]["name"])
    steady = None
    if steady_names:
        lower = [steady_names[0]] + [n if n[:2].isupper() else n[0].lower() + n[1:] for n in steady_names[1:]]
        names = ", ".join(lower[:-1]) + (" and " if len(lower) > 1 else "") + lower[-1]
        steady = f"{names} {'are' if len(steady_names) > 1 else 'is'} {'steady and ' if mode != 'single' else ''}in range."

    first, last = dated[0]["reportDate"], latest["reportDate"]
    based = (f"Based on {n} reports ({month_text(str(parse_date(first)))} - {month_text(str(parse_date(last)))})"
             if n > 1 else f"Based on 1 report ({month_text(str(parse_date(last)))})")
    more = None
    if n == 1:
        more = "Upload an older report to see how your values are changing."
    elif n == 2:
        more = "One more report will let MediDocker show your personal normal and where your values are heading."

    excluded = sum(1 for r in results if r.get("suspect") and not r.get("userVerified"))
    simple = _simple_view(level, headline, alerts, by_key, results, dated, params, mode, n,
                          changing, out_of_range, points_to, todo, based)
    return {
        "simple": simple,
        "available": True,
        "mode": mode, "reportCount": n, "lastReportDate": str(parse_date(last)),
        "status": {"level": level, "headline": headline, "basedOn": based},
        "alerts": alerts,
        "outOfRange": out_of_range,
        "changing": changing,
        "pointsTo": [{k: v for k, v in p.items() if k not in ("advice", "warningSigns", "model", "keys")} for p in points_to],
        "todo": todo,
        "warningSigns": warning[:5],
        "steady": steady,
        "needsCheck": excluded,
        "screening": screening,
        "footer": {"basedOn": based, "moreReports": more, "disclaimer": DISCLAIMER},
    }


# ─── simple view: what the user sees first (short, scannable) ─────────────

SYSTEMS = [
    {"id": "oxygen", "icon": "🫁", "title": "Red blood cells", "sub": "Carry oxygen", "main": "HGB",
     "keys": ["HGB", "RBC", "HCT", "MCV", "MCH", "MCHC", "RDW"]},
    {"id": "immunity", "icon": "🛡️", "title": "White blood cells", "sub": "Fight infection", "main": "WBC",
     "keys": ["WBC", "NEUT_abs", "LYM_abs", "EOS_abs"]},
    {"id": "clotting", "icon": "🩹", "title": "Platelets", "sub": "Stop bleeding", "main": "PLT",
     "keys": ["PLT"]},
]
DISPLAY_EXTRA = {"oxygen": [], "immunity": ["NEUTp", "LYMp", "MONOp", "EOSp", "BASOp"], "clotting": ["MPV"]}
ALERT_KEYS = {"oxygen": ("Hemoglobin",), "immunity": ("Neutrophil", "White cell", "neutrophil"), "clotting": ("Platelet",)}

# What a low / high tile means for the user (shown instead of the small line)
SYSTEM_MEANING = {
    ("oxygen", "low"): "May make you feel tired or weak",
    ("oxygen", "high"): "Worth a doctor's check",
    ("immunity", "low"): "Infections may be harder to fight",
    ("immunity", "high"): "Body may be fighting an infection",
    ("clotting", "low"): "You may bruise or bleed easily",
    ("clotting", "high"): "Worth a doctor's check",
}

# Units the report reader sometimes misreads (e.g. "g/dL" read as "7p/6")
_EXPECTED_UNIT = {
    "HGB": ("g/dL", r"g\s*/|gm|g%|%"),
    "MCHC": ("g/dL", r"g\s*/|gm|g%|%"),
    "MCH": ("pg", r"pg|pico"),
    "MCV": ("fL", r"fl|femto|µ|um|cu"),
    "HCT": ("%", r"%|l/l"),
    "RDW": ("%", r"%|fl"),
}


def _show_unit(key: str, unit: str | None) -> str:
    """pretty_unit, but replaces a misread unit with the standard one."""
    u = (unit or "").strip()
    exp = _EXPECTED_UNIT.get(key)
    if exp and u and not re.search(exp[1], u, re.I):
        u = exp[0]
    return pretty_unit(u)


def _is(name: str) -> str:
    """'Platelets are' / 'Hemoglobin is'."""
    base = name.split(" (")[0]
    return "are" if base.endswith("s") else "is"


def _distance(v, lo, hi):
    if v is None or lo is None or hi is None:
        return 0.0
    return lo - v if v < lo else v - hi if v > hi else 0.0


def _simple_view(level, headline, alerts, by_key, results, dated, params, mode, n,
                 changing, out_of_range, points_to, todo, based) -> dict:
    names = _text()["parameters"]
    counted = [r for r in results if _usable(r) and r.get("status") in ("LOW", "HIGH", "NORMAL")]
    normal = sum(1 for r in counted if r["status"] == "NORMAL")

    # hero
    titles = {"good": "Your blood looks healthy", "watch": "Something needs a look",
              "see_doctor": "Please see a doctor soon"}
    hero = {"level": level, "title": titles[level], "normal": normal, "total": len(counted),
            "sub": f"{normal} of {len(counted)} values normal" if counted else "",
            "basedOn": based.replace("Based on ", "")}
    if level == "watch":
        k = len([c for c in changing if c["tone"] != "good"])
        if k:
            hero["title"] = f"{k} value{'s are' if k > 1 else ' is'} changing"
        elif out_of_range:
            hero["title"] = f"{len(out_of_range)} value{'s' if len(out_of_range) > 1 else ''} outside normal"
    if level == "good" and any(c["tone"] == "good" for c in changing):
        hero["title"] = "Back on track 🎉"
    if points_to and level == "watch":
        hero["title"] = "One thing to check" if len(points_to) == 1 else f"{len(points_to)} things to check"

    # body systems
    systems = []
    for sysdef in SYSTEMS:
        keys = [k for k in sysdef["keys"] if k in by_key]
        if not keys:
            continue
        main = by_key.get(sysdef["main"])
        t = params.get(sysdef["main"], {})
        abnormal = [k for k in keys if by_key[k]["status"] in ("LOW", "HIGH")]
        falling = t.get("realChange") and t.get("direction") == "decreasing"
        rising = t.get("realChange") and t.get("direction") == "increasing"
        urgent = any(any(w in a for w in ALERT_KEYS[sysdef["id"]]) for a in alerts)
        if urgent:
            state, word = "bad", "See a doctor"
        elif main and main["status"] == "LOW":
            state, word = "watch", "Low"
        elif main and main["status"] == "HIGH":
            state, word = "watch", "High"
        elif falling and mode != "single" and main and main["status"] == "NORMAL" and \
                any(c["key"] == sysdef["main"] for c in changing):
            state, word = "watch", "Dropping"
        elif rising and mode != "single" and any(c["key"] == sysdef["main"] for c in changing):
            state, word = "watch", "Rising"
        elif abnormal:
            state, word = "watch", "Needs a look"
        else:
            state, word = "good", "Good"
        arrow = {"increasing": "↑", "decreasing": "↓"}.get(t.get("direction") if t.get("realChange") else None, "")
        values = [{"key": k, "name": names.get(k, {}).get("name", by_key[k]["name"]), "value": by_key[k]["value"],
                   "unit": _show_unit(k, by_key[k].get("unit", "")), "status": by_key[k]["status"],
                   "range": by_key[k].get("referenceDisplay") or ""}
                  for k in keys + [x for x in DISPLAY_EXTRA[sysdef["id"]] if x in by_key]]
        side = None
        if state != "good":
            if word in ("Low", "Dropping") or (main and main["status"] == "LOW"):
                side = "low"
            elif word in ("High", "Rising") or (main and main["status"] == "HIGH"):
                side = "high"
        sub = SYSTEM_MEANING.get((sysdef["id"], side), sysdef["sub"])
        systems.append({"id": sysdef["id"], "icon": sysdef["icon"], "title": sysdef["title"], "sub": sub,
                        "state": state, "word": word, "arrow": arrow, "values": values})

    # change since the first report in the trend - uses the SAME decision as the "changing" cards
    since = None
    if n >= 2:
        tones = {c["key"]: c["tone"] for c in changing}
        keys = [k for k in IMPORTANT if k in by_key and params.get(k, {}).get("points", 0) >= 2]
        better = sum(1 for k in keys if tones.get(k) == "good")
        worse = sum(1 for k in keys if tones.get(k) in ("bad", "watch"))
        since = {"better": better, "worse": worse, "same": len(keys) - better - worse,
                 "date": month_text(str(parse_date(dated[0]["reportDate"])))}

    # worth knowing (max 3 short items)
    items = []
    spotlight = None
    if points_to:
        p = points_to[0]
        spotlight = {"title": p["title"], "certainty": p["certainty"],
                     "certaintyText": ("Several values agree" if p["certainty"] == "Clear pattern"
                                       else "Early sign - worth checking"),
                     "basedOn": (p.get("basedOn") or "").replace("Current report only", "Your latest report"),
                     "meaning": p["whyItMatters"], "evidence": p["why"][:4],
                     "test": p["confirmTest"], "when": p["when"], "urgent": p["urgent"],
                     "note": "This is a pattern in your blood count, not a diagnosis. Only the test can confirm it."}
    for p in points_to[1:]:
        items.append({"kind": "pattern", "icon": "🔎", "title": p["title"], "tag": p["certainty"],
                      "line": f"Check with: {p['confirmTest']}", "more": [p["whyItMatters"]] + p["why"]})
    phrase = {"falling": "slowly dropping", "rising": "rising", "improving": "improving 🎉"}
    explained = set(points_to[0].get("keys", [])) if points_to else set()
    for c in changing:
        if c["key"] in explained:
            continue                      # already shown as evidence in the pattern spotlight
        side = "low" if c["arrow"] == "↓" or "low" in c["headline"] or "below" in c["headline"] else "high"
        txt = names.get(c["key"], {}).get(side, {})
        items.append({"kind": "trend", "icon": "📈" if c["arrow"] == "↑" else "📉" if c["arrow"] == "↓" else "📌",
                      "tone": c["tone"],
                      "title": f"{c['name']} {_is(c['name'])} {phrase.get(c['headline'], c['headline'].replace('your usual level', 'your usual'))}",
                      "line": "Moving back toward normal." if c["tone"] == "good" else txt.get("short") or c["meaning"],
                      "values": c["values"], "statuses": c["statuses"], "refLow": c["refLow"], "refHigh": c["refHigh"],
                      "personalNormal": c["personalNormal"],
                      "numbers": " → ".join(_fmt(v) for v in c["values"]) + f" {c['unit']}",
                      "more": [m for m in (c["meaning"], c["ifContinues"], c["projection"]) if m]})
    for o in out_of_range:
        txt = names.get(o["key"], {}).get("low" if o["status"] == "LOW" else "high", {})
        items.append({"kind": "value", "icon": "📌", "tone": "watch",
                      "title": f"{o['name']} {_is(o['name'])} {'low' if o['status'] == 'LOW' else 'high'}",
                      "numbers": f"{_fmt(o['value'])} {o['unit']}" + (f" · normal {o['range']}" if o["range"] else ""),
                      "line": txt.get("short") or o["meaning"], "more": [o["meaning"]]})
    # keep it short: when a pattern is in the spotlight, show at most 2 extra items
    items = items[:2 if spotlight else 3]

    # one main action + reminder
    main_action = next((t for t in todo if t["kind"] in ("doctor", "test")), None)
    if alerts:
        main_action = {"kind": "doctor", "text": "See a doctor today"}
    elif main_action and main_action["kind"] == "test" and points_to:
        main_action = {"kind": "test", "text": f"Get a {points_to[0]['confirmTest'].lower()}"
                       if not points_to[0]["confirmTest"].lower().startswith("get") else points_to[0]["confirmTest"],
                       "when": points_to[0]["when"]}
    recheck = next((t for t in todo if t["kind"] == "recheck"), None)
    tips = [t["text"] for t in todo if t["kind"] == "diet"]

    # good news chips (things the tiles don't already say)
    good = []
    if counted and normal == len(counted):
        good.append("All values normal")
    for c in changing:
        if c["tone"] == "good":
            good.append(f"{c['name']} improving 🎉")
    if level == "good" and mode != "single" and since and since["worse"] == 0:
        good.append(f"Steady since {since['date']}")

    return {"hero": hero, "pattern": spotlight, "systems": systems, "sinceLast": since, "worthKnowing": items,
            "nextStep": {"main": main_action,
                         "doctor": next((t["text"] for t in todo if t["kind"] == "doctor"), None),
                         "recheckInDays": recheck["recheckInDays"] if recheck else None,
                         "tips": tips[:2]},
            "goodNews": good[:4]}
