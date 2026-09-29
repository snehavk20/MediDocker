"""Structured CBC results: normalization -> reference range -> validation -> status.

Pipeline position:
    OCR / VLM / user edits  ->  [this module]  ->  rule engine (rules.py)  ->  explanation

Input: a list of raw parameters, each at least {name, value, unit}; optionally
    rawValue (exact OCR text), referenceText, referenceLow/referenceHigh/referenceUnit,
    extractionConfidence (OCR confidence 0-1), flags (from OCR), userVerified.

Output (one dict per detected parameter):
    {
      "parameter": "hemoglobin", "key": "HGB", "name": "Hemoglobin",
      "value": 11.8, "unit": "g/dL", "rawValue": "11.8",
      "normalizedValue": 11.8, "normalizedUnit": "g/dL",
      "referenceLow": 13.0, "referenceHigh": 17.0, "referenceUnit": "g/dL",
      "referenceText": "♂: 13.0-17.0 ♀: 11.5-15.5", "referenceSource": "report_male",
      "normalizedReferenceLow": 13.0, "normalizedReferenceHigh": 17.0,
      "status": "LOW", "extractionConfidence": 0.95, "flags": [...],
      "suspect": false, "suggestedValue": null, "userVerified": false
    }

Nothing here changes a value on its own. Problems are FLAGGED (suspect=True,
lower extractionConfidence, optional suggestedValue) for the user to confirm.
"""

from __future__ import annotations

import logging
import re

from app.blood.normalize import DIFFERENTIALS, canonical_key, is_absolute
from app.blood.reference import (classify, default_reference, normalize_sex,
                                 parse_reference_text, select_reference)
from app.blood.units import CANONICAL_UNIT, to_canonical

logger = logging.getLogger(__name__)

PARAMETER_IDS = {
    "HGB": "hemoglobin", "HCT": "hematocrit", "RBC": "rbc", "MCV": "mcv", "MCH": "mch",
    "MCHC": "mchc", "RDW": "rdw", "WBC": "wbc", "PLT": "platelets", "MPV": "mpv",
    "NEUTp": "neutrophils_pct", "LYMp": "lymphocytes_pct", "MONOp": "monocytes_pct",
    "EOSp": "eosinophils_pct", "BASOp": "basophils_pct",
    "NEUT_abs": "neutrophils_abs", "LYM_abs": "lymphocytes_abs", "MONO_abs": "monocytes_abs",
    "EOS_abs": "eosinophils_abs", "BASO_abs": "basophils_abs",
}
DISPLAY_NAMES = {
    "HGB": "Hemoglobin", "HCT": "Hematocrit (PCV)", "RBC": "RBC Count", "MCV": "MCV",
    "MCH": "MCH", "MCHC": "MCHC", "RDW": "RDW", "WBC": "Total Leukocyte Count (WBC)",
    "PLT": "Platelet Count", "MPV": "Mean Platelet Volume",
    "NEUTp": "Neutrophils", "LYMp": "Lymphocytes", "MONOp": "Monocytes",
    "EOSp": "Eosinophils", "BASOp": "Basophils",
    "NEUT_abs": "Neutrophils (Absolute)", "LYM_abs": "Lymphocytes (Absolute)",
    "MONO_abs": "Monocytes (Absolute)", "EOS_abs": "Eosinophils (Absolute)",
    "BASO_abs": "Basophils (Absolute)",
}

# Hard physiological limits in canonical units - outside = certainly a read error
PLAUSIBLE = {
    "HGB": (2, 25), "HCT": (6, 75), "RBC": (0.5, 9), "MCV": (45, 150), "MCH": (10, 50),
    "MCHC": (20, 45), "RDW": (8, 40), "WBC": (0.1, 500), "PLT": (1, 2500), "MPV": (4, 20),
    "NEUTp": (0, 100), "LYMp": (0, 100), "MONOp": (0, 100), "EOSp": (0, 100), "BASOp": (0, 100),
    "NEUT_abs": (0, 300), "LYM_abs": (0, 300), "MONO_abs": (0, 50), "EOS_abs": (0, 50),
    "BASO_abs": (0, 10),
}

