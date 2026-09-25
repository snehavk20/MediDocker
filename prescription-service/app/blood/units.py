"""Unit parsing and conversion for CBC parameters - the ONE place unit logic lives.

Every value and every reference bound is converted to the canonical unit of
its parameter BEFORE any comparison, so values are never compared across
incompatible units (e.g. 8.3 x10^9/L vs 4000-11000 /uL).

Canonical units (identical numbers for the common equivalent spellings):
    HGB, MCHC           g/dL
    HCT, RDW, *p        %
    MCV, MPV            fL
    MCH                 pg
    RBC                 10^12/L  (= 10^6/uL = million/uL = mill/mm3)
    WBC, PLT, *_abs     10^9/L   (= 10^3/uL = thou/mm3 = K/uL)
"""

from __future__ import annotations

import re

CANONICAL_UNIT = {
    "HGB": "g/dL", "MCHC": "g/dL", "HCT": "%", "RDW": "%",
    "MCV": "fL", "MPV": "fL", "MCH": "pg",
    "RBC": "10^12/L", "WBC": "10^9/L", "PLT": "10^9/L",
    "NEUTp": "%", "LYMp": "%", "MONOp": "%", "EOSp": "%", "BASOp": "%",
    "NEUT_abs": "10^9/L", "LYM_abs": "10^9/L", "MONO_abs": "10^9/L",
    "EOS_abs": "10^9/L", "BASO_abs": "10^9/L",
}

COUNT_KEYS_E9 = {"WBC", "PLT", "NEUT_abs", "LYM_abs", "MONO_abs", "EOS_abs", "BASO_abs"}

# Broad physical limits (canonical units) used only to reject an impossible unit
_SCALE_SANITY = {"RBC": (0.3, 12), "WBC": (0.05, 1000), "PLT": (0.5, 5000),
                 "NEUT_abs": (0, 500), "LYM_abs": (0, 500), "MONO_abs": (0, 100),
                 "EOS_abs": (0, 100), "BASO_abs": (0, 20)}

_SUPERSCRIPTS = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")


def clean_unit(unit: str | None) -> str:
    """Normalise spelling: '×10⁹/L', 'x 10^9 / l', '10°9/L', '10E9/L' -> 'x10^9/l'."""
    u = (unit or "").strip().lower()
    if not u:
        return ""
    u = re.sub(r"10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)", lambda m: "10^" + m.group(1).translate(_SUPERSCRIPTS), u)
    u = u.translate(_SUPERSCRIPTS)
    u = u.replace("×", "x").replace("*", "x").replace("μ", "u").replace("µ", "u")
    u = re.sub(r"10\s*[°º'’e%]\s*(\d)", r"10^\1", u)   # OCR/export variants of the caret ('10%3')
    u = re.sub(r"\s+", "", u)
    return u


def count_factor_per_ul(unit: str | None) -> float | None:
    """Multiplier turning a value in `unit` into cells per microlitre.

    Returns None when the unit is not a recognisable count unit.
    """
    u = clean_unit(unit)
    if not u or u in ("%", "fl", "pg", "g/dl", "g/l"):
        return None

    per_litre = bool(re.search(r"/l$", u)) and not re.search(r"(u|m|d)l$", u)
    per_ul = bool(re.search(r"(/ul|/mm3|/mm\^3|/cumm|/cmm|/microl|cumm|cmm)", u))

    mult = None
    m = re.search(r"10\^?(\d{1,2})", u)
    if m:
        mult = 10.0 ** int(m.group(1))
    elif re.search(r"thou|thousand|^k/|^k$|x10\^?3", u):
        mult = 1e3
    elif re.search(r"lakh|lac", u):
        mult = 1e5
    elif re.search(r"mill|million|^m/|^mil", u):
        mult = 1e6
    elif re.search(r"^g/l$|giga", u):
        mult, per_litre = 1e9, True
    elif re.search(r"^t/l$|tera", u):
        mult, per_litre = 1e12, True
    elif re.fullmatch(r"(?:cells?)?/?(?:ul|mm3|mm\^3|cumm|cmm|microl(?:itre|iter)?)|cells?/ul|/?c\.?mm", u):
        mult = 1.0          # plain "per microlitre" spellings only - a garbled multiplier
        per_litre = False   # (e.g. OCR '1LO*3/uL') must NOT be read as cells/uL

    if mult is None:
        return None
    if per_litre:
        return mult / 1e6          # 1 L = 10^6 uL
    return mult                    # per uL / mm3 / cumm (1 mm3 == 1 uL)


