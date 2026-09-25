"""SECTION A - "What does THIS report show?"

Built only from the structured results of the current report
(app.blood.structured.build_structured). No disease / pattern logic here:
every statement is about one measured value versus its reference range.
"""

from __future__ import annotations

from app.blood.units import pretty_unit

# What each test measures + what a low / high value means, in plain words.
# Deliberately descriptive, never a diagnosis.
EXPLAIN = {
    "HGB": ("Hemoglobin is the protein in red blood cells that carries oxygen.",
            "Your value is below the range.", "Your value is above the range."),
    "HCT": ("Hematocrit (PCV) is the share of your blood made up of red blood cells.",
            "Your value is below the range.", "Your value is above the range."),
    "RBC": ("RBC count is the number of red blood cells in a small amount of blood.",
            "You have fewer red blood cells than the range.", "You have more red blood cells than the range."),
    "MCV": ("MCV is the average size of your red blood cells.",
            "Your red cells are, on average, smaller than the range.",
            "Your red cells are, on average, larger than the range."),
    "MCH": ("MCH is the average amount of hemoglobin in each red blood cell.",
            "Each red cell carries a little less hemoglobin than the range.",
            "Each red cell carries a little more hemoglobin than the range."),
    "MCHC": ("MCHC describes the average concentration of hemoglobin inside your red blood cells.",
             "The concentration is below the laboratory's range.",
             "The concentration is above the laboratory's range."),
    "RDW": ("RDW shows how much your red blood cells vary in size.",
            "Your red cells are more uniform in size than the range (rarely important on its own).",
            "Your red cells vary in size more than usual."),
    "WBC": ("WBC is the total number of white blood cells, which help fight infection.",
            "You have fewer white blood cells than the range.",
            "You have more white blood cells than the range."),
    "PLT": ("Platelets are cell fragments that help your blood clot.",
            "Your platelet count is below the range.", "Your platelet count is above the range."),
    "MPV": ("MPV is the average size of your platelets.",
            "Your platelets are, on average, smaller than the range.",
            "Your platelets are, on average, larger than the range."),
    "NEUTp": ("Neutrophils are the white cells that mainly fight bacteria. This is their share of all white cells.",
              "Their share is below the range.", "Their share is above the range."),
    "LYMp": ("Lymphocytes are white cells that mainly fight viruses. This is their share of all white cells.",
             "Their share is below the range.", "Their share is above the range."),
    "MONOp": ("Monocytes are white cells that help clean up infections. This is their share of all white cells.",
              "Their share is below the range.", "Their share is above the range."),
    "EOSp": ("Eosinophils are white cells involved in allergies and fighting parasites. This is their share of all white cells.",
             "Their share is below the range (usually not important on its own).",
             "Their share is above the range."),
    "BASOp": ("Basophils are a small group of white cells involved in allergic reactions. This is their share of all white cells.",
              "Their share is below the range.", "Their share is above the range."),
    "NEUT_abs": ("This is the actual number of neutrophils (bacteria-fighting white cells).",
                 "The count is below the range.", "The count is above the range."),
    "LYM_abs": ("This is the actual number of lymphocytes (virus-fighting white cells).",
                "The count is below the range.", "The count is above the range."),
    "MONO_abs": ("This is the actual number of monocytes.", "The count is below the range.",
                 "The count is above the range."),
    "EOS_abs": ("This is the actual number of eosinophils.", "The count is below the range.",
                "The count is above the range."),
    "BASO_abs": ("This is the actual number of basophils.", "The count is below the range.",
                 "The count is above the range."),
}

IMPORTANT_KEYS = ["HGB", "WBC", "RBC", "PLT", "MCV", "HCT"]
FALLBACK_NOTE = "General reference range used because a laboratory-specific range was not available."


def _fmt(v) -> str:
    if v is None:
        return ""
    t = f"{v:.6f}".rstrip("0").rstrip(".")
    return t or "0"


# Measured as % beyond the limit (not range width): a hemoglobin of 10.9 against a lower
# limit of 12.0 is a moderate drop even though the range is narrow.
LIMIT_GRADED = {"HGB": (0.05, 0.20), "HCT": (0.05, 0.20), "RBC": (0.05, 0.20),
                "WBC": (0.15, 0.50), "PLT": (0.15, 0.50), "NEUT_abs": (0.15, 0.50), "LYM_abs": (0.15, 0.50)}


def deviation(r: dict) -> str | None:
    """How far outside the range: mild / moderate / marked."""
    if r["status"] not in ("LOW", "HIGH"):
        return None
    lo, hi, v = r["normalizedReferenceLow"], r["normalizedReferenceHigh"], r["normalizedValue"]
    if r["key"] in LIMIT_GRADED:
        limit = lo if r["status"] == "LOW" else hi
        if limit:
            frac = abs(v - limit) / abs(limit)
            a, b = LIMIT_GRADED[r["key"]]
            return "mild" if frac < a else "moderate" if frac < b else "marked"
    if lo is None or hi is None or hi <= lo:
        ref = hi if r["status"] == "HIGH" else lo
        if not ref:
            return None
        frac = abs(v - ref) / abs(ref)
        return "mild" if frac < 0.1 else "moderate" if frac < 0.5 else "marked"
    width = hi - lo
    gap = (lo - v) if r["status"] == "LOW" else (v - hi)
    frac = gap / width
    return "mild" if frac < 0.5 else "moderate" if frac < 1.5 else "marked"


_DEV_PHRASE = {"mild": "a small difference", "moderate": "a moderate difference",
               "marked": "a large difference"}


