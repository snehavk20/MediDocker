"""Tests for the one-screen health summary (app/blood/insight.py + setpoint.py).

Run from prescription-service/:   python -m tests.test_health_insight
"""

from __future__ import annotations

import logging
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
logging.disable(logging.INFO)

from app.blood.predictor import analyze_history  # noqa: E402
from app.blood.setpoint import is_real_change, rcv_pct  # noqa: E402


def P(name, value, unit, ref=""):
    return {"name": name, "value": float(value), "rawValue": str(value), "unit": unit, "referenceText": ref}


def rep(rid, date, hb, wbc, plt, rbc, hct, mcv, rdw=None, drop=()):
    params = [
        P("Hemoglobin", hb, "g/dL", "12.0 - 15.5"), P("Total WBC count", wbc, "10^3/uL", "4.0 - 11.0"),
        P("Platelet count", plt, "10^3/uL", "150 - 450"), P("RBC count", rbc, "10^6/uL", "4.0 - 5.2"),
        P("PCV", hct, "%", "36 - 46"), P("MCV", mcv, "fL", "80 - 100"),
    ]
    if rdw is not None:
        params.append(P("RDW", rdw, "%", "11.5 - 14.5"))
    return {"reportId": rid, "reportDate": date, "parameters": [p for p in params if p["name"] not in drop]}


def insight(reports, current=None):
    return analyze_history(reports, current, {"sex": "female", "age": 30})["insight"]


IRON = [rep("a", "2026-02-01", 12.8, 7, 300, 4.5, 39, 84, 13.5), rep("b", "2026-05-01", 11.6, 7, 320, 4.2, 35, 78, 14.8),
        rep("c", "2026-08-01", 10.4, 7, 340, 3.9, 31, 71, 16.2)]
HEALTHY = [rep("a", "2026-02-01", 13.9, 7, 280, 4.7, 41, 90), rep("b", "2026-05-01", 14.0, 7.2, 270, 4.7, 42, 90),
           rep("c", "2026-08-01", 13.8, 6.9, 290, 4.6, 41, 89)]


def test_rcv_separates_noise_from_real_change():
    assert 7.5 < rcv_pct("HGB") < 8.5
    assert not is_real_change("HGB", 13.0, 12.2) and is_real_change("HGB", 13.0, 11.8)


def test_iron_trend_shows_falling_hemoglobin_and_iron_pattern():
    i = insight(IRON)
    assert i["available"] and i["mode"] == "trend" and i["status"]["level"] == "watch"
    hb = next(c for c in i["changing"] if c["key"] == "HGB")
    assert hb["headline"] == "falling" and hb["realChange"] and hb["ifContinues"]
    assert len(i["changing"]) <= 3 and all(c["key"] not in ("HCT", "RBC") for c in i["changing"])
    p = i["pointsTo"][0]
    assert p["id"] == "iron_deficiency_type" and p["certainty"] in ("Clear pattern", "Early sign")
    assert p["why"] and p["confirmTest"].startswith("Ferritin")
    assert any("ferritin" in t["text"].lower() for t in i["todo"]) and i["warningSigns"]


def test_healthy_profile_is_all_steady_with_no_patterns():
    i = insight(HEALTHY)
    assert i["status"]["level"] == "good" and i["changing"] == [] and i["pointsTo"] == []
    assert i["steady"] and "Hemoglobin" in i["steady"]
    assert i["todo"][-1]["recheckInDays"] == 365


def test_small_wobble_is_not_shown_as_a_change():
    i = insight([rep("a", "2026-02-01", 13.5, 7, 280, 4.7, 41, 90), rep("b", "2026-05-01", 13.1, 7.4, 265, 4.6, 40, 89)])
    assert i["changing"] == [] and i["status"]["level"] == "good"


def test_drop_inside_lab_range_but_below_personal_normal_is_flagged():
    reps = [rep("a", "2025-06-01", 14.5, 7, 280, 4.8, 43, 90), rep("b", "2025-10-01", 14.4, 7, 280, 4.8, 43, 90),
            rep("c", "2026-02-01", 14.6, 7, 280, 4.8, 43, 90), rep("d", "2026-06-01", 13.1, 7, 280, 4.4, 39, 89)]
    i = insight(reps)
    hb = next(c for c in i["changing"] if c["key"] == "HGB")
    assert hb["personalNormal"] and hb["tone"] == "watch" and i["status"]["level"] == "watch"


