"""Demo patient with four CBC reports (Jan-Sep 2026) used to show Section A + B end to end.
Values are consistent (absolute = WBC x %, Hb/Hct/RBC indices agree) except one deliberate
OCR-style misread in the July report."""

def P(name, value, unit, ref, raw=None):
    return {"name": name, "value": float(value), "rawValue": raw or str(value), "unit": unit, "referenceText": ref}

def cbc(hb, hct, rbc, mcv, mch, mchc, rdw, wbc, neut, lym, mono, eos, baso, plt, eos_raw=None):
    ab = lambda pct: round(wbc * pct / 100, 2)
    return [
        P("Hemoglobin", hb, "g/dL", "M: 13.0 - 17.0 F: 12.0 - 15.5"), P("Hematocrit (PCV)", hct, "%", "M: 40 - 50 F: 36 - 46"),
        P("RBC Count", rbc, "mill/cumm", "4.0 - 5.2"), P("MCV", mcv, "fL", "80 - 100"), P("MCH", mch, "pg", "27 - 32"),
        P("MCHC", mchc, "g/dL", "32 - 36"), P("RDW-CV", rdw, "%", "11.5 - 14.5"), P("Total WBC count", wbc, "10^3/uL", "4.0 - 10.0"),
        P("Neutrophils", neut, "%", "40 - 75"), P("Lymphocytes", lym, "%", "20 - 45"), P("Monocytes", mono, "%", "2 - 10"),
        P("Eosinophils", eos, "%", "1 - 6", raw=eos_raw), P("Basophils", baso, "%", "0 - 2"),
        P("Absolute Neutrophil Count", ab(neut), "10^3/uL", "2.0 - 7.0"), P("Absolute Eosinophil Count", ab(eos) if not eos_raw else ab(8.1), "10^3/uL", "0.02 - 0.50"),
        P("Platelet Count", plt, "10^3/uL", "150 - 410")]

REPORTS = [
    {"reportId": "jan", "reportDate": "2026-01-10", "patientSex": "female",
     "parameters": cbc(13.2, 39.6, 4.60, 86.1, 28.7, 33.3, 13.4, 5.6, 58, 30, 5, 7.0, 0.5, 265)},
    {"reportId": "apr", "reportDate": "2026-04-12", "patientSex": "female",
     "parameters": cbc(12.6, 38.4, 4.57, 84.0, 27.6, 32.8, 14.1, 5.4, 57, 30, 5, 7.6, 0.4, 290)},
    # July: eosinophil % printed as 8.1 but OCR read "81" -> must be flagged and excluded
    {"reportId": "jul", "reportDate": "2026-07-15", "patientSex": "female",
     "parameters": cbc(11.8, 36.9, 4.56, 81.0, 25.9, 32.0, 14.9, 5.5, 56, 31, 5, 81, 0.5, 318, eos_raw="81")},
    {"reportId": "sep", "reportDate": "2026-09-18", "patientSex": "female",
     "parameters": cbc(10.9, 34.9, 4.47, 78.0, 24.4, 31.2, 16.2, 5.3, 55, 31, 5, 8.6, 0.4, 341)},
]
PATIENT = {"sex": "female", "age": 34, "conditions": [], "allergies": ["dust mite"],
           "symptoms": ["tiredness", "breathless on stairs"], "medications": [], "pregnant": False}
