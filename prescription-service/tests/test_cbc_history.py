"""Section A (current report) and Section B (trends + patterns) tests.

Run from prescription-service/:   python -m tests.test_cbc_history
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.blood.predictor import analyze_history, predict_blood_diseases  # noqa: E402
from app.blood.structured import build_structured  # noqa: E402
from app.blood.trends import analyze_parameter, build_series  # noqa: E402


def P(name, value, unit, ref="", raw=None, **kw):
    d = {"name": name, "value": float(value), "rawValue": raw or str(value), "unit": unit, "referenceText": ref}
    d.update(kw)
    return d


def report(rid, date, params, sex=None):
    return {"reportId": rid, "reportDate": date, "parameters": params, "patientSex": sex}


# Spec example: progressive iron-deficiency-type change over ~8 months
def iron_report(rid, date, hb, mcv, mch, mchc=32.5):
    return report(rid, date, [
        P("Hemoglobin", hb, "g/dL", "12.0 - 15.5"), P("MCV", mcv, "fL", "80 - 100"),
        P("MCH", mch, "pg", "27 - 32"), P("MCHC", mchc, "g/dL", "32 - 36"),
        P("WBC", 6.8, "10^3/uL", "4.0 - 10.0"), P("Platelets", 260, "10^3/uL", "150 - 410")])


IRON = [iron_report("r1", "2026-01-10", 13.2, 86, 29), iron_report("r2", "2026-04-12", 12.6, 84, 28),
        iron_report("r3", "2026-07-15", 11.8, 81, 27), iron_report("r4", "2026-09-18", 10.9, 78, 25, 31.2)]


# Spec example: eosinophil % above range, absolute count within range
def eos_report(rid, date, pct, ab, wbc=4.6):
    return report(rid, date, [
        P("Hemoglobin", 14.8, "g/dL", "13.0 - 17.0"), P("WBC", wbc, "10^3/uL", "4.0 - 10.0"),
        P("Eosinophils", pct, "%", "1 - 6"), P("Eosinophils Absolute", ab, "10^3/uL", "0.02 - 0.50"),
        P("Platelets", 220, "10^3/uL", "150 - 410")])


EOS = [eos_report("e1", "2026-02-01", 7.2, 0.31), eos_report("e2", "2026-05-01", 8.1, 0.34),
       eos_report("e3", "2026-08-20", 8.6, 0.39)]

FEMALE = {"sex": "female", "age": 34}


def pattern(b, pid):
    return next((p for p in b["patterns"] if p["id"] == pid), None)


# ─── SECTION A ────────────────────────────────────────────────────────────

def test_section_a_summary_and_attention():
    ps = [P("Hemoglobin", 15.2, "g/dL", "13.00 - 17.00"), P("MCHC", 30.6, "g/dL", "31.50 - 34.50"),
          P("Eosinophils", 8.6, "%", "1.00 - 6.00"), P("MPV", 12.2, "fL", "6.5 - 12.0"),
          P("WBC", 4.53, "thou/mm3", "4.00 - 10.00"), P("Platelet Count", 184, "thou/mm3", "150 - 410")]
    a = predict_blood_diseases(ps, gender="male")["currentReport"]
    assert a["title"] == "CBC Report Summary"
    assert a["counts"]["attention"] == 3
    names = [x["name"] for x in a["attention"]]
    assert set(names) == {"MCHC", "Eosinophils", "Mean Platelet Volume"}
    mchc = next(x for x in a["attention"] if x["name"] == "MCHC")
    assert mchc["status"] == "LOW" and mchc["referenceText"].startswith("31.5 - 34.5") and mchc["referenceFromReport"]
    assert "concentration of hemoglobin" in mchc["meaning"]
    assert "anemia" not in " ".join(x["meaning"] for x in a["attention"]).lower()   # no diagnosis in Section A
    assert [x["name"] for x in a["importantNormal"]][:2] == ["Hemoglobin", "Total Leukocyte Count (WBC)"]
    assert "score" not in a and "patterns" not in a                                  # no health score


def test_section_a_fallback_range_is_stated():
    a = predict_blood_diseases([P("MCV", 85, "fL")], gender="female")["currentReport"]
    line = a["allResults"][0]
    assert not line["referenceFromReport"]
    assert line["referenceNote"] == ("General reference range used because a laboratory-specific range "
                                     "was not available.")


def test_differential_rounding_is_accepted():
    ps = [P("WBC", 7.85, "x10^3/uL"), P("Neutrophils", 57, "%"), P("Lymphocytes", 34, "%"),
          P("Monocytes", 3.3, "%"), P("Eosinophils", 4.7, "%"), P("Basophils", 0.9, "%"),
          P("Neutrophils absolute", 4.47, "x10^3/uL")]
    r = build_structured(ps, "female")
    assert not any(x["flags"] for x in r), [(x["name"], x["flags"]) for x in r]   # 7.85x57% = 4.4745 ~ 4.47; sum 99.9


def test_one_abnormal_value_is_not_a_pattern():
    b = analyze_history([report("x", "2026-09-01", [P("MCHC", 31, "g/dL", "32 - 36"),
                                                     P("Hemoglobin", 14, "g/dL", "13 - 17")])], None, {"sex": "male"})
    assert b["patterns"] == []


# ─── TRENDS ───────────────────────────────────────────────────────────────

def _series(vals, status_ranges=(12, 15.5), key_name="Hemoglobin", unit="g/dL", start_month=1):
    reps = [report(f"t{i}", f"2026-{start_month + 2 * i:02d}-01",
                   [P(key_name, v, unit, f"{status_ranges[0]} - {status_ranges[1]}")]) for i, v in enumerate(vals)]
    series, _, _ = build_series([{"reportId": r["reportId"], "reportDate": r["reportDate"],
                                  "results": build_structured(r["parameters"], "female")} for r in reps])
    return analyze_parameter("HGB", series["HGB"])


def test_trend_types():
    t = _series([13.2, 12.6, 11.8, 10.9])
    assert t["direction"] == "decreasing" and "gradual_decrease" in t["types"]
    assert "persistent_abnormal" in t["types"] and 5 <= t["durationDays"] / 30.4 <= 7
    assert "increasing" == _series([12.2, 12.9, 13.6, 14.4])["direction"]
    assert "fluctuating" in _series([13.8, 12.4, 14.0, 12.3])["types"]
    assert "stable" in _series([13.1, 13.2, 13.0, 13.1])["types"]
    assert "became_abnormal" in _series([13.4, 13.3, 11.0])["types"]
    assert "improved" in _series([11.1, 11.3, 13.2])["types"]
    assert "stable_abnormal" in _series([11.0, 11.1, 11.0])["types"]
    sudden = _series([13.4, 13.3, 13.4, 10.2])
    assert "sudden_change" in sudden["types"] and "gradual_decrease" not in sudden["types"]


def test_two_reports_basic_change_only():
    b = analyze_history(IRON[-2:], None, FEMALE)
    assert b["mode"] == "pair" and any("two reports" in n for n in b["notes"])
    assert all(p["strength"] != "Strong" for p in b["patterns"])


def test_single_report_no_longitudinal_claims():
    b = analyze_history(IRON[-1:], None, FEMALE)
    assert b["mode"] == "single" and b["trends"] == []
    assert any("More CBC reports over time" in n for n in b["notes"])
    p = pattern(b, "iron_deficiency_type")
    assert p and p["strength"] in ("Weak", "Moderate") and p["basedOn"] == "Current report only"


def test_old_reports_are_not_used():
    old = iron_report("old", "2021-01-01", 16.0, 95, 33)
    b = analyze_history([old] + IRON, None, FEMALE)
    assert b["reportCount"] == 4 and "old" not in b["timeline"]["reportIds"]


def test_units_are_compared_on_the_same_scale():
    a = report("a", "2026-03-01", [P("Total WBC count", 7800, "cumm", "4000 - 11000")])
    b_ = report("b", "2026-06-01", [P("WBC", 8.1, "x10^9/L", "4.0 - 10.0")])
    b = analyze_history([a, b_], None, {"sex": "male"})
    row = next(r for r in b["timeline"]["rows"] if r["key"] == "WBC")
    assert [c["value"] for c in row["cells"]] == [7.8, 8.1]                    # not 7800 vs 8.1


# ─── PATTERNS ─────────────────────────────────────────────────────────────

def test_iron_deficiency_type_pattern_over_time():
    b = analyze_history(IRON, None, {**FEMALE, "symptoms": ["tiredness"]})
    p = pattern(b, "iron_deficiency_type")
    assert p and p["strength"] == "Strong" and p["medicalTitle"] == "Possible iron-deficiency-type anemia pattern"
    joined = " ".join(p["why"])
    for s in ("13.2 → 12.6 → 11.8 → 10.9", "86 → 84 → 81 → 78", "29 → 28 → 27 → 25"):
        assert s in joined, s
    assert any("Ferritin" in h for h in p["helpfulInformation"])
    assert "Symptoms you reported: tiredness" in p["patientContext"]
    assert any("RDW" in m for m in p["missingInformation"])
    assert "not a confirmed diagnosis" in p["caution"]
    assert "you have" not in (p["whatThisMeans"] + p["whatMightBeHappening"]).lower()
    assert sum(x["points"] for x in p["scoreBreakdown"]) == p["score"]


def test_developing_pattern_while_hb_still_in_range():
    reps = [iron_report("d1", "2026-01-10", 14.6, 90, 31), iron_report("d2", "2026-04-12", 13.9, 86, 29.5),
            iron_report("d3", "2026-07-15", 13.2, 82, 28), iron_report("d4", "2026-09-18", 12.6, 79, 26.5)]
    p = pattern(analyze_history(reps, None, FEMALE), "iron_deficiency_type")
    assert p and "developing" in p["medicalTitle"].lower() and "starting" in p["title"]


def test_eosinophil_percentage_vs_absolute():
    b = analyze_history(EOS, None, {"sex": "male", "age": 28, "allergies": ["dust mite"]})
    p = pattern(b, "eosinophil")
    assert p["medicalTitle"] == "Persistent elevation in eosinophil percentage"
    assert p["strength"] in ("Weak", "Moderate")
    assert any("absolute eosinophil count is within" in c for c in p["contradicting"])
    assert any("dust mite" in c for c in p["patientContext"])
    assert "does not identify the cause" in p["whatThisMeans"]
    # absolute count also high -> stronger, different title
    # (absolute = WBC x % - consistent data, otherwise validation rightly flags it)
    hi = [eos_report("h1", "2026-02-01", 9.5, 0.62, 6.5), eos_report("h2", "2026-05-01", 10.1, 0.71, 7.0),
          eos_report("h3", "2026-08-20", 11.0, 0.80, 7.3)]
    p2 = pattern(analyze_history(hi, None, {"sex": "male"}), "eosinophil")
    assert p2["medicalTitle"] == "Persistently raised eosinophil count" and p2["score"] > p["score"]


def test_persistent_platelets_need_repeat_reports():
    low = lambda rid, d: report(rid, d, [P("Platelets", 110, "10^3/uL", "150 - 410"), P("Hemoglobin", 14, "g/dL", "13-17")])
    assert pattern(analyze_history([low("a", "2026-08-01")], None, {"sex": "male"}), "thrombocytopenia") is None
    b = analyze_history([low("a", "2026-03-01"), low("b", "2026-06-01"), low("c", "2026-09-01")], None, {"sex": "male"})
    assert pattern(b, "thrombocytopenia") is not None


def test_suspect_values_excluded_and_listed():
    reps = [dict(r) for r in IRON]
    reps[-1] = iron_report("r4", "2026-09-18", 10.9, 78, 25, 31.2)
    reps[-1]["parameters"].append(P("Monocytes", 83, "%", "2 - 8", raw="83"))
    reps[-1]["parameters"] += [P("Neutrophils", 58, "%", "40-60"), P("Lymphocytes", 37, "%", "20-40"),
                               P("Eosinophils", 2, "%", "1-4")]
    b = analyze_history(reps, None, FEMALE)
    assert any(e["parameter"] == "Monocytes" and e["reportDate"] == "2026-09-18" for e in b["excluded"])
    assert not any("MONOp" in p["keys"] for p in b["patterns"])


def test_patient_information_is_not_invented():
    b = analyze_history(IRON, None, FEMALE)
    labels = [f["label"] for f in b["patientFactorsUsed"]]
    assert labels == ["Sex", "Age"]                           # nothing the user didn't provide
    assert any("symptoms" in x.lower() for x in b["additionalInformationWouldHelp"])


def test_sex_from_report_used_when_profile_missing():
    reps = [dict(r, patientSex="female") for r in IRON]
    b = analyze_history(reps, None, {})
    assert b["patientFactorsUsed"][0]["source"] == "Printed on your report"
    assert pattern(b, "iron_deficiency_type") is not None


def test_unknown_sex_does_not_create_anemia_pattern():
    reps = [report(f"u{i}", d, [P("Hemoglobin", hb, "g/dL", "M: 13-17 F: 11.5-15.5"), P("MCV", 88, "fL", "80-100")])
            for i, (d, hb) in enumerate([("2026-02-01", 12.2), ("2026-05-01", 12.1), ("2026-08-01", 12.0)])]
    b = analyze_history(reps, None, {})
    assert not any(p["id"] in ("iron_deficiency_type", "normocytic", "macrocytic") for p in b["patterns"])
    assert any("sex" in x.lower() for x in b["additionalInformationWouldHelp"])


if __name__ == "__main__":
    tests = [(n, f) for n, f in sorted(globals().items()) if n.startswith("test_") and callable(f)]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print(f"PASS  {name}")
        except AssertionError as e:
            failed += 1
            print(f"FAIL  {name}: {e}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"ERROR {name}: {type(e).__name__}: {e}")
    print(f"\n{len(tests) - failed}/{len(tests)} passed")
    sys.exit(1 if failed else 0)
