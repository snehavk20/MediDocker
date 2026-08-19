"""
CBC interpretation engine.

Takes raw extracted parameters (name, value, unit) and enriches each one with:
- a comparison against a standard reference range
- status (low / normal / high)
- a severity tier based on how far outside the range the value is
- a 0-10 parameter score
- a plain-language explanation of what it means

It then derives, purely from those comparisons:
- an overall weighted health score (0-10)
- the specific reasons any points were lost
- a plain-English summary
- rule-based risk flags (e.g. "Possible Anemia") with the exact values that triggered them

Nothing in this file is predicted or guessed — every output is a deterministic
function of the extracted value vs a known reference range.
"""

from typing import Optional
import math

from app.cbc.schemas import (
    CBCParameter,
    ReferenceRange,
    RiskFlag,
    ScoreBreakdownItem,
)

# ──────────────────────────────────────────────────────────
# REFERENCE RANGES (standard adult ranges — kept consistent with the
# ranges already used on the frontend)
# ──────────────────────────────────────────────────────────

REFERENCE_RANGES = {
    "Hemoglobin": {"min": 12.0, "max": 16.0, "unit": "g/dL"},
    "RBC": {"min": 4.5, "max": 5.5, "unit": "mill/mm3"},
    "Hematocrit": {"min": 36.0, "max": 46.0, "unit": "%"},
    "MCV": {"min": 80.0, "max": 100.0, "unit": "fL"},
    "MCH": {"min": 27.0, "max": 33.0, "unit": "pg"},
    "MCHC": {"min": 32.0, "max": 36.0, "unit": "g/dL"},
    "RDW": {"min": 11.5, "max": 14.5, "unit": "%"},
    "Platelet Count": {"min": 150.0, "max": 450.0, "unit": "thou/mm3"},
    "Mean Platelet Volume": {"min": 7.5, "max": 11.5, "unit": "fL"},
    "WBC": {"min": 4.0, "max": 11.0, "unit": "thou/mm3"},
    "Neutrophils": {"min": 40.0, "max": 80.0, "unit": "%"},
    "Lymphocytes": {"min": 20.0, "max": 40.0, "unit": "%"},
    "Monocytes": {"min": 2.0, "max": 10.0, "unit": "%"},
    "Eosinophils": {"min": 1.0, "max": 6.0, "unit": "%"},
    "Basophils": {"min": 0.0, "max": 2.0, "unit": "%"},
}

# How much each parameter contributes to the overall health score.
# Only parameters that were actually extracted are used — weights are
# re-normalised across whatever is present (see compute_health_score).
PARAMETER_WEIGHTS = {
    "Hemoglobin": 20,
    "WBC": 15,
    "Platelet Count": 15,
    "RBC": 10,
    "Hematocrit": 10,
    "Neutrophils": 6,
    "Lymphocytes": 6,
    "MCV": 4,
    "MCH": 3,
    "MCHC": 3,
    "RDW": 3,
    "Mean Platelet Volume": 2,
    "Monocytes": 2,
    "Eosinophils": 2,
    "Basophils": 1,
}

