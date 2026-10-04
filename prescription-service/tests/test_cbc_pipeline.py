"""CBC analysis regression tests.

Run (from prescription-service/):
    python -m tests.test_cbc_pipeline          # no extra packages needed
    python -m pytest tests/test_cbc_pipeline.py  # if pytest is installed

Covers unit normalization, report reference ranges (incl. sex-specific),
validation of OCR misreads, deterministic LOW/NORMAL/HIGH classification and
the clinical pattern rules. OCR-on-image tests run only when tesseract is
available (they use it as a stand-in engine for the production parser).
"""

from __future__ import annotations

import copy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from app.blood.predictor import analyze_history, predict_blood_diseases  # noqa: E402
from app.blood.reference import parse_reference_text  # noqa: E402
from app.blood.structured import build_structured  # noqa: E402
from app.blood.units import to_canonical  # noqa: E402
from app.cbc.ocr_extract import parse_number  # noqa: E402


def P(name, value, unit, ref="", raw=None):
    return {"name": name, "value": float(value), "rawValue": raw if raw is not None else str(value),
            "unit": unit, "referenceText": ref}


# Test report 1 (= project sample backend/uploads1/1782362868998-report.jpg)
CASE1 = [
    P("Hemoglobin (Hb)", 11.8, "g/dL", "♂: 13.0 - 17.0\n♀: 11.5 - 15.5"),
    P("Red Blood Cells (RBCs)", 4.2, "10^12/L", "4.5 - 6.1"),
    P("Hematocrit (Hct)", 34, "%", "♂: 40 - 55\n♀: 36 - 48"),
    P("MCV", 82, "fL", "80 - 100"),
    P("MCH", 27, "pg", "27 - 31"),
    P("MCHC", 31, "g/dL", "32 - 36"),
    P("Platelet Count", 216, "10^9/L", "150 - 400"),
    P("WBC", 8.3, "10^9/L", "4.0 - 10.0"),
    P("Neutrophils", 58, "%", "40 - 60"),
    P("Lymphocytes", 37, "%", "20 - 40"),
    P("Monocytes", 3, "%", "02 - 08", raw="03"),
    P("Eosinophils", 2, "%", "01 - 04", raw="02"),
]

# Test report 2 (no reference ranges supplied -> labelled defaults)
CASE2 = [
    P("WBC", 7.85, "x10^3/µL"), P("Neutrophils", 57, "%"), P("Lymphocytes", 34, "%"),
    P("Monocytes", 3.3, "%"), P("Eosinophils", 4.7, "%"), P("Basophils", 0.9, "%"),
    P("Neutrophils absolute", 4.47, "x10^3/µL"), P("Lymphocytes absolute", 2.67, "x10^3/µL"),
    P("Monocytes absolute", 0.26, "x10^3/µL"), P("Basophils absolute", 0.07, "x10^3/µL"),
    P("Eosinophils absolute", 0.37, "x10^3/µL"), P("RBC", 4.62, "x10^6/µL"),
    P("Hemoglobin", 12.9, "g/dL"), P("Hematocrit", 39.4, "%"), P("MCV", 85.3, "fL"),
    P("MCH", 27.9, "pg"), P("MCHC", 32.7, "g/dL"), P("RDW", 13, "%"), P("Platelets", 254, "x10^3/µL"),
]

NORMAL_CBC = [
    P("Hemoglobin", 14.5, "g/dL", "13.0 - 17.0"), P("RBC", 5.0, "mill/cumm", "4.5 - 5.5"),
    P("PCV", 44, "%", "40 - 50"), P("MCV", 88, "fL", "83 - 101"), P("MCH", 29, "pg", "27 - 32"),
    P("MCHC", 33, "g/dL", "31.5 - 34.5"), P("RDW", 13, "%", "11.6 - 14.0"),
    P("Total WBC count", 7000, "cumm", "4000 - 11000"), P("Neutrophils", 60, "%", "40 - 80"),
    P("Lymphocytes", 30, "%", "20 - 40"), P("Monocytes", 6, "%", "2 - 10"),
    P("Eosinophils", 3, "%", "1 - 6"), P("Basophils", 1, "%", "<2"),
    P("Platelet Count", 250000, "cumm", "150000 - 410000"),
]