PCT_KEYS = ("NEUTp", "LYMp", "MONOp", "EOSp", "BASOp")

# Possible scales for a count whose unit could not be read
COUNT_SCALES = {k: ("10^9/L", "cells/uL") for k in
                ("WBC", "PLT", "NEUT_abs", "LYM_abs", "MONO_abs", "EOS_abs", "BASO_abs")}
COUNT_SCALES["RBC"] = ("10^12/L", "cells/uL")

# Digits OCR commonly confuses with each other (both directions)
_CONFUSABLE = {"0": "86", "8": "0356", "3": "8", "5": "86", "6": "850", "1": "7", "7": "1"}

# Penalties applied to extraction confidence
PENALTY = {
    "implausible": 0.2, "percent_out_of_range": 0.2, "unit_inferred": 0.9,
    "unit_unrecognized": 0.8, "ocr_chars_fixed": 0.8, "ocr_disagreement": 0.5,
    "far_outside_reference": 0.7, "differential_sum": 0.6, "abs_pct_mismatch": 0.6,
    "rbc_indices_mismatch": 0.6, "duplicate_conflict": 0.5,
    "reference_ocr_corrected": 0.85, "reference_unreadable": 0.9, "scale_ambiguous": 0.5,
}
HARD_FLAGS = {"implausible", "percent_out_of_range", "ocr_disagreement", "differential_sum", "scale_ambiguous",
              "abs_pct_mismatch", "rbc_indices_mismatch", "duplicate_conflict"}
SUSPECT_BELOW = 0.6
EXTRACTION_FLAGS = {"ocr_chars_fixed", "ocr_disagreement"}


def key_for(name: str, unit: str) -> str | None:
    key = canonical_key(name)
    if key is None:
        return None
    if key in DIFFERENTIALS:
        return f"{key}_abs" if is_absolute(name, unit) else f"{key}p"
    return key


def _num(v) -> float | None:
    try:
        f = float(v)
        return f if f == f else None
    except (TypeError, ValueError):
        return None


def _fmt(v: float | None) -> str:
    """Plain decimal text, never scientific notation (4e-06 -> '0.000004')."""
    if v is None:
        return ""
    t = f"{v:.6f}".rstrip("0").rstrip(".")
    return t if t not in ("", "-0") else "0"


# ─── Building one result ──────────────────────────────────────────────────