# Plain-language explanations shown under every parameter card.
PARAM_INFO = {
    "Hemoglobin": {
        "plain": "The protein in red blood cells that carries oxygen from your lungs to the rest of your body.",
        "low": "Low hemoglobin usually points to anemia — it can cause tiredness, weakness, pale skin or breathlessness.",
        "high": "High hemoglobin can happen with dehydration, smoking, or living at high altitude; rarely it points to a blood or lung condition.",
    },
    "RBC": {
        "plain": "Red blood cells (RBCs) carry oxygen around your body.",
        "low": "A low RBC count often goes hand-in-hand with anemia.",
        "high": "A high RBC count can be caused by dehydration or conditions that make the body produce extra red cells.",
    },
    "Hematocrit": {
        "plain": "The percentage of your blood that is made up of red blood cells.",
        "low": "A low hematocrit usually reflects the same issue as low hemoglobin — anemia or blood loss.",
        "high": "A high hematocrit can mean your blood is thicker than usual, from dehydration or other causes.",
    },
    "MCV": {
        "plain": "Mean Corpuscular Volume — the average size of your red blood cells.",
        "low": "Smaller-than-normal red cells can point to iron-deficiency anemia or thalassemia.",
        "high": "Larger-than-normal red cells can point to vitamin B12 or folate deficiency.",
    },
    "MCH": {
        "plain": "The average amount of hemoglobin inside each red blood cell.",
        "low": "Low MCH often accompanies low hemoglobin or iron-deficiency anemia.",
        "high": "High MCH can be seen with vitamin B12/folate deficiency.",
    },
    "MCHC": {
        "plain": "The concentration of hemoglobin inside your red blood cells.",
        "low": "A low value can suggest iron-deficiency anemia.",
        "high": "A high value is uncommon and can be seen in some inherited blood conditions.",
    },
    "RDW": {
        "plain": "Red Cell Distribution Width — how much your red blood cells vary in size.",
        "low": "Rarely significant on its own.",
        "high": "A high RDW means your red cells vary a lot in size, often seen alongside anemia.",
    },
    "Platelet Count": {
        "plain": "Platelets help your blood clot to stop bleeding.",
        "low": "Low platelets (thrombocytopenia) can increase the risk of bruising or bleeding.",
        "high": "High platelets (thrombocytosis) can slightly raise the risk of unwanted clotting.",
    },
    "Mean Platelet Volume": {
        "plain": "The average size of your platelets.",
        "low": "Smaller platelets can mean the bone marrow is producing them more slowly.",
        "high": "Larger platelets are often younger and more active, sometimes seen when platelet count is low.",
    },
    "WBC": {
        "plain": "White blood cells (WBCs) are your immune system's defenders against infection.",
        "low": "A low WBC count (leukopenia) can mean a weakened ability to fight infection.",
        "high": "A high WBC count (leukocytosis) often signals the body is fighting an infection or inflammation.",
    },
    "Neutrophils": {
        "plain": "The most common type of white blood cell, first responders against bacterial infection.",
        "low": "Low neutrophils can increase infection risk.",
        "high": "High neutrophils often point to a bacterial infection or acute inflammation.",
    },
    "Lymphocytes": {
        "plain": "White blood cells that fight viral infections and help long-term immunity.",
        "low": "Low lymphocytes can be seen with certain infections or a weakened immune system.",
        "high": "High lymphocytes are commonly seen during viral infections.",
    },
    "Monocytes": {
        "plain": "White blood cells that clean up dead cells and fight chronic infection.",
        "low": "Rarely significant on its own.",
        "high": "High monocytes can point to a chronic infection or inflammatory condition.",
    },
    "Eosinophils": {
        "plain": "White blood cells involved in allergic reactions and fighting parasites.",
        "low": "Rarely significant on its own.",
        "high": "High eosinophils are commonly linked to allergies, asthma, or parasitic infections.",
    },
    "Basophils": {
        "plain": "The rarest type of white blood cell, involved in allergic and inflammatory responses.",
        "low": "Rarely significant on its own.",
        "high": "High basophils can be seen with allergic reactions or certain bone marrow conditions.",
    },
}


# ---------------------------------------------------------------------------
# NORMALISATION / UNIT HANDLING
# ---------------------------------------------------------------------------

NAME_ALIASES = {
    "hemoglobin": "Hemoglobin", "haemoglobin": "Hemoglobin", "hgb": "Hemoglobin", "hb": "Hemoglobin",
    "rbc": "RBC", "redbloodcell": "RBC", "redbloodcellcount": "RBC", "rbccount": "RBC",
    "hematocrit": "Hematocrit", "haematocrit": "Hematocrit", "pcv": "Hematocrit", "packedcellvolume": "Hematocrit",
    "mcv": "MCV", "meancorpuscularvolume": "MCV",
    "mch": "MCH", "meancorpuscularhemoglobin": "MCH",
    "mchc": "MCHC", "meancorpuscularhemoglobinconcentration": "MCHC",
    "rdw": "RDW", "rdwcv": "RDW", "redcelldistributionwidth": "RDW",
    "platelet": "Platelet Count", "platelets": "Platelet Count", "plateletcount": "Platelet Count", "plt": "Platelet Count",
    "mpv": "Mean Platelet Volume", "meanplateletvolume": "Mean Platelet Volume",
    "wbc": "WBC", "whitebloodcell": "WBC", "whitebloodcellcount": "WBC", "totalleukocytecount": "WBC", "tlc": "WBC", "leukocytecount": "WBC",
    "neutrophils": "Neutrophils", "neutrophil": "Neutrophils", "neut": "Neutrophils", "neutrophilpercent": "Neutrophils",
    "lymphocytes": "Lymphocytes", "lymphocyte": "Lymphocytes", "lymph": "Lymphocytes", "lymphocytepercent": "Lymphocytes",
    "monocytes": "Monocytes", "monocyte": "Monocytes", "mono": "Monocytes",
    "eosinophils": "Eosinophils", "eosinophil": "Eosinophils", "eos": "Eosinophils",
    "basophils": "Basophils", "basophil": "Basophils", "baso": "Basophils",
}