def by_key(results):
    return {r["key"]: r for r in results}


def ids(pred):
    return {c["id"] for c in pred["patterns"]}


def section_b(params, sex=None, age=None, history=()):
    """Section B for a current report (+ optional earlier reports: [(date, params)])."""
    reps = [{"reportId": f"h{i}", "reportDate": d, "parameters": ps} for i, (d, ps) in enumerate(history)]
    reps.append({"reportId": "cur", "reportDate": "2026-09-01", "parameters": params})
    return analyze_history(reps, "cur", {"sex": sex, "age": age})


def with_values(base, **raw_by_name):
    ps = copy.deepcopy(base)
    for p in ps:
        if p["name"] in raw_by_name:
            p["rawValue"] = raw_by_name[p["name"]]
            p["value"] = float(raw_by_name[p["name"]])
    return ps


ANEMIA_IDS = {"iron_deficiency_type", "macrocytic", "normocytic"}


# ─── 1. Units ─────────────────────────────────────────────────────────────

def test_wbc_units_are_equivalent():
    for v, u in [(8.3, "x10^9/L"), (8.3, "× 10⁹/L"), (8.3, "10^3/µL"), (8300, "/µL"),
                 (8300, "cells/cumm"), (8.3, "K/uL"), (8.3, "thou/mm3"), (8.3, "10°9/L")]:
        got, info = to_canonical("WBC", v, u)
        assert abs(got - 8.3) < 1e-9, (v, u, got)
        # must come from actually parsing the unit, not from guessing by magnitude
        assert info["unitRecognized"] and not info["unitInferred"], (u, info)


def test_platelet_and_rbc_units():
    assert abs(to_canonical("PLT", 2.5, "lakhs/cumm")[0] - 250) < 1e-9
    assert abs(to_canonical("PLT", 150000, "cumm")[0] - 150) < 1e-9
    assert abs(to_canonical("RBC", 4.62, "x10^6/µL")[0] - 4.62) < 1e-9
    assert abs(to_canonical("RBC", 4.2, "x10^12/L")[0] - 4.2) < 1e-9
    for key, v, u in [("PLT", 216, "x10^9/L"), ("RBC", 4.62, "x10^6/µL"), ("RBC", 4.2, "x10^12/L"),
                      ("PLT", 2.5, "lakhs/cumm")]:
        assert not to_canonical(key, v, u)[1]["unitInferred"], (key, u)


# ─── 2. Numbers are never transformed ────────────────────────────────────

def test_number_parsing_keeps_decimals_and_leading_zeros():
    for text, value, raw in [("03", 3, "03"), ("3.3", 3.3, "3.3"), ("0.9", 0.9, "0.9"),
                             ("02", 2, "02"), ("H 8.60", 8.6, "8.60"), ("4,5", 4.5, "4,5"),
                             ("2,50,000", 250000, "2,50,000")]:
        v, r, _ = parse_number(text)
        assert abs(v - value) < 1e-9 and r == raw, (text, v, r)
    assert parse_number("13.0 - 17.0") is None


# ─── 3. Reference ranges ─────────────────────────────────────────────────

def test_reference_parsing():
    assert parse_reference_text("M: 13.0-17.0 F: 11.5-15.5")["female"] == (11.5, 15.5)
    assert parse_reference_text("♂: 13.0 - 17.0\n♀: 11.5 - 15.5")["male"] == (13.0, 17.0)
    r = parse_reference_text("<2.00")
    assert (r["low"], r["high"]) == (0.0, 2.0)
    r = parse_reference_text("- 31.50 34.50")          # OCR split the range
    assert (r["low"], r["high"]) == (31.5, 34.5)


def test_report_range_used_not_hardcoded():
    # Hb 12.5 is NORMAL with a 12.0-16.0 range and LOW with 13.0-17.0
    a = by_key(build_structured([P("Hemoglobin", 12.5, "g/dL", "12.0 - 16.0")], "male"))["HGB"]
    b = by_key(build_structured([P("Hemoglobin", 12.5, "g/dL", "13.0 - 17.0")], "male"))["HGB"]
    assert a["status"] == "NORMAL" and a["referenceSource"] == "report"
    assert b["status"] == "LOW"