def test_steady_fall_inside_range_gets_cautious_projection():
    reps = [rep("a", "2025-03-01", 15.0, 7, 280, 4.9, 44, 90), rep("b", "2025-07-01", 14.3, 7, 280, 4.8, 43, 90),
            rep("c", "2025-11-01", 13.6, 7, 280, 4.6, 41, 90), rep("d", "2026-03-01", 12.9, 7, 280, 4.4, 39, 90)]
    hb = next(c for c in insight(reps)["changing"] if c["key"] == "HGB")
    assert hb["projection"] and "may go below the normal range" in hb["projection"]


def test_single_report_lists_out_of_range_and_asks_for_history():
    i = insight([rep("a", "2026-08-01", 13.5, 2.9, 55, 4.6, 43, 89)])
    assert i["mode"] == "single" and i["changing"] == []
    assert {c["key"] for c in i["outOfRange"]} >= {"PLT", "WBC"}
    assert i["footer"]["moreReports"]


def test_two_reports_have_no_projection_or_personal_normal():
    i = insight(IRON[1:])
    assert i["mode"] == "pair"
    assert all(c["projection"] is None and c["personalNormal"] is None for c in i["changing"])


def test_recovery_is_shown_as_improving():
    rec = [rep("a", "2026-02-01", 9.5, 7, 300, 3.4, 29, 70), rep("b", "2026-05-01", 11.0, 7, 300, 3.9, 33, 76),
           rep("c", "2026-08-01", 12.6, 7, 290, 4.3, 37, 82)]
    i = insight(rec)
    hb = next(c for c in i["changing"] if c["key"] == "HGB")
    assert hb["headline"] == "improving" and hb["tone"] == "good"


def test_critical_values_mean_see_doctor():
    i = insight([rep("a", "2026-08-01", 6.2, 2.4, 40, 2.4, 20, 88)])
    assert i["status"]["level"] == "see_doctor" and i["alerts"]
    assert i["todo"][0]["kind"] == "doctor"


def test_suspect_value_is_not_used():
    i = insight([rep("a", "2026-08-01", 83, 7, 300, 4.6, 41, 90)])     # decimal lost from 8.3
    assert i["needsCheck"] >= 1 and all(c["key"] != "HGB" for c in i["outOfRange"]) and not i["alerts"]


def test_no_made_up_disease_lists_in_output():
    import json

    text = json.dumps(insight(IRON)).lower()
    for banned in ("leukemia", "thalassemia", "myelodysplastic", "dengue", "match\": "):
        assert banned not in text


def test_simple_view_is_short_and_consistent():
    s = insight(IRON)["simple"]
    assert [x["id"] for x in s["systems"]] == ["oxygen", "immunity", "clotting"]
    assert s["systems"][0]["word"] == "Low" and s["systems"][1]["word"] == "Good"
    sp = s["pattern"]          # the pattern is shown FIRST, in plain words, with its evidence and test
    assert sp["title"] == "Your iron may be running low" and sp["test"].startswith("Ferritin")
    assert len(sp["evidence"]) >= 2 and "not a diagnosis" in sp["note"]
    assert s["hero"]["title"] == "One thing to check"
    assert all(w["kind"] != "pattern" for w in s["worthKnowing"]) and len(s["worthKnowing"]) <= 2
    assert all("Hemoglobin" not in w["title"] for w in s["worthKnowing"])   # no repeat of the evidence
    assert s["nextStep"]["main"]["text"].lower().startswith("get a ferritin") and s["nextStep"]["doctor"]
    assert s["sinceLast"]["worse"] >= 1
    h = insight(HEALTHY)["simple"]
    assert h["hero"]["level"] == "good" and h["hero"]["normal"] == h["hero"]["total"]
    assert h["pattern"] is None and h["worthKnowing"] == [] and h["sinceLast"]["worse"] == 0 and "All values normal" in h["goodNews"]


TESTS = [v for k, v in dict(globals()).items() if k.startswith("test_")]

if __name__ == "__main__":
    ok = 0
    for t in TESTS:
        try:
            t()
            print(f"PASS  {t.__name__}")
            ok += 1
        except Exception as e:  # noqa: BLE001
            import traceback

            traceback.print_exc()
            print(f"FAIL  {t.__name__}: {e!r}")
    print(f"\n{ok}/{len(TESTS)} passed")
    sys.exit(0 if ok == len(TESTS) else 1)