def _build_one(p: dict, sex: str | None, age: float | None) -> dict | None:
    name = str(p.get("name", "")).strip()
    unit = str(p.get("unit", "") or "").strip()
    value = _num(p.get("value"))
    if not name or value is None:
        return None
    key = p.get("key") if p.get("key") in PARAMETER_IDS else key_for(name, unit)
    if key is None:
        return None

    # Only extraction-time flags are carried over; validation flags are recomputed
    # every time (so re-analysing a saved/edited report doesn't accumulate them).
    flags = [f for f in dict.fromkeys(p.get("flags") or []) if f in EXTRACTION_FLAGS]
    notes_init: list[str] = []
    verified = bool(p.get("userVerified"))
    ocr_conf = _num(p.get("ocrConfidence"))
    if ocr_conf is None:
        ocr_conf = _num(p.get("extractionConfidence"))
    ocr_conf = 0.9 if ocr_conf is None else ocr_conf
    conf = 1.0 if verified else ocr_conf

    if not verified and conf < SUSPECT_BELOW and not flags:
        flags.append("low_ocr_confidence")
        notes_low = ["The text recognizer was not confident when reading this value."]
    else:
        notes_low = []

    norm_value, uinfo = to_canonical(key, value, unit)
    if uinfo["unitInferred"] and not verified:
        flags.append("unit_inferred")
    elif not uinfo["unitRecognized"] and not verified:
        flags.append("unit_unrecognized")

    # ── reference range ──
    ref_unit = str(p.get("referenceUnit") or unit or "")
    ref_text = p.get("referenceText") or ""
    low = high = source = None
    if not ref_text or p.get("referenceSource") == "user":
        # explicit numbers (VLM / user-entered); saved defaults are recomputed instead
        if not str(p.get("referenceSource") or "").startswith("default"):
            low, high = _num(p.get("referenceLow")), _num(p.get("referenceHigh"))
            source = p.get("referenceSource") if (low is not None or high is not None) else None
    alt = None
    if low is None and high is None and ref_text:
        sel = select_reference(parse_reference_text(ref_text), sex)
        low, high, source, alt = sel["low"], sel["high"], sel["source"], sel["alt"]
    elif (low is not None or high is not None) and not source:
        source = "report"

    if (low is not None or high is not None) and uinfo["unitInferred"] and not p.get("referenceUnit"):
        # No readable unit: value and printed range share the report's unit, so put
        # both on the SAME assumed scale (decided by the range) - never mix scales.
        ref_probe = high if high is not None else low
        assumed = to_canonical(key, ref_probe, "")[1]["assumedUnit"] or uinfo["canonicalUnit"]
        norm_value, _ = to_canonical(key, value, assumed)
        uinfo["assumedUnit"] = assumed
        ref_unit = assumed
    elif uinfo["unitInferred"] and key in COUNT_SCALES and not verified:
        # Unit unreadable: e.g. '267' could be 267 cells/uL (0.267 x10^9/L) or a lost
        # decimal point (2.67 x10^9/L). If more than one reading is physically possible
        # and the reference range doesn't single one out, ask the user.
        readings = []
        per_ul_div = 1e6 if key == "RBC" else 1e3
        for v in (value, value / per_ul_div):   # "already x10^n"  vs  "cells per uL"
            lo_p, hi_p = PLAUSIBLE[key]
            if lo_p <= v <= hi_p:
                readings.append(v)
        d = default_reference(key, sex, age)
        inside = [v for v in readings if (d["low"] is None or v >= d["low"]) and (d["high"] is None or v <= d["high"])]
        if len(readings) > 1 and not (len(inside) == 1 and abs(inside[0] - norm_value) < 1e-12):
            flags.append("scale_ambiguous")
            notes_init.append(f"The unit could not be read, so {_fmt(value)} could be read on different "
                              f"scales (e.g. {', '.join(_fmt(round(v, 4)) for v in readings)} x10^9/L) - please check "
                              "the value and unit.")
    elif uinfo["unitInferred"] and key in ("HGB", "MCHC") and uinfo["assumedUnit"] == "g/L" and not verified:
        # 327 could be g/L or a lost decimal point (32.7 g/dL) - ambiguous, ask the user
        flags.append("scale_ambiguous")
        notes_init.append(f"No unit was found for this value. {_fmt(value)} only makes sense as g/L "
                          f"(= {_fmt(round(norm_value, 2))} g/dL) or if a decimal point was lost - please check.")

    if low is not None or high is not None:
        n_low = to_canonical(key, low, ref_unit)[0] if low is not None else None
        n_high = to_canonical(key, high, ref_unit)[0] if high is not None else None
        n_alt = None
        if alt:
            n_alt = (to_canonical(key, alt[0], ref_unit)[0] if alt[0] is not None else None,
                     to_canonical(key, alt[1], ref_unit)[0] if alt[1] is not None else None)
        # Sanity-check the printed range itself (OCR can lose its decimal points too)
        checked = _check_reference(key, (n_low, n_high), n_alt, sex, age)
        if checked["status"] == "corrected":
            n_low, n_high = checked["range"]
            n_alt = checked["alt"]
            low, high, ref_unit = n_low, n_high, CANONICAL_UNIT.get(key, ref_unit)
            if n_alt:
                alt = n_alt
            flags.append("reference_ocr_corrected")
            notes_init.append(f"The printed range was read as '{ref_text or ''}'. It looks like the decimal "
                              f"points were lost, so we used {_fmt(n_low)} - {_fmt(n_high)}. Please check.")
        elif checked["status"] == "unreadable":
            d = default_reference(key, sex, age)
            n_low, n_high, n_alt = d["low"], d["high"], d["alt"]
            low, high, ref_unit = n_low, n_high, CANONICAL_UNIT.get(key, ref_unit)
            source = d["source"]
            flags.append("reference_unreadable")
            notes_init.append(f"The printed range '{ref_text}' could not be read reliably, so a typical "
                              "range was used instead.")
    else:
        d = default_reference(key, sex, age)
        n_low, n_high, source = d["low"], d["high"], d["source"]
        n_alt = d["alt"]
        low, high, ref_unit = n_low, n_high, uinfo["canonicalUnit"]

    status = classify(norm_value, n_low, n_high, n_alt)

    return {
        "parameter": PARAMETER_IDS[key],
        "key": key,
        "name": DISPLAY_NAMES.get(key, name),
        "value": value,
        "unit": unit,
        "rawValue": str(p.get("rawValue") if p.get("rawValue") is not None else _fmt(value)),
        "normalizedValue": round(norm_value, 4),
        "normalizedUnit": uinfo["canonicalUnit"],
        "assumedUnit": uinfo["assumedUnit"] or None,
        "referenceLow": low,
        "referenceHigh": high,
        "referenceUnit": ref_unit,
        "referenceText": ref_text,
        "referenceSource": source,
        "normalizedReferenceLow": None if n_low is None else round(n_low, 4),
        "normalizedReferenceHigh": None if n_high is None else round(n_high, 4),
        "alternateReference": list(n_alt) if n_alt else None,
        "referenceDisplay": _ref_display(low, high, source, alt if (low is not None or high is not None) and alt else n_alt),
        "status": status,
        "ocrConfidence": ocr_conf,
        "extractionConfidence": conf,
        "flags": flags,
        "suspect": False,
        "suggestedValue": _num(p.get("alternateReading")) if "ocr_disagreement" in flags else None,
        "alternateReading": p.get("alternateReading") if "ocr_disagreement" in flags else None,
        "userVerified": verified,
        "readFrom": p.get("readFrom"),
        "notes": notes_low + notes_init,
    }