def test_default_range_is_labelled():
    r = by_key(build_structured([P("MCV", 85, "fL")], "female"))["MCV"]
    assert r["referenceSource"] == "default" and r["status"] == "NORMAL"


def test_sex_specific_hemoglobin():
    male = by_key(build_structured(CASE1, "male"))["HGB"]
    female = by_key(build_structured(CASE1, "female"))["HGB"]
    unknown = by_key(build_structured(CASE1, None))["HGB"]
    assert (male["status"], male["referenceLow"]) == ("LOW", 13.0)
    assert (female["status"], female["referenceLow"]) == ("NORMAL", 11.5)
    assert unknown["status"] == "UNCERTAIN"


# ─── 4. Test report 1 ────────────────────────────────────────────────────

def test_case1_classification():
    r = by_key(build_structured(CASE1, "male"))
    expected = {"HGB": "LOW", "RBC": "LOW", "HCT": "LOW", "MCV": "NORMAL", "MCH": "NORMAL",
                "MCHC": "LOW", "PLT": "NORMAL", "WBC": "NORMAL", "NEUTp": "NORMAL",
                "LYMp": "NORMAL", "MONOp": "NORMAL", "EOSp": "NORMAL"}
    for k, st in expected.items():
        assert r[k]["status"] == st, (k, r[k]["status"])
        assert not r[k]["suspect"], k
    assert r["WBC"]["normalizedValue"] == 8.3                  # not 8, not 8300 vs 4000-11000
    assert r["MONOp"]["value"] == 3 and r["MONOp"]["rawValue"] == "03"


def test_case1_patterns():
    male = section_b(CASE1, "male", 31)
    # low Hb (male range) + normal MCV + low MCHC => normocytic with PALER cells, never "normochromic"
    c = [x for x in male["patterns"] if x["id"] == "normocytic"]
    assert c and "paler" in c[0]["medicalTitle"].lower(), male["patterns"]
    assert all("normochromic" not in x["medicalTitle"].lower() for x in male["patterns"])
    assert c[0]["strength"] != "Strong"                                     # single report
    female = section_b(CASE1, "female", 31)
    assert not (ids(female) & ANEMIA_IDS), female["patterns"]             # Hb 11.8 is normal for women
    # Section A never contains disease/pattern logic
    a = predict_blood_diseases(CASE1, gender="male")
    assert "conditions" not in a and "patterns" not in a["currentReport"]


# ─── 5. Test report 2 ────────────────────────────────────────────────────

def test_case2_classification():
    r = by_key(build_structured(CASE2, None))
    assert r["WBC"]["status"] == "NORMAL" and r["WBC"]["normalizedValue"] == 7.85
    assert r["MONOp"]["value"] == 3.3 and r["MONOp"]["status"] == "NORMAL"
    assert r["BASOp"]["value"] == 0.9
    assert not any(x["suspect"] for x in r.values())
    assert all(x["referenceSource"].startswith("default") for x in r.values())


def test_case2_no_anemia_from_hb_below_13_alone():
    for sex in (None, "male", "female"):
        pred = section_b(CASE2, sex)
        assert not (ids(pred) & ANEMIA_IDS), (sex, pred["patterns"])


# ─── 6. Validation of OCR misreads ───────────────────────────────────────

def test_monocyte_03_read_as_83_is_flagged():
    r = by_key(build_structured(with_values(CASE1, Monocytes="83"), "male"))["MONOp"]
    assert r["suspect"] and r["suggestedValue"] == 3.0 and r["extractionConfidence"] < 0.6


def test_monocyte_33_read_as_33_is_flagged():
    r = by_key(build_structured(with_values(CASE2, Monocytes="33"), None))
    assert r["MONOp"]["suspect"] and r["MONOp"]["suggestedValue"] == 3.3
    assert not r["NEUTp"]["suspect"]                     # only the culprit is flagged


def test_lost_decimal_in_absolute_count_is_flagged():
    r = by_key(build_structured(with_values(CASE2, **{"Lymphocytes absolute": "267"}), None))["LYM_abs"]
    assert r["suspect"] and r["suggestedValue"] == 2.67


