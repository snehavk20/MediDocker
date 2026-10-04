"""CBC analysis orchestration - two strictly separated sections.

SECTION A  predict_blood_diseases()  "What does THIS report show?"
    raw values -> structured (units, report ranges, validation, status)
               -> current_report.analyze_current_report   (no pattern / disease logic)

SECTION B  analyze_history()         "What do my current + previous reports suggest?"
    every stored report -> structured (same patient sex/age for all)
               -> trends.analyze_trends          (time series, direction, persistence)
               -> rules.run_patterns             (deterministic multi-parameter patterns)
               -> plain-language text built from the detected evidence

No model or LLM decides a value's status, a trend, or a pattern. Trend statistics come from
setpoint.py (published biological variation); the optional screening models in risk_models.py
are trained on real lab-confirmed data (ml/) and only shown once they pass their tests.
"""

from __future__ import annotations

import logging

from app.blood.current_report import analyze_current_report
from app.blood.insight import build_insight
from app.blood.reference import normalize_sex
from app.blood.rules import run_patterns
from app.blood.structured import build_structured, canonical_values
from app.blood.trends import analyze_trends, parse_date

logger = logging.getLogger(__name__)

DISCLAIMER = (
    "MediDocker gives information, not a diagnosis. It has not been clinically validated. Pattern match "
    "strength shows how closely your results match a predefined pattern - it is not the chance that you "
    "have a condition. Please discuss your results with a qualified healthcare professional."
)

KEY_PARAMS = ["HGB", "RBC", "HCT", "MCV", "MCH", "MCHC", "RDW", "WBC", "PLT", "NEUTp", "LYMp"]
PLAIN_KEY = {"HGB": "Hemoglobin", "RBC": "RBC count", "HCT": "Hematocrit (PCV)", "MCV": "MCV",
             "MCH": "MCH", "MCHC": "MCHC", "RDW": "RDW", "WBC": "WBC", "PLT": "Platelets",
             "NEUTp": "Neutrophils %", "LYMp": "Lymphocytes %"}
TIMELINE_KEYS = ["HGB", "HCT", "RBC", "MCV", "MCH", "MCHC", "RDW", "WBC", "NEUT_abs", "LYM_abs",
                 "EOSp", "EOS_abs", "PLT", "MPV"]
TREND_ORDER = TIMELINE_KEYS + ["NEUTp", "LYMp", "MONOp", "BASOp", "MONO_abs", "BASO_abs"]


# ─── SECTION A ────────────────────────────────────────────────────────────

def predict_blood_diseases(parameters: list[dict], age: float | None = None,
                           gender: str | None = None) -> dict:
    """Current report only. (Name kept for backwards compatibility - it no longer predicts diseases.)"""
    sex = normalize_sex(gender)
    results = build_structured(parameters, sex=sex, age=age)
    by_key = {r["key"]: r for r in results}
    usable = canonical_values(results)
    section_a = analyze_current_report(results)
    return {
        "success": bool(results) and any(k in usable for k in ("HGB", "WBC", "PLT")),
        "results": results,
        "currentReport": section_a,
        "values": usable,
        "missingParameters": [PLAIN_KEY[k] for k in KEY_PARAMS if k not in by_key],
        "excludedParameters": [r["name"] for r in results if r["suspect"]],
        "sexUsed": sex,
        "alerts": section_a["alerts"],
        "summary": section_a["headline"] + (" " + " ".join(section_a["details"]) if section_a["details"] else ""),
        "disclaimer": DISCLAIMER,
    }


# ─── SECTION B ────────────────────────────────────────────────────────────

def _clean_patient(patient: dict | None) -> dict:
    p = dict(patient or {})
    p["sex"] = normalize_sex(p.get("sex") or p.get("gender"))
    try:
        p["age"] = float(p["age"]) if p.get("age") not in (None, "") else None
    except (TypeError, ValueError):
        p["age"] = None
    return p