def _ref_display(low, high, source, alt) -> str:
    def rng(lo, hi):
        if lo is None and hi is None:
            return ""
        if lo is None or (lo == 0 and hi is not None):
            return f"< {_fmt(hi)}" if lo is None else f"{_fmt(lo)} - {_fmt(hi)}"
        if hi is None:
            return f"> {_fmt(lo)}"
        return f"{_fmt(lo)} - {_fmt(hi)}"
    if source and source.endswith("sex_unknown") and alt:
        return f"Men {rng(low, high)} / Women {rng(alt[0], alt[1])}"
    if source and ("_male" in source):
        return f"{rng(low, high)} (men)"
    if source and ("_female" in source):
        return f"{rng(low, high)} (women)"
    return rng(low, high)


def _decimal_variants(v: float | None) -> list[float | None]:
    if v is None:
        return [None]
    s = _fmt(v)
    out = [v]
    if s.isdigit() and len(s) >= 2:           # only whole numbers can have a lost decimal point
        out += [float(s[:i] + "." + s[i:]) for i in range(1, len(s))]
    return out


def _check_reference(key, rng, alt, sex, age) -> dict:
    """Compare a printed range with the typical range for this parameter.
    A >4x scale difference means the range was misread (e.g. '4.5-6.1' -> '45-61')."""
    d = default_reference(key, sex, age)
    dlo, dhi = d["low"], d["high"]
    if dhi in (None, 0):
        return {"status": "ok"}

    def sane(lo, hi):
        if hi is None:
            return lo is None or (dlo is None or dlo == 0 or 0.25 <= lo / dlo <= 4)
        if lo is not None and lo > hi:
            return False
        return 0.25 <= hi / dhi <= 4 and (lo in (None, 0) or dlo in (None, 0) or 0.2 <= lo / dlo <= 5)

    lo, hi = rng
    if sane(lo, hi) and (alt is None or sane(*alt)):
        return {"status": "ok"}
    for clo in _decimal_variants(lo):
        for chi in _decimal_variants(hi):
            if sane(clo, chi):
                new_alt = None
                if alt:
                    fixes = [(a, b) for a in _decimal_variants(alt[0]) for b in _decimal_variants(alt[1]) if sane(a, b)]
                    if not fixes:
                        continue
                    new_alt = fixes[0]
                return {"status": "corrected", "range": (clo, chi), "alt": new_alt}
    return {"status": "unreadable"}