def _infer_count(key: str, value: float) -> tuple[float, str]:
    """Unit missing: infer scale from magnitude (flagged as inferred by caller)."""
    if key == "RBC":
        return (value / 1e6, "cells/uL") if value > 100 else (value, "10^12/L")
    if key == "PLT":
        if value >= 10000:
            return value / 1e3, "cells/uL"
        return value, "10^9/L"
    # WBC and absolute differentials
    if value >= 200:
        return value / 1e3, "cells/uL"
    return value, "10^9/L"


def to_canonical(key: str, value: float, unit: str | None) -> tuple[float, dict]:
    """Convert `value` in `unit` to the canonical unit for parameter `key`.

    Returns (canonical_value, info) where info = {
        "canonicalUnit": str, "unitRecognized": bool, "unitInferred": bool, "assumedUnit": str}
    """
    u = clean_unit(unit)
    info = {"canonicalUnit": CANONICAL_UNIT.get(key, unit or ""), "unitRecognized": True,
            "unitInferred": False, "assumedUnit": ""}

    if key in COUNT_KEYS_E9 or key == "RBC":
        factor = count_factor_per_ul(u)
        if factor is None:
            v, assumed = _infer_count(key, value)
            info.update(unitRecognized=False, unitInferred=True, assumedUnit=assumed)
            return v, info
        per_ul = value * factor
        v = per_ul / 1e6 if key == "RBC" else per_ul / 1e3
        lo, hi = _SCALE_SANITY.get(key, (0, float("inf")))
        if value > 0 and not (lo <= v <= hi):
            # e.g. RBC 5.2 with unit "cumm" (the "mill/" part was lost): the unit
            # can't be right, so fall back to inferring the scale and flag it
            v2, assumed = _infer_count(key, value)
            if lo <= v2 <= hi:
                info.update(unitRecognized=False, unitInferred=True, assumedUnit=assumed)
                return v2, info
        return v, info

    if key in ("HGB", "MCHC"):
        if u in ("g/dl", "gm/dl", "gm%", "g%", "gms/dl", "gms%"):
            return value, info
        if u in ("g/l", "gm/l"):
            return value / 10.0, info
        if u == "mmol/l" and key == "HGB":
            return value * 1.611, info
        info.update(unitRecognized=False, unitInferred=True)
        if value > (30 if key == "HGB" else 100):
            info["assumedUnit"] = "g/L"
            return value / 10.0, info
        info["assumedUnit"] = "g/dL"
        return value, info

    if key == "HCT":
        if u in ("l/l",) or (not u and value <= 1.0):
            info.update(unitInferred=not u, assumedUnit="L/L")
            return value * 100.0, info
        if u in ("%", "percent"):
            return value, info
        info.update(unitRecognized=False, unitInferred=True, assumedUnit="%")
        return value, info

    expected = {"MCV": ("fl", "um3", "cubicmicron"), "MPV": ("fl",), "MCH": ("pg",),
                "RDW": ("%",), }
    if key in expected:
        if u in expected[key]:
            return value, info
        info.update(unitRecognized=False, unitInferred=True, assumedUnit=CANONICAL_UNIT[key])
        return value, info

    if key.endswith("p"):  # differential %
        if u in ("%", "percent", ""):
            info.update(unitInferred=not u, assumedUnit="%" if not u else "")
            return value, info
        info.update(unitRecognized=False)
        return value, info

    return value, info


_SUP = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")


def pretty_unit(unit: str | None) -> str:
    """Display form: '10^3/uL' -> '×10³/µL', 'x10^9/L' -> '×10⁹/L', 'mill/cumm' unchanged."""
    u = (unit or "").strip()
    if not u:
        return ""
    u = re.sub(r"^[xX×*]?\s*10\s*\^\s*(\d+)", lambda m: "×10" + m.group(1).translate(_SUP), u)
    u = re.sub(r"(?<![A-Za-z])uL\b|(?<![A-Za-z])ul\b", "µL", u)
    return u