def test_unreadable_unit_with_lost_decimal_is_flagged():
    # Found on a second tesseract version: '2.67' read as '267' AND unit garbled
    r = by_key(build_structured([P("Lymphocytes Absolute", 267, "1LO*3/uL")], "female"))["LYM_abs"]
    assert r["suspect"] and r["suggestedValue"] == 2.67
    ok = by_key(build_structured([P("Total WBC", 7850, "")], "female"))["WBC"]   # unambiguous
    assert not ok["suspect"] and ok["normalizedValue"] == 7.85


def test_incomplete_count_unit_does_not_crash():
    # Crash seen in the app: RBC 5.2 with unit "cumm" ("mill/" lost) and range 4.0-5.2
    r = by_key(build_structured([P("Total RBC count", 5.2, "cumm", "4.0 - 5.2")], "male"))["RBC"]
    assert r["status"] == "NORMAL" and abs(r["normalizedValue"] - 5.2) < 1e-9
    # odd inputs must never raise: one bad value can't take down the whole report
    junk = [P("RBC", 0, "cumm", "4.0-5.2"), P("WBC", 1e-9, "x", "0-0"), P("Hemoglobin", 0.0001, "", "1e-5 - 2"),
            P("Platelets", 999999999, "10^12/L", "150-400"), P("MCV", 85, "fL", "-")]
    predict_blood_diseases(junk + CASE1, gender="male")


def test_wbc_83_read_for_8_3_is_flagged():
    r = by_key(build_structured(with_values(CASE1, WBC="83"), "male"))["WBC"]
    assert r["suspect"] and r["suggestedValue"] == 8.3


def test_differential_sum_check():
    r = by_key(build_structured(with_values(CASE1, Neutrophils="88"), "male"))
    assert r["NEUTp"]["suspect"] and r["NEUTp"]["suggestedValue"] == 58.0


def test_percentage_over_100_and_impossible_values():
    r = by_key(build_structured([P("Lymphocytes", 140, "%"), P("Hemoglobin", 152, "g/dL", "13-17")], "male"))
    assert r["LYMp"]["suspect"] and "percent_out_of_range" in r["LYMp"]["flags"]
    assert r["HGB"]["suspect"] and r["HGB"]["suggestedValue"] == 15.2


def test_suspect_values_not_used_for_patterns():
    pred = predict_blood_diseases(with_values(CASE1, Monocytes="83"), gender="male")
    assert "Monocytes" in pred["excludedParameters"]
    assert any(l["name"] == "Monocytes" for l in pred["currentReport"]["needsVerification"])
    b = section_b(with_values(CASE1, Monocytes="83"), "male")
    assert any(e["parameter"] == "Monocytes" for e in b["excluded"])
    assert not any("MONOp" in p["keys"] for p in b["patterns"])


def test_duplicate_conflict_flagged():
    r = by_key(build_structured([P("Hemoglobin", 12.5, "g/dL", "13-17"), P("Hb", 15.2, "g/dL", "13-17")], "male"))
    assert "duplicate_conflict" in r["HGB"]["flags"] and r["HGB"]["suspect"]


def test_user_verified_value_is_trusted():
    ps = with_values(CASE1, Monocytes="83")
    for p in ps:
        if p["name"] == "Monocytes":
            p["userVerified"] = True
    r = by_key(build_structured(ps, "male"))["MONOp"]
    assert not r["suspect"] and r["extractionConfidence"] == 1.0


# ─── 7. Other patterns ───────────────────────────────────────────────────

def test_normal_cbc_has_no_findings():
    pred = predict_blood_diseases(NORMAL_CBC, gender="male")
    assert all(r["status"] == "NORMAL" for r in pred["results"])
    assert pred["currentReport"]["attention"] == []
    assert section_b(NORMAL_CBC, "male")["patterns"] == []


def test_low_hemoglobin_microcytic():
    ps = [P("Hemoglobin", 9.1, "g/dL", "12.0 - 15.5"), P("MCV", 68, "fL", "80 - 100"),
          P("MCH", 21, "pg", "27 - 32"), P("MCHC", 30, "g/dL", "32 - 36"), P("RBC", 4.1, "mill/cumm", "4.0 - 5.2"),
          P("RDW", 17.5, "%", "11.5 - 14.5")]
    pred = section_b(ps, "female")
    assert "iron_deficiency_type" in ids(pred)