def analyze_history(reports: list[dict], current_report_id: str | None = None,
                    patient: dict | None = None) -> dict:
    """reports: [{reportId, reportDate, parameters:[stored results or raw values], patientSex?}]"""
    patient = _clean_patient(patient)
    # Sex printed on a report wins for that patient if the profile has none
    if not patient["sex"]:
        for rep in reports:
            s = normalize_sex(rep.get("patientSex"))
            if s:
                patient["sex"], patient["sexSource"] = s, "report"
                break
    elif not patient.get("sexSource"):
        patient["sexSource"] = "profile"

    structured_reports = []
    for rep in reports:
        results = build_structured(rep.get("parameters") or [], sex=patient["sex"], age=patient["age"])
        if results and parse_date(rep.get("reportDate")):
            structured_reports.append({"reportId": str(rep.get("reportId")), "reportDate": rep.get("reportDate"),
                                       "results": results})
    if not structured_reports:
        return {"mode": "none", "reportCount": 0, "patterns": [], "trends": [], "timeline": None,
                "notes": ["No analysed CBC reports with a date were found."], "disclaimer": DISCLAIMER,
                "insight": None}

    structured_reports.sort(key=lambda r: parse_date(r["reportDate"]))
    current = next((r for r in structured_reports if r["reportId"] == str(current_report_id)),
                   structured_reports[-1])
    # trends use reports up to and including the selected one
    cut = parse_date(current["reportDate"])
    upto = [r for r in structured_reports if parse_date(r["reportDate"]) <= cut]
    trends = analyze_trends(upto)
    pat = run_patterns(current["results"], trends, patient)

    # timeline table
    timeline = {"dates": [r["reportDate"] for r in trends["reports"]],
                "reportIds": [r["reportId"] for r in trends["reports"]], "rows": []}
    for k in TIMELINE_KEYS:
        t = trends["parameters"].get(k)
        if not t:
            continue
        by_date = dict(zip(t["dates"], zip(t["values"], t["statuses"])))
        timeline["rows"].append({"key": k, "name": t["name"], "unit": t["unit"],   # already display form
                                 "cells": [{"value": by_date.get(d, (None, None))[0],
                                            "status": by_date.get(d, (None, None))[1]} for d in timeline["dates"]]})

    trend_list = [trends["parameters"][k] for k in TREND_ORDER if k in trends["parameters"]
                  and trends["parameters"][k]["points"] >= 2]
    notable = [t for t in trend_list if set(t["types"]) - {"stable"}]

    used_factors = []
    if patient["sex"]:
        used_factors.append({"label": "Sex", "value": patient["sex"],
                             "source": "Printed on your report" if patient.get("sexSource") == "report" else "Your profile",
                             "why": "Chooses the correct male/female reference ranges"})
    if patient["age"] is not None:
        used_factors.append({"label": "Age", "value": f"{patient['age']:g}", "source": "Your profile",
                             "why": "Age can change normal ranges and likely causes"})
    for p in pat["patterns"]:
        for line in p["patientContext"]:
            used_factors.append({"label": line.split(":")[0], "value": line.split(":", 1)[-1].strip(),
                                 "source": "Information you provided", "why": f"Relevant to: {p['title']}"})

    # One-screen summary for the Reports page (all reports, trends, patterns, screening models).
    # Never allowed to break the detailed analysis above.
    try:
        insight = build_insight(upto, patient, trends, pat["patterns"])
    except Exception as exc:  # noqa: BLE001
        logger.exception("Health insight failed")
        insight = {"available": False, "reason": f"Health insight unavailable: {exc}"}

    return {
        "insight": insight,
        "mode": trends["mode"],
        "reportCount": trends["reportCount"],
        "currentReportId": current["reportId"],
        "currentReportDate": current["reportDate"],
        "notes": trends["notes"],
        "timeline": timeline,
        "trends": notable if trends["mode"] != "single" else [],
        "stableTrends": [t["name"] for t in trend_list if set(t["types"]) <= {"stable"}],
        "persistentAbnormalities": trends["persistentAbnormalities"],
        "patterns": pat["patterns"],
        "patientFactorsUsed": used_factors,
        "additionalInformationWouldHelp": pat["additionalInformationWouldHelp"],
        "excluded": trends["excluded"],
        "disclaimer": DISCLAIMER,
    }