def _norm_name(name: str) -> str:
    raw = str(name or "").strip().lower()
    key = "".join(ch for ch in raw if ch.isalnum())
    if key in NAME_ALIASES:
        return NAME_ALIASES[key]
    for alias, canonical in NAME_ALIASES.items():
        if alias in key:
            return canonical
    return str(name or "").strip()


def _norm_unit(unit: str) -> str:
    return str(unit or "").strip().lower().replace("μ", "µ").replace("³", "3")


def _get_reference(name: str, unit: str = "") -> Optional[dict]:
    canonical = _norm_name(name)
    unit_norm = _norm_unit(unit)

    # Absolute differential counts use different reference intervals from percentages.
    absolute = any(token in unit_norm for token in ("/ul", "/µl", "k/ul", "k/µl", "10^9/l", "x10^9/l", "thou/mm3"))
    if canonical == "WBC" and absolute:
        return {"min": 4.0, "max": 11.0, "unit": "thou/mm3"} if ("thou" in unit_norm or "k/" in unit_norm or "10^9" in unit_norm or "x10^9" in unit_norm) else {"min": 4000.0, "max": 11000.0, "unit": "/µL"}

    differential = {
        "Neutrophils": (2.0, 7.0),
        "Lymphocytes": (1.0, 3.0),
        "Monocytes": (0.2, 1.0),
        "Eosinophils": (0.02, 0.5),
        "Basophils": (0.02, 0.1),
    }
    if canonical in differential and absolute:
        lo, hi = differential[canonical]
        return {"min": lo, "max": hi, "unit": "thou/mm3"}

    return REFERENCE_RANGES.get(canonical)


def _convert_value(value: float, unit: str, expected: str):
    """Convert only well-known CBC units. Return None if units are incompatible."""
    u = _norm_unit(unit)
    e = _norm_unit(expected)
    if not u or u == e:
        return value

    conversions = {
        ("g/l", "g/dl"): 0.1,
        ("mg/dl", "g/dl"): 0.001,
        ("x10^12/l", "mill/mm3"): 1.0,
        ("10^12/l", "mill/mm3"): 1.0,
        ("10^12/l", "million/µl"): 1.0,
        ("million/µl", "mill/mm3"): 1.0,
        ("million/uL", "mill/mm3"): 1.0,
        ("x10^9/l", "thou/mm3"): 1.0,
        ("10^9/l", "thou/mm3"): 1.0,
        ("k/ul", "thou/mm3"): 1.0,
        ("k/µl", "thou/mm3"): 1.0,
        ("x10^3/ul", "thou/mm3"): 1.0,
        ("x10^3/µl", "thou/mm3"): 1.0,
        ("10^3/ul", "thou/mm3"): 1.0,
        ("10^3/µl", "thou/mm3"): 1.0,
        ("k/cumm", "thou/mm3"): 1.0,
        ("k/cumm", "/µl"): 1000.0,
        ("cells/cumm", "/µl"): 1.0,
        ("cells/ul", "/µl"): 1.0,
        ("/cumm", "/µl"): 1.0,
        ("lakh/cumm", "thou/mm3"): 100.0,
        ("lac/cumm", "thou/mm3"): 100.0,
        ("lacs/cumm", "thou/mm3"): 100.0,
        ("lakhs/cumm", "thou/mm3"): 100.0,
        ("million/cumm", "mill/mm3"): 1.0,
        ("million/ul", "mill/mm3"): 1.0,
    }
    factor = conversions.get((u, e))
    return value * factor if factor is not None else None


def _range_text(ref: dict) -> str:
    return f"{ref['min']}–{ref['max']} {ref['unit']}"


def _term_explanation(name: str) -> str:
    terms = {
        "MCV": "MCV means the average size of your red blood cells.",
        "MCH": "MCH means the average amount of hemoglobin in each red blood cell.",
        "MCHC": "MCHC means how concentrated hemoglobin is inside red blood cells.",
        "RDW": "RDW shows how much your red blood cells differ in size.",
        "WBC": "WBC is the total white-blood-cell count.",
        "Neutrophils": "Neutrophils are white blood cells important in early immune responses.",
        "Lymphocytes": "Lymphocytes are white blood cells involved in immune defence, including many viral responses.",
        "Platelet Count": "Platelets help your blood form clots and stop bleeding.",
        "Mean Platelet Volume": "MPV is the average size of your platelets.",
        "Hematocrit": "Hematocrit is the percentage of blood volume occupied by red blood cells.",
        "RBC": "RBC is the number of red blood cells in your blood.",
        "Hemoglobin": "Hemoglobin is the protein in red blood cells that carries oxygen.",
    }
    return terms.get(name, "")


