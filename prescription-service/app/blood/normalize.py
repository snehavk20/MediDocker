"""Map raw CBC parameters (any name / unit) to canonical keys and standard units.

Standard units used everywhere in the blood module:
    HGB  g/dL        RBC  million/uL      HCT  %
    MCV  fL          MCH  pg              MCHC g/dL        RDW %
    WBC  thousand/uL PLT  thousand/uL     MPV  fL   (conversion: app/blood/units.py)
    NEUTp / LYMp / MONOp / EOSp / BASOp   % of WBC
"""

from __future__ import annotations

import re

# Order matters: specific names before their substrings (mchc before mch, etc.)
_MATCHERS: list[tuple[str, list[str]]] = [
    ("MCHC", ["mchc", "meancorpuscularhemoglobinconcentration", "meancellhemoglobinconcentration"]),
    ("MCH", ["mch", "meancorpuscularhemoglobin", "meancellhemoglobin"]),
    ("MCV", ["mcv", "meancorpuscularvolume", "meancellvolume"]),
    ("RDW", ["rdw", "redcelldistributionwidth", "rdwcv", "rdwsd"]),
    ("MPV", ["mpv", "meanplateletvolume"]),
    ("HCT", ["hematocrit", "haematocrit", "packedcellvolume", "pcv", "hct"]),
    ("HGB", ["hemoglobin", "haemoglobin", "hgb", "hb"]),
    ("RBC", ["redbloodcell", "rbc", "erythrocyte", "rbccount", "redcellcount"]),
    ("PLT", ["platelet", "plateletcount", "plt", "thrombocyte"]),
    ("WBC", ["totalleukocyte", "totalleucocyte", "leukocytecount", "leucocytecount",
             "whitebloodcell", "tlc", "wbc", "totalcount"]),
    ("NEUT", ["neutrophil", "polymorph", "neut", "segmented"]),
    ("LYM", ["lymphocyte", "lymph"]),
    ("MONO", ["monocyte", "mono"]),
    ("EOS", ["eosinophil", "eos"]),
    ("BASO", ["basophil", "baso"]),
]

DIFFERENTIALS = ("NEUT", "LYM", "MONO", "EOS", "BASO")


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text).lower())


# Parameters we deliberately ignore because they'd be mis-matched by aliases above
_IGNORE = ["pdw", "plateletdistributionwidth", "plateletcrit", "pct", "nrbc", "nucleated",
           "plcr", "largecell", "esr", "sedimentation", "reticulocyte", "igpercent", "immaturegranulocyte",
           # section headings, not results
           "differentialleucocytecount", "differentialleukocytecount", "differentialcount", "dlc",
           "absoluteleucocytecount", "absoluteleukocytecount"]


def _windows(name: str, max_len: int = 6) -> set[str]:
    """All concatenations of 1..max_len consecutive words: 'M CV' -> {'m','cv','mcv'}.
    Matching whole-word windows (not substrings) prevents 'MCH Calculated'
    ('mchcalculated') from matching MCHC."""
    toks = re.findall(r"[a-z0-9]+", str(name).lower())
    out = set()
    for i in range(len(toks)):
        for j in range(i + 1, min(len(toks), i + max_len) + 1):
            out.add("".join(toks[i:j]))
    return out


def _hit(alias: str, windows: set[str]) -> bool:
    return alias in windows or alias + "s" in windows or alias + "es" in windows


def canonical_key(name: str) -> str | None:
    w = _windows(name)
    if any(_hit(i, w) for i in _IGNORE):
        return None
    for key, aliases in _MATCHERS:
        if any(_hit(a, w) for a in aliases):
            return key
    return None


def is_absolute(name: str, unit: str) -> bool:
    """Differential given as an absolute count (vs a percentage)?"""
    from app.blood.units import clean_unit

    n, u = _norm(name), clean_unit(unit)
    if u in ("%", "percent", "pct"):
        return False
    return "abs" in n or "count" in n or bool(re.search(r"(/|10\^?|thou|cumm|mm3|ul|l\b|k/)", u))


_is_absolute = is_absolute  # backwards compatibility


def normalize_parameters(parameters: list[dict]) -> dict[str, float]:
    """Return {canonical_key: value_in_canonical_unit}. First occurrence wins.

    Unit conversion is delegated to app.blood.units (single implementation).
    For validated, reference-aware results use app.blood.structured.build_structured.
    """
    from app.blood.units import to_canonical

    out: dict[str, float] = {}
    for p in parameters or []:
        name = str(p.get("name", ""))
        unit = str(p.get("unit", "") or "")
        try:
            value = float(p.get("value"))
        except (TypeError, ValueError):
            continue
        if value < 0:
            continue
        key = canonical_key(name)
        if key is None:
            continue
        if key in DIFFERENTIALS:
            key = f"{key}_abs" if is_absolute(name, unit) else f"{key}p"
        if key in out:
            continue
        out[key] = to_canonical(key, value, unit)[0]
    return add_derived(out)


def add_derived(out: dict[str, float]) -> dict[str, float]:
    """Derive % differentials / indices / ANC when the report omits them."""
    wbc = out.get("WBC")
    for base in DIFFERENTIALS:
        if f"{base}_abs" in out and f"{base}p" not in out and wbc:
            out[f"{base}p"] = round(out[f"{base}_abs"] / wbc * 100.0, 1)
    hgb, rbc, hct = out.get("HGB"), out.get("RBC"), out.get("HCT")
    if "MCV" not in out and hct and rbc:
        out["MCV"] = round(hct / rbc * 10, 1)
    if "MCH" not in out and hgb and rbc:
        out["MCH"] = round(hgb / rbc * 10, 1)
    if "MCHC" not in out and hgb and hct:
        out["MCHC"] = round(hgb / hct * 100, 1)
    if "NEUT_abs" not in out and wbc and "NEUTp" in out:
        out["NEUT_abs"] = round(wbc * out["NEUTp"] / 100.0, 2)
    return out