# ─── Validation ───────────────────────────────────────────────────────────

def _alternatives(raw: str) -> list[float]:
    """Plausible OCR corrections of a numeric string: a missing decimal point,
    or one confusable digit (0/8, 3/8, 5/6/8, 1/7). '33' -> 3.3, '83' -> 03 = 3."""
    s = re.sub(r"[^\d.]", "", raw or "")
    if not s:
        return []
    cands: set[float] = set()
    digits = s.replace(".", "")
    if "." not in s and len(digits) >= 2:
        for i in range(1, len(digits)):
            cands.add(float(digits[:i] + "." + digits[i:]))
    for i, ch in enumerate(s):
        for alt in _CONFUSABLE.get(ch, ""):
            t = s[:i] + alt + s[i + 1:]
            try:
                cands.add(float(t))
            except ValueError:
                pass
    try:
        cands.discard(float(s))
    except ValueError:
        pass
    return sorted(cands)


def _in_range(r: dict, canon_value: float) -> bool:
    lo, hi = r["normalizedReferenceLow"], r["normalizedReferenceHigh"]
    return (lo is None or canon_value >= lo) and (hi is None or canon_value <= hi)


def _canon(r: dict, reported_value: float) -> float:
    """Canonical value of an alternative reading. With a readable unit the same
    unit applies; with an unreadable unit the scale is re-inferred, because a
    lost decimal point changes the magnitude (267 -> 2.67)."""
    if "unit_inferred" in r["flags"] and r["key"] in COUNT_SCALES:
        return to_canonical(r["key"], reported_value, "")[0]
    return to_canonical(r["key"], reported_value, r.get("assumedUnit") or r["unit"])[0]


def _flag(r: dict, flag: str, note: str | None = None):
    if r["userVerified"]:
        return
    if flag not in r["flags"]:
        r["flags"].append(flag)
    if note and note not in r["notes"]:
        r["notes"].append(note)