def test_missing_rdw_lowers_confidence():
    ps = [P("Hemoglobin", 9.1, "g/dL", "12.0 - 15.5"), P("MCV", 68, "fL", "80 - 100"),
          P("MCH", 21, "pg", "27 - 32"), P("MCHC", 30, "g/dL", "32 - 36"), P("RBC", 4.1, "mill/cumm", "4.0 - 5.2")]
    with_rdw = section_b(ps + [P("RDW", 17.5, "%", "11.5 - 14.5")], "female")
    without = section_b(ps, "female")
    a = [c for c in with_rdw["patterns"] if c["id"] == "iron_deficiency_type"][0]
    b = [c for c in without["patterns"] if c["id"] == "iron_deficiency_type"][0]
    assert b["score"] < a["score"] and any("RDW" in x for x in b["missingInformation"])


def test_high_and_low_differentials():
    ps = [P("WBC", 15.2, "10^9/L", "4.0 - 10.0"), P("Neutrophils", 85, "%", "40 - 75"),
          P("Lymphocytes", 10, "%", "20 - 40"), P("Monocytes", 4, "%", "2 - 8"), P("Eosinophils", 1, "%", "1 - 4")]
    r = by_key(build_structured(ps, "male"))
    assert r["NEUTp"]["status"] == "HIGH" and r["LYMp"]["status"] == "LOW"
    # one report, one raised count -> shown in Section A, but NOT a Section B pattern
    assert "leukocytosis" not in ids(section_b(ps, "male"))
    # the same finding in 3 consecutive reports -> persistent pattern
    hist = [("2026-03-01", ps), ("2026-06-01", ps)]
    assert "leukocytosis" in ids(section_b(ps, "male", history=hist))


def test_low_mchc_classification():
    r = by_key(build_structured([P("MCHC", 31, "g/dL", "32 - 36")], "male"))["MCHC"]
    assert r["status"] == "LOW"


def test_score_is_labelled_as_pattern_match():
    pred = section_b(CASE1, "male")
    c = pred["patterns"][0]
    assert c["strength"] in ("Weak", "Moderate", "Strong")
    assert "not the probability" in c["scoreNote"].lower()
    assert sum(x["points"] for x in c["scoreBreakdown"]) == c["score"]      # explainable score
    assert "not a diagnosis" in pred["disclaimer"].lower()


# ─── 8. OCR on real images (tesseract stands in for PaddleOCR) ───────────

def _tesseract_available():
    try:
        import pytesseract  # noqa: F401
        from shutil import which
        return which("tesseract") is not None
    except ImportError:
        return False


def test_ocr_rendered_reports():
    if not _tesseract_available():
        print("   (skipped: tesseract not installed)")
        return
    from tests.render_reports import CASE1_ROWS, CASE2_ROWS, degrade, render
    from tests.tesseract_harness import run_image
    from app.blood.structured import key_for
    fx = os.path.join(HERE, "fixtures")
    os.makedirs(fx, exist_ok=True)
    for name, rows, header in [("case1", CASE1_ROWS, "Age / Sex : 31 Years / Male"),
                               ("case2", CASE2_ROWS, "Age : 40 Years     Sex : Female")]:
        clean = os.path.join(fx, f"{name}_clean.png")
        if not os.path.exists(clean):
            degrade(render(rows, header, clean), os.path.join(fx, f"{name}_small.jpg"))
        truth = {key_for(n, u): float(v) for n, v, u, _ in rows}
        # clean image: every value read exactly, sex taken from the report header
        params, _, patient = run_image(clean)
        got = {p["key"]: p["value"] for p in params}
        assert got == truth, (name, {k: (truth.get(k), got.get(k)) for k in truth if truth.get(k) != got.get(k)})
        assert patient["patientSex"] in ("male", "female")
        # degraded image: every value that was misread must be flagged
        params, _, patient = run_image(os.path.join(fx, f"{name}_small.jpg"))
        res = build_structured(params, patient["patientSex"])
        for r in res:
            if abs(r["value"] - truth[r["key"]]) > 1e-9:
                assert r["suspect"], (name, r["name"], r["rawValue"], "misread not flagged")


# ─── runner ──────────────────────────────────────────────────────────────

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