def _range_text(r: dict) -> str:
    disp = r.get("referenceDisplay") or ""
    unit = pretty_unit(r.get("referenceUnit") or r.get("unit") or "")
    if not disp:
        return "not available"
    return disp.replace(" (", f" {unit} (") if " (" in disp else f"{disp} {unit}".strip()


def result_line(r: dict) -> dict:
    """One result in plain terms, for the UI."""
    status = r["status"]
    what, low_txt, high_txt = EXPLAIN.get(r["key"], ("", "Your value is below the range.",
                                                    "Your value is above the range."))
    dev = deviation(r)
    meaning = what
    if status in ("LOW", "HIGH"):
        txt = low_txt if status == "LOW" else high_txt
        meaning += " " + txt
        if dev:
            meaning = meaning.rstrip(".") + f" - {_DEV_PHRASE[dev]}."
    elif status == "UNCERTAIN":
        meaning += (" Your report gives different ranges for men and women; your value is normal for "
                    "one and outside the range for the other. Adding your sex in Settings gives an exact result.")
    elif status == "NORMAL":
        meaning += " Your value is within the range."

    from_report = str(r.get("referenceSource") or "").startswith("report")
    return {
        "key": r["key"],
        "name": r["name"],
        "value": r["value"],
        "unit": pretty_unit(r["unit"] or r.get("assumedUnit") or r["normalizedUnit"]),
        "rawValue": r["rawValue"],
        "status": status,
        "arrow": {"LOW": "↓", "HIGH": "↑"}.get(status, ""),
        "deviation": dev,
        "referenceText": _range_text(r),
        "referenceFromReport": from_report,
        "referenceNote": None if from_report else FALLBACK_NOTE,
        "meaning": meaning.strip(),
        "needsVerification": bool(r["suspect"]),
        "verificationNotes": r.get("notes", []) if r["suspect"] else [],
        "suggestedValue": r.get("suggestedValue"),
        "extractionConfidence": r["extractionConfidence"],
    }


def critical_alerts(results: list[dict]) -> list[dict]:
    """Values that need prompt medical attention regardless of any pattern."""
    v = {r["key"]: r["normalizedValue"] for r in results if not r["suspect"]}
    alerts = []
    if v.get("HGB") is not None and v["HGB"] < 7:
        alerts.append({"level": "critical", "message": f"Hemoglobin is very low ({_fmt(v['HGB'])} g/dL). "
                       "Please contact a doctor today."})
    if v.get("PLT") is not None and v["PLT"] < 20:
        alerts.append({"level": "critical", "message": f"Platelets are very low ({_fmt(v['PLT'])} ×10³/µL), "
                       "which increases bleeding risk. Please seek medical care promptly."})
    elif v.get("PLT") is not None and v["PLT"] < 50:
        alerts.append({"level": "warning", "message": f"Platelets are low ({_fmt(v['PLT'])} ×10³/µL). "
                       "Please see a doctor soon."})
    anc = v.get("NEUT_abs")
    if anc is None and v.get("WBC") is not None and v.get("NEUTp") is not None:
        anc = v["WBC"] * v["NEUTp"] / 100
    if anc is not None and anc < 0.5:
        alerts.append({"level": "critical", "message": f"Neutrophils (infection-fighting cells) are very low "
                       f"({_fmt(round(anc, 2))} ×10³/µL). If you get a fever, seek care immediately."})
    if v.get("WBC") is not None and v["WBC"] > 50:
        alerts.append({"level": "critical", "message": f"White cell count is extremely high ({_fmt(v['WBC'])} "
                       "×10³/µL). Please contact a doctor today."})
    return alerts


def analyze_current_report(results: list[dict]) -> dict:
    """Section A payload."""
    lines = [result_line(r) for r in results]
    usable = [l for l in lines if not l["needsVerification"]]
    attention = [l for l in usable if l["status"] in ("LOW", "HIGH", "UNCERTAIN")]
    order = {"marked": 0, "moderate": 1, "mild": 2, None: 3}
    attention.sort(key=lambda l: (order[l["deviation"]], l["name"]))
    verify = [l for l in lines if l["needsVerification"]]
    normal = [l for l in usable if l["status"] == "NORMAL"]
    important_normal = [l for k in IMPORTANT_KEYS for l in normal if l["key"] == k]

    n_ab = len([l for l in attention if l["status"] in ("LOW", "HIGH")])
    if not lines:
        headline = "No CBC values could be read from this report."
    elif n_ab == 0 and not attention:
        headline = "All results we could read are within the reference ranges."
    elif len(normal) > len(attention):
        headline = "Most of your results are within the reference ranges."
    else:
        headline = "Several of your results are outside the reference ranges."
    parts = []
    if n_ab:
        parts.append(f"{n_ab} result{'s' if n_ab != 1 else ''} need{'s' if n_ab == 1 else ''} attention.")
    unc = len(attention) - n_ab
    if unc:
        parts.append(f"{unc} result{'s' if unc != 1 else ''} depend{'s' if unc == 1 else ''} on your sex (not known).")
    if verify:
        parts.append(f"{len(verify)} value{'s' if len(verify) != 1 else ''} need{'s' if len(verify) == 1 else ''} "
                     "verification before they can be used.")

    return {
        "title": "CBC Report Summary",
        "headline": headline,
        "details": parts,
        "counts": {"total": len(lines), "normal": len(normal), "attention": n_ab,
                   "uncertain": unc, "needsVerification": len(verify)},
        "attention": attention,
        "importantNormal": important_normal,
        "needsVerification": verify,
        "allResults": lines,
        "alerts": critical_alerts(results),
        "usesFallbackRanges": any(not l["referenceFromReport"] for l in lines),
        "note": "This section describes only the current report. It is not a diagnosis.",
    }
