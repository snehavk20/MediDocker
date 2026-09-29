"""Tests for the simple Reports-page insight (app/blood/insight.py).

Run from prescription-service/:   python -m tests.test_health_insight
"""

from __future__ import annotations

import logging
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
logging.disable(logging.INFO)

from app.blood.predictor import analyze_history  # noqa: E402


def P(name, value, unit, ref=""):
    return {"name": name, "value": float(value), "rawValue": str(value), "unit": unit, "referenceText": ref}


def rep(rid, date, hb, wbc, plt, rbc, hct, mcv, drop=()):
    params = [
        P("Hemoglobin", hb, "g/dL", "12.0 - 15.5"), P("Total WBC count", wbc, "10^3/uL", "4.0 - 11.0"),
        P("Platelet count", plt, "10^3/uL", "150 - 450"), P("RBC count", rbc, "10^6/uL", "4.0 - 5.2"),
        P("PCV", hct, "%", "36 - 46"), P("MCV", mcv, "fL", "80 - 100"),
    ]
    return {"reportId": rid, "reportDate": date, "parameters": [p for p in params if p["name"] not in drop]}


def insight(reports, current=None):
    return analyze_history(reports, current, {"sex": "female", "age": 30})["insight"]


IRON = [rep("a", "2026-02-01", 12.8, 7, 300, 4.5, 39, 84), rep("b", "2026-05-01", 11.6, 7, 320, 4.2, 35, 78),
        rep("c", "2026-08-01", 10.4, 7, 340, 3.9, 31, 71)]
HEALTHY = [rep("a", "2026-02-01", 13.9, 7, 280, 4.7, 41, 90), rep("b", "2026-05-01", 14.0, 7.2, 270, 4.7, 42, 90),
           rep("c", "2026-08-01", 13.8, 6.9, 290, 4.6, 41, 89)]


def test_iron_trend_matches_iron_group_and_projects():
    i = insight(IRON)
    assert i["available"] and i["trend"]["mode"] == "trend"
    assert i["trend"]["overall"] == "worsening"
    assert i["match"]["id"] == "iron_type"
    assert i["match"]["conditions"][0]["name"] == "Iron Deficiency Anemia"
    assert i["heading"]["available"] and i["heading"]["sentence"]
    assert i["advice"]["diet"]["eat"] and i["advice"]["exercise"]


def test_healthy_profile_is_normal_without_disease_names():
    i = insight(HEALTHY)
    assert i["tone"] == "good"
    assert i["match"]["id"] == "normal"
    assert i["match"]["conditions"] == []
    assert i["glance"]["abnormal"] == []


def test_single_report_has_no_trend_or_projection():
    i = insight([rep("a", "2026-08-01", 13.5, 2.9, 55, 4.6, 43, 89)])
    assert i["trend"]["mode"] == "single" and i["trend"]["rows"] == []
    assert not i["heading"]["available"]
    assert i["match"]["id"] == "low_platelets"


def test_two_reports_show_change_but_no_projection():
    i = insight(IRON[1:])
    assert i["trend"]["mode"] == "pair"
    assert not i["heading"]["available"]


def test_only_last_three_reports_are_used():
    old = rep("z", "2025-11-01", 9.0, 7, 300, 3.5, 30, 70)
    i = insight([old] + IRON)
    assert [r["reportId"] for r in i["trend"]["reportsUsed"]] == ["a", "b", "c"]
    assert all(len(r["values"]) == 3 for r in i["trend"]["rows"])


def test_selected_report_is_the_latest_in_window():
    i = insight(IRON, current="b")
    assert [r["reportId"] for r in i["trend"]["reportsUsed"]] == ["a", "b"]


def test_recovery_is_reported_as_improving():
    rec = [rep("a", "2026-02-01", 9.5, 7, 300, 3.4, 29, 70), rep("b", "2026-05-01", 11.0, 7, 300, 3.9, 33, 76),
           rep("c", "2026-08-01", 12.4, 7, 290, 4.3, 37, 81)]
    i = insight(rec)
    assert i["trend"]["overall"] == "improving"
    assert "normal" in i["heading"]["sentence"]


def test_critical_values_mean_see_doctor_and_no_exercise_plan():
    i = insight([rep("a", "2026-08-01", 6.2, 2.4, 40, 2.4, 20, 88)])
    assert i["tone"] == "see_doctor" and i["alerts"]
    assert len(i["advice"]["exercise"]) == 1 and "doctor" in i["advice"]["exercise"][0]


def test_too_few_key_values_gives_no_match():
    r = rep("a", "2026-08-01", 10, 7, 300, 4, 30, 70, drop=("Total WBC count", "Platelet count", "RBC count"))
    i = insight([r])
    assert i["match"] is None and i["notes"]


def test_suspect_value_is_not_used():
    # Hb 83 (decimal lost from 8.3) must be flagged and excluded, not matched as a disease
    r = rep("a", "2026-08-01", 83, 7, 300, 4.6, 41, 90)
    i = insight([r])
    assert i["glance"]["needsCheck"] >= 1
    assert all(a["key"] != "HGB" for a in i["glance"]["abnormal"])


TESTS = [v for k, v in dict(globals()).items() if k.startswith("test_")]

if __name__ == "__main__":
    ok = 0
    for t in TESTS:
        try:
            t()
            print(f"PASS  {t.__name__}")
            ok += 1
        except AssertionError as e:
            print(f"FAIL  {t.__name__}: {e}")
    print(f"\n{ok}/{len(TESTS)} passed")
    sys.exit(0 if ok == len(TESTS) else 1)