def validate(results: dict[str, dict], duplicates: list[tuple[dict, dict]]) -> None:
    """Flag suspicious values in place (never changes a value)."""
    # 0. a second OCR reading that disagrees only matters if it is itself believable
    for r in results.values():
        if "ocr_disagreement" in r["flags"] and r["suggestedValue"] is not None:
            alt = _canon(r, r["suggestedValue"])
            lo, hi = PLAUSIBLE.get(r["key"], (None, None))
            implausible = lo is not None and not (lo <= alt <= hi)
            primary_ok = _in_range(r, r["normalizedValue"])
            nhi, nlo = r["normalizedReferenceHigh"], r["normalizedReferenceLow"]
            alt_far = (nhi is not None and nhi > 0 and alt > 3 * nhi) or \
                      (nlo is not None and nlo > 0 and alt < nlo / 3)
            if implausible or (primary_ok and alt_far):
                r["flags"].remove("ocr_disagreement")
                r["suggestedValue"] = None

    # 1. per-value checks
    for r in results.values():
        lo, hi = PLAUSIBLE.get(r["key"], (None, None))
        v = r["normalizedValue"]
        if "ocr_disagreement" in r["flags"]:
            r["notes"].append("A second, closer reading of this value gave a different number "
                              f"({_fmt(r['suggestedValue'])}).")
        if r["key"] in PCT_KEYS and not (0 <= r["value"] <= 100):
            _flag(r, "percent_out_of_range", "A percentage must be between 0 and 100.")
        elif lo is not None and not (lo <= v <= hi):
            _flag(r, "implausible", "This value is outside what is physically possible - likely a reading error.")

        # far outside the reference range AND a simple OCR correction lands inside it
        nlo, nhi = r["normalizedReferenceLow"], r["normalizedReferenceHigh"]
        far = (nhi is not None and nhi > 0 and v > 3 * nhi) or (nlo is not None and nlo > 0 and v < nlo / 3)
        if far or "scale_ambiguous" in r["flags"]:
            fixes = [a for a in _alternatives(r["rawValue"]) if _in_range(r, _canon(r, a))]
            if fixes:
                _flag(r, "far_outside_reference",
                      "Far outside the reference range; the digits may have been misread.")
                if r["suggestedValue"] is None and len(fixes) == 1:
                    r["suggestedValue"] = fixes[0]

    # 2. duplicates with different values
    for kept, other in duplicates:
        if abs(kept["normalizedValue"] - other["normalizedValue"]) > 1e-6:
            _flag(kept, "duplicate_conflict",
                  f"The report seems to list this twice with different values ({_fmt(kept['value'])} "
                  f"and {_fmt(other['value'])}).")

    # 3. differential percentages should sum to ~100
    pcts = {k: results[k] for k in PCT_KEYS if k in results}
    if len(pcts) >= 4:
        total = sum(r["value"] for r in pcts.values())
        complete = len(pcts) == 5
        bad = abs(total - 100) > 3 if complete else total > 103
        if bad:
            # find a single value whose OCR alternative fixes the sum
            culprits = []
            for k, r in pcts.items():
                for a in _alternatives(r["rawValue"]):
                    new_total = total - r["value"] + a
                    if (abs(new_total - 100) <= 2 if complete else 90 <= new_total <= 101):
                        culprits.append((k, a))
            keys = {k for k, _ in culprits}
            if len(keys) > 1:
                # prefer a culprit with independent evidence: already flagged by another
                # check, or currently outside its range while the correction is inside
                def evidence(k):
                    r = pcts[k]
                    fix_inside = any(_in_range(r, a) for kk, a in culprits if kk == k)
                    return (bool(r["flags"]), r["status"] in ("LOW", "HIGH") and fix_inside)
                best = max(evidence(k) for k in keys)
                if best != (False, False):
                    strongest = {k for k in keys if evidence(k) == best}
                    if len(strongest) == 1:
                        culprits = [(k, a) for k, a in culprits if k in strongest]
                        keys = set(strongest)
            note = f"The white-cell percentages add up to {_fmt(round(total, 1))}% instead of about 100%."
            if len(keys) == 1:
                k = keys.pop()
                vals = [a for kk, a in culprits if kk == k]
                inside = [a for a in vals if _in_range(pcts[k], a)]
                vals = inside or vals
                _flag(pcts[k], "differential_sum", note)
                if pcts[k]["suggestedValue"] is None and len(vals) == 1:
                    pcts[k]["suggestedValue"] = vals[0]
            else:
                for r in pcts.values():
                    _flag(r, "differential_sum", note)

    # 4. absolute count vs WBC x percentage
    wbc = results.get("WBC")
    for base in DIFFERENTIALS:
        pr, ar = results.get(f"{base}p"), results.get(f"{base}_abs")
        if not (wbc and pr and ar):
            continue
        if wbc["normalizedValue"] <= 0:
            continue
        expected = wbc["normalizedValue"] * pr["normalizedValue"] / 100
        actual = ar["normalizedValue"]
        if abs(actual - expected) <= max(0.15 * expected, 0.06):
            continue
        note = (f"{DISPLAY_NAMES[f'{base}_abs']} ({_fmt(ar['value'])}) doesn't match "
                f"WBC x {DISPLAY_NAMES[f'{base}p']}% ({_fmt(round(expected, 2))}).")
        pct_fix = [a for a in _alternatives(pr["rawValue"])
                   if abs(wbc["normalizedValue"] * a / 100 - actual) <= max(0.15 * actual, 0.06)]
        abs_fix = [a for a in _alternatives(ar["rawValue"])
                   if abs(_canon(ar, a) - expected) <= max(0.15 * expected, 0.06)]
        if pct_fix and not abs_fix:
            _flag(pr, "abs_pct_mismatch", note)
            if pr["suggestedValue"] is None and len(pct_fix) == 1:
                pr["suggestedValue"] = pct_fix[0]
        elif abs_fix and not pct_fix:
            _flag(ar, "abs_pct_mismatch", note)
            if ar["suggestedValue"] is None and len(abs_fix) == 1:
                ar["suggestedValue"] = abs_fix[0]
        else:
            _flag(pr, "abs_pct_mismatch", note)
            _flag(ar, "abs_pct_mismatch", note)

    # 5. RBC indices must agree: MCHC ~ Hb/Hct, MCH ~ Hb/RBC, MCV ~ Hct/RBC
    g = {k: r["normalizedValue"] for k, r in results.items() if r["normalizedValue"] > 0}
    rel = []
    if all(k in g for k in ("HGB", "HCT", "MCHC")):
        rel.append((("HGB", "HCT", "MCHC"), g["HGB"] / g["HCT"] * 100, g["MCHC"]))
    if all(k in g for k in ("HGB", "RBC", "MCH")):
        rel.append((("HGB", "RBC", "MCH"), g["HGB"] / g["RBC"] * 10, g["MCH"]))
    if all(k in g for k in ("HCT", "RBC", "MCV")):
        rel.append((("HCT", "RBC", "MCV"), g["HCT"] / g["RBC"] * 10, g["MCV"]))
    broken = {k for k, r in results.items()
              if {"implausible", "far_outside_reference"} & set(r["flags"])}
    rel = [x for x in rel if not (set(x[0]) & broken)]
    bad_n: dict[str, int] = {}
    good: set[str] = set()
    for keys, expected, actual in rel:
        ok = abs(expected - actual) / max(actual, 1e-6) <= 0.12
        for k in keys:
            (good.add(k) if ok else bad_n.__setitem__(k, bad_n.get(k, 0) + 1))
    for k in bad_n:
        if k not in good:
            _flag(results[k], "rbc_indices_mismatch",
                  "Doesn't agree with the other red-cell values (Hb, PCV, RBC, MCV, MCH, MCHC).")

    # 6. confidence + suspect
    for r in results.values():
        if r["userVerified"]:
            r["extractionConfidence"], r["suspect"] = 1.0, False
            continue
        c = r["extractionConfidence"]
        for f in r["flags"]:
            c *= PENALTY.get(f, 1.0)
        r["extractionConfidence"] = round(max(0.0, min(c, 1.0)), 2)
        r["suspect"] = r["extractionConfidence"] < SUSPECT_BELOW or bool(HARD_FLAGS & set(r["flags"])) \
            or ("far_outside_reference" in r["flags"])