def _score_and_severity(deviation_pct: float):
    if deviation_pct <= 5:
        return "borderline", 9.0
    if deviation_pct <= 10:
        return "mild", 8.0
    if deviation_pct <= 25:
        return "moderate", 6.0
    if deviation_pct <= 50:
        return "significant", 3.0
    return "severe", 1.0


def interpret_parameter(param: CBCParameter) -> CBCParameter:
    canonical = _norm_name(param.name)
    param.name = canonical
    ref = _get_reference(canonical, param.unit)
    info = PARAM_INFO.get(canonical, {})
    param.weight = PARAMETER_WEIGHTS.get(canonical, 1)

    if not ref:
        param.status = "unknown"
        param.severity = "unknown"
        param.paramScore = None
        param.plainMeaning = info.get("plain", "")
        param.explanation = "This test was extracted, but no configured reference range is available, so it was not scored."
        return param

    param.referenceRange = ReferenceRange(min=ref["min"], max=ref["max"], unit=ref["unit"])
    comparison_value = _convert_value(param.value, param.unit, ref["unit"])
    if comparison_value is None:
        param.status = "unknown"
        param.severity = "unknown"
        param.paramScore = None
        param.plainMeaning = info.get("plain", "")
        param.explanation = f"The report uses {param.unit or 'an unspecified unit'}, which cannot be safely reconciled with the reference unit {ref['unit']}. This value was not scored."
        return param

    width = (ref["max"] - ref["min"]) or max(abs(ref["max"]), 1.0)
    if ref["min"] <= comparison_value <= ref["max"]:
        param.status = "normal"
        param.severity = "normal"
        param.paramScore = 10.0
        param.plainMeaning = info.get("plain", "")
        param.explanation = f"NORMAL — {canonical} is {param.value} {param.unit}, within the reference range of {_range_text(ref)}. { _term_explanation(canonical) }".strip()
        return param

    if comparison_value < ref["min"]:
        param.status = "low"
        deviation = (ref["min"] - comparison_value) / width * 100
        direction = f"below the lower limit of {ref['min']} {ref['unit']}"
    else:
        param.status = "high"
        deviation = (comparison_value - ref["max"]) / width * 100
        direction = f"above the upper limit of {ref['max']} {ref['unit']}"

    param.severity, param.paramScore = _score_and_severity(deviation)
    param.plainMeaning = info.get("plain", "")
    meaning = info.get(param.status, "")
    param.explanation = (
        f"{param.status.upper()} — {canonical} is {param.value} {param.unit}, {direction}. "
        f"Reference range: {_range_text(ref)}. {meaning} {_term_explanation(canonical)}"
    ).strip()
    return param


def compute_health_score(parameters: list[CBCParameter]):
    scoreable = [p for p in parameters if p.paramScore is not None and p.weight]
    if not scoreable:
        return None, []
    total_weight = sum(p.weight for p in scoreable)
    score = round(sum(p.paramScore * p.weight for p in scoreable) / total_weight, 1)
    breakdown = []
    for p in scoreable:
        if p.status == "normal":
            continue
        lost = round((10.0 - p.paramScore) * p.weight / total_weight, 2)
        reason = (
            f"{p.name} is {p.status} at {p.value} {p.unit}; reference {_range_text({'min': p.referenceRange.min, 'max': p.referenceRange.max, 'unit': p.referenceRange.unit})}. "
            f"It scored {p.paramScore}/10 and accounts for about {lost} lost points in the weighted score."
        )
        breakdown.append(ScoreBreakdownItem(name=p.name, status=p.status, severity=p.severity, paramScore=p.paramScore, weight=p.weight, reason=reason))
    breakdown.sort(key=lambda b: ((10 - b.paramScore) * b.weight, -b.weight), reverse=True)
    return score, breakdown