def build_structured(parameters: list[dict], sex: str | None = None,
                     age: float | None = None) -> list[dict]:
    """Raw parameters -> validated, classified structured results (report order)."""
    sex = normalize_sex(sex)
    results: dict[str, dict] = {}
    order: list[str] = []
    duplicates: list[tuple[dict, dict]] = []
    for p in parameters or []:
        try:
            r = _build_one(p, sex, age)
        except Exception:  # noqa: BLE001 - one bad value must never break the whole report
            logger.exception("Could not process CBC parameter %r", p.get("name"))
            continue
        if r is None:
            continue
        if r["key"] in results:
            duplicates.append((results[r["key"]], r))
            continue
        results[r["key"]] = r
        order.append(r["key"])

    try:
        validate(results, duplicates)
        for r in results.values():
            r["validationStatus"] = ("USER_VERIFIED" if r["userVerified"] else
                                     "NEEDS_VERIFICATION" if r["suspect"] else "VALID")
            r["referenceMin"], r["referenceMax"] = r["referenceLow"], r["referenceHigh"]
    except Exception:  # noqa: BLE001 - never lose the whole report; mark everything for review
        logger.exception("CBC validation failed")
        for r in results.values():
            r["suspect"] = not r["userVerified"]
            r["notes"].append("Automatic checks could not be completed - please verify this value.")
    return [results[k] for k in order]


def canonical_values(results: list[dict], include_suspect: bool = False) -> dict[str, float]:
    """{key: normalizedValue} for the rule engine / ML (suspect values excluded)."""
    return {r["key"]: r["normalizedValue"] for r in results
            if include_suspect or not r["suspect"]}