def build_summary(parameters: list[CBCParameter], health_score: Optional[float]) -> str:
    scoreable = [p for p in parameters if p.paramScore is not None]
    if not scoreable:
        return "The report was read, but no extracted CBC value could be safely compared with a configured reference range. No health score was invented."
    normal = [p for p in scoreable if p.status == "normal"]
    low = [p for p in scoreable if p.status == "low"]
    high = [p for p in scoreable if p.status == "high"]
    parts = [f"{len(normal)} of {len(scoreable)} compared CBC values are within the reference range."]
    if low:
        parts.append("Low: " + ", ".join(p.name for p in low[:6]) + ".")
    if high:
        parts.append("High: " + ", ".join(p.name for p in high[:6]) + ".")
    if health_score is not None:
        label = "good overall" if health_score >= 8.5 else "mostly within range" if health_score >= 6.5 else "needs review" if health_score >= 4.5 else "significantly outside range"
        parts.append(f"Overall weighted CBC score: {health_score}/10 ({label}).")
    parts.append("This is a reference-range comparison, not a diagnosis. The laboratory's own range and the person's age, sex, symptoms and clinical context can change interpretation.")
    return " ".join(parts)


def compute_risk_flags(parameters: list[CBCParameter]) -> list[RiskFlag]:
    by_name = {p.name: p for p in parameters}
    flags: list[RiskFlag] = []
    rank = {"normal": 0, "borderline": 1, "mild": 2, "moderate": 3, "significant": 4, "severe": 5}

    def status(n): return by_name.get(n).status if n in by_name else None
    def value(n):
        p = by_name.get(n)
        return f"{p.value} {p.unit}" if p else ""
    def level(names):
        worst = max((rank.get(by_name[n].severity, 0) for n in names if n in by_name), default=0)
        return "high" if worst >= 4 else "caution" if worst >= 2 else "info"

    anemia = [n for n in ("Hemoglobin", "RBC", "Hematocrit") if status(n) == "low"]
    if anemia:
        flags.append(RiskFlag(condition="Possible anemia pattern", level=level(anemia), reason="Low red-cell measures were found: " + ", ".join(f"{n} ({value(n)})" for n in anemia) + ". This is a screening pattern, not a diagnosis.", relatedParameters=anemia))
    if status("Hemoglobin") == "low" and status("MCV") == "low":
        flags.append(RiskFlag(condition="Low hemoglobin with small red cells", level=level(["Hemoglobin", "MCV"]), reason=f"Hemoglobin ({value('Hemoglobin')}) and MCV ({value('MCV')}) are both low. This pattern can occur with iron deficiency or thalassemia; CBC alone cannot identify the cause.", relatedParameters=["Hemoglobin", "MCV"]))
    if status("Hemoglobin") == "low" and status("MCV") == "high":
        flags.append(RiskFlag(condition="Low hemoglobin with large red cells", level=level(["Hemoglobin", "MCV"]), reason=f"Hemoglobin ({value('Hemoglobin')}) is low and MCV ({value('MCV')}) is high. This pattern can occur with B12/folate deficiency and other causes; CBC alone cannot identify the cause.", relatedParameters=["Hemoglobin", "MCV"]))
    for name, condition, reason in [
        ("Platelet Count", "Platelet count outside range", "Platelets help stop bleeding; an abnormal count can change bleeding/clotting risk depending on the degree and cause."),
        ("WBC", "White blood cell count outside range", "WBC abnormalities can occur with infection, inflammation, medicines and other causes."),
    ]:
        if status(name) in ("low", "high"):
            flags.append(RiskFlag(condition=condition, level=level([name]), reason=f"{name} is {status(name)} at {value(name)}. {reason}", relatedParameters=[name]))
    for name, condition, reason in [
        ("Lymphocytes", "Elevated lymphocytes", "This can occur with viral infections and other conditions."),
        ("Eosinophils", "Elevated eosinophils", "Common associations include allergic disease and some parasitic infections."),
        ("Neutrophils", "Abnormal neutrophils", "Neutrophil changes can occur with infection, inflammation, medicines and other causes."),
    ]:
        if status(name) in ("low", "high"):
            flags.append(RiskFlag(condition=condition, level=level([name]), reason=f"{name} is {status(name)} at {value(name)}. {reason}", relatedParameters=[name]))
    return flags


def interpret_cbc(parameters: list[CBCParameter]):
    enriched = [interpret_parameter(p) for p in parameters]
    health_score, breakdown = compute_health_score(enriched)
    summary = build_summary(enriched, health_score)
    risk_flags = compute_risk_flags(enriched)
    return enriched, health_score, breakdown, summary, risk_flags
