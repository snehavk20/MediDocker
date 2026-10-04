"""SECTION B pattern engine - "What do my current + previous reports suggest?"

Deterministic, explainable rules over:
  * the current report's structured results (status vs applicable range)
  * trends across previous reports (app.blood.trends)
  * patient information the user actually provided

Principles
  * One out-of-range value never becomes a pattern: a pattern needs several related
    markers OR persistence across reports.
  * CBC alone cannot diagnose; tests that would clarify (ferritin, B12, smear, ...)
    are listed as helpful information, not as instructions.
  * The score is a PATTERN MATCH score built from listed evidence points - it is not a
    probability of disease and has not been clinically validated.
  * Values that need verification are never used.
"""

from __future__ import annotations

import re

from app.blood.units import pretty_unit

CAUTION = "This is a pattern identified from your laboratory results, not a confirmed diagnosis."
SCORE_NOTE = ("This score shows how closely your available results match a predefined pattern. "
              "It is NOT the probability that you have a condition.")

SYMPTOMS = {
    "anemia": ["tired", "fatigue", "weak", "breath", "dizz", "pale", "palpitation", "faint", "cold hands"],
    "bleeding": ["bleed", "bruis", "heavy period", "black stool", "blood in stool", "nosebleed", "nose bleed", "gum"],
    "infection": ["fever", "cough", "sore throat", "infection", "chills", "burning urine", "sweat"],
    "allergy": ["itch", "rash", "sneez", "wheez", "hives", "runny nose", "asthma", "eczema"],
}
CONDITIONS = {
    "iron": ["anemia", "anaemia", "heavy period", "menorrhagia", "ulcer", "piles", "hemorrhoid", "celiac",
             "coeliac", "ibd", "crohn", "colitis", "bariatric", "pregnan", "kidney", "ckd"],
    "macro": ["hypothyroid", "thyroid", "liver", "alcohol", "celiac", "coeliac", "gastritis", "vegan"],
    "normo": ["kidney", "ckd", "arthritis", "lupus", "inflammat", "cancer", "hiv", "tuberculosis", "tb"],
    "thal": ["thalassemia", "thalassaemia"],
    "allergy": ["allerg", "asthma", "eczema", "dermatitis", "rhinitis", "sinus"],
    "wbc_low": ["hiv", "lupus", "chemo", "cancer", "autoimmune"],
    "plt": ["liver", "dengue", "malaria", "itp", "lupus"],
    "red_high": ["smok", "copd", "lung", "sleep apnea", "sleep apnoea", "heart"],
}
MEDICINES = {  # medicine -> which effect may be relevant (only shown if the user listed it)
    "metformin": ("macro", "can lower vitamin B12 over time"),
    "omeprazole": ("iron", "can reduce iron and B12 absorption"),
    "pantoprazole": ("iron", "can reduce iron and B12 absorption"),
    "esomeprazole": ("iron", "can reduce iron and B12 absorption"),
    "rabeprazole": ("iron", "can reduce iron and B12 absorption"),
    "methotrexate": ("macro", "can affect folate and blood counts"),
    "aspirin": ("iron", "can increase the risk of stomach bleeding"),
    "ibuprofen": ("iron", "can increase the risk of stomach bleeding"),
    "diclofenac": ("iron", "can increase the risk of stomach bleeding"),
    "clopidogrel": ("iron", "can increase bleeding"),
    "warfarin": ("iron", "can increase bleeding"),
    "carbamazepine": ("wbc_low", "can sometimes lower white cells"),
    "valproate": ("plt", "can sometimes lower platelets"),
    "heparin": ("plt", "can sometimes lower platelets"),
    "prednisolone": ("wbc_high", "commonly raises the white cell count"),
    "prednisone": ("wbc_high", "commonly raises the white cell count"),
    "dexamethasone": ("wbc_high", "commonly raises the white cell count"),
}


def _fmt(v) -> str:
    if v is None:
        return ""
    t = f"{v:.2f}".rstrip("0").rstrip(".")
    return t or "0"


def _plain_titles() -> dict:
    """Plain-language titles shared with the summary screen (data/explanations.json)."""
    global _PLAIN
    if _PLAIN is None:
        import json
        from pathlib import Path
        try:
            data = json.loads((Path(__file__).resolve().parent / "data" / "explanations.json").read_text(encoding="utf-8"))
            _PLAIN = {k: v["title"] for k, v in data.get("patterns", {}).items()}
        except (OSError, ValueError):
            _PLAIN = {}
    return _PLAIN


_PLAIN: dict | None = None


def _strength(score: int) -> str:
    return "Strong" if score >= 70 else "Moderate" if score >= 45 else "Weak"


class Ctx:
    """Everything the rules may look at, with source labels kept separate."""

    def __init__(self, current: list[dict], trends: dict, patient: dict | None):
        self.cur = {r["key"]: r for r in current if not r.get("suspect") or r.get("userVerified")}
        self.trends = trends
        self.params = trends.get("parameters", {})
        self.mode = trends.get("mode", "single")
        self.n = trends.get("reportCount", 1)
        self.patient = patient or {}

    # current report
    def st(self, k):
        r = self.cur.get(k)
        return r["status"] if r else None

    def v(self, k):
        r = self.cur.get(k)
        return r["normalizedValue"] if r else None

    def low(self, k):
        return self.st(k) == "LOW"

    def high(self, k):
        return self.st(k) == "HIGH"

    def cur_line(self, k) -> str:
        r = self.cur.get(k)
        if not r:
            return ""
        word = {"LOW": "low", "HIGH": "high", "NORMAL": "within range", "UNCERTAIN": "depends on sex"}[r["status"]]
        rng = r.get("referenceDisplay") or ""
        src = "lab range" if str(r.get("referenceSource", "")).startswith("report") else "general range"
        return f"{r['name']}: {_fmt(r['value'])} {pretty_unit(r['unit'])} - {word} ({src} {rng})".replace("  ", " ")

    # trends
    def tr(self, k) -> dict:
        return self.params.get(k, {})

    def trending(self, k, direction) -> bool:
        return self.tr(k).get("direction") == direction and self.tr(k).get("points", 0) >= 2

    def persistent(self, k, status) -> int:
        t = self.tr(k)
        return t.get("consecutiveAbnormal", 0) if t.get("latestStatus") == status else 0

    def trend_line(self, k) -> dict | None:
        t = self.tr(k)
        if t.get("points", 0) < 2:
            return None
        return {"key": k, "name": t["name"], "series": t.get("seriesText", ""), "arrow": t.get("arrow", ""),
                "direction": t.get("direction"), "sentence": t.get("sentence", ""),
                "values": t["values"], "dates": t["dates"], "statuses": t["statuses"],
                "refLow": t.get("refLow"), "refHigh": t.get("refHigh")}

    # patient information
    def _texts(self, field):
        v = self.patient.get(field) or []
        if isinstance(v, str):
            v = [x.strip() for x in re.split(r"[,;\n]", v)]
        return [x for x in v if x]

    def symptoms_matching(self, group):
        return [s for s in self._texts("symptoms") if any(k in s.lower() for k in SYMPTOMS[group])]

    def conditions_matching(self, group):
        return [c for c in self._texts("conditions") if any(k in c.lower() for k in CONDITIONS[group])]

    def allergies(self):
        return [a for a in self._texts("allergies") if a.lower() not in ("none", "no", "nil", "na", "n/a")]

    def medicines_matching(self, group):
        out = []
        for m in self._texts("medications"):
            for name, (grp, effect) in MEDICINES.items():
                if name in m.lower() and grp == group:
                    out.append(f"{m} ({effect})")
        return out

    @property
    def sex(self):
        return self.patient.get("sex")

    @property
    def age(self):
        return self.patient.get("age")


class Pattern:
    def __init__(self, pid, title, ctx: Ctx, keys):
        self.id, self.title, self.ctx, self.keys = pid, title, ctx, keys
        self.points: list[tuple[str, int]] = [("Pattern criteria met", 20)]
        self.why: list[str] = []
        self.current: list[str] = []
        self.trend_keys: list[str] = []
        self.patient_ctx: list[str] = []
        self.contra: list[str] = []
        self.missing: list[str] = []
        self.associations: list[str] = []
        self.helpful: list[str] = []
        self.meaning = ""
        self.what = ""
        self.next = ""
        self.needs_info: list[str] = []

    def add(self, factor, pts):
        self.points.append((factor, pts))

    def evidence_markers(self, keys, bad_status, label="Current report"):
        n = 0
        for k in keys:
            if self.ctx.st(k) == bad_status:
                n += 1
                self.current.append(self.ctx.cur_line(k))
        return n

    def add_trends(self, keys_dirs):
        """keys_dirs: [(key, 'decreasing'|'increasing')] -> points for each supporting trend."""
        n = 0
        for k, d in keys_dirs:
            if self.ctx.trending(k, d):
                n += 1
                self.trend_keys.append(k)
                t = self.ctx.tr(k)
                self.why.append(f"{t['name']} {'decreased' if d == 'decreasing' else 'increased'} "
                                f"{t.get('seriesText', '')} over {t.get('durationText', '')}")
        if n:
            per = 8 if self.ctx.n >= 3 else 5
            self.add(f"{n} related marker(s) changing in the same direction", min(24, per * n))
        if n >= 3:
            self.add("Several related markers agree", 10)
        return n

    def add_persistence(self, key, status):
        p = self.ctx.persistent(key, status)
        if p >= 3:
            self.add(f"Out of range in the last {p} results", 20)
        elif p == 2:
            self.add("Out of range in the last 2 results", 12)
        return p

    def add_patient(self, sym_group=None, cond_group=None, med_group=None):
        if sym_group:
            s = self.ctx.symptoms_matching(sym_group)
            if s:
                self.patient_ctx.append("Symptoms you reported: " + ", ".join(s))
                self.add("Related symptoms reported", min(10, 5 * len(s)))
        if cond_group:
            c = self.ctx.conditions_matching(cond_group)
            if c:
                self.patient_ctx.append("Known condition(s): " + ", ".join(c))
                self.add("Relevant known condition", 5)
        if med_group:
            m = self.ctx.medicines_matching(med_group)
            if m:
                self.patient_ctx.append("Medicine(s) that may be relevant: " + "; ".join(m))

    def missing_markers(self, keys, why):
        for k in keys:
            if k not in self.ctx.cur:
                self.missing.append(f"{k} {why}")
                self.add(f"{k} not available", -5)

    def to_dict(self) -> dict:
        score = sum(p for _, p in self.points)
        # "Strong" needs at least 3 reports; one report can be at most "Moderate"
        cap = 60 if self.ctx.mode == "single" else 69 if self.ctx.mode == "pair" else 95
        if score > cap:
            reason = (f"Limited history ({self.ctx.n} report{'s' if self.ctx.n != 1 else ''})" if cap < 95
                      else "Maximum score (a pattern match is never certainty)")
            self.points.append((reason, cap - score))
            score = cap
        if score < 5:
            self.points.append(("Minimum score", 5 - score))
            score = 5
        basis = ("Current report only" if self.ctx.mode == "single" else
                 f"{self.ctx.n} reports over {self.ctx.tr(self.keys[0]).get('durationText') or 'time'}")
        plain = _plain_titles().get(self.id)
        if plain and "developing" in self.title.lower():
            plain = "Your iron may be starting to run low"
        return {
            "id": self.id,
            "title": plain or self.title,
            "plainTitle": plain,
            "medicalTitle": self.title,
            "strength": _strength(score),
            "score": score,
            "scoreNote": SCORE_NOTE,
            "scoreBreakdown": [{"factor": f, "points": p} for f, p in self.points],
            "basedOn": basis,
            "whatMightBeHappening": self.what,
            "why": [w for w in self.why if w],
            "currentReport": [c for c in dict.fromkeys(self.current) if c],
            "trends": [t for t in (self.ctx.trend_line(k) for k in dict.fromkeys(self.trend_keys or self.keys)) if t],
            "patientContext": self.patient_ctx,
            "contradicting": self.contra,
            "whatThisMeans": self.meaning,
            "associations": self.associations,
            "helpfulInformation": self.helpful,
            "missingInformation": self.missing + self.needs_info,
            "whatToDo": self.next,
            "caution": CAUTION,
            "keys": self.keys,
        }


def _marginal(c: Ctx, k: str, margin: float = 0.03) -> bool:
    r = c.cur.get(k)
    lo = r and r.get("normalizedReferenceLow")
    return bool(lo) and (lo - r["normalizedValue"]) / lo < margin


ANEMIA_NEXT = ("If this continues, or you have symptoms such as unusual tiredness, weakness, shortness of "
               "breath or dizziness, consider discussing these results with a healthcare professional.")


def _anemia_patterns(c: Ctx) -> list[Pattern]:
    out = []
    hgb_low = c.low("HGB")
    hgb_down = c.trending("HGB", "decreasing") and c.n >= 3
    mcv_low, mcv_high = c.low("MCV"), c.high("MCV")
    micro_trend = c.trending("MCV", "decreasing") or c.trending("MCH", "decreasing")

    if c.st("HGB") == "UNCERTAIN":
        return out    # sex unknown - handled as missing information by the caller

    # Borderline: every low red-cell value is within 3% of its lower limit, and it is neither
    # persistent nor falling -> not a pattern (Section A still shows the small deviations)
    if hgb_low and not hgb_down and c.persistent("HGB", "LOW") < 2:
        lows = [k for k in ("HGB", "HCT", "RBC", "MCV", "MCH", "MCHC") if c.low(k)]
        if all(_marginal(c, k) for k in lows):
            return out

    # ── iron-deficiency-type (microcytic) ────────────────────────────────
    if (hgb_low and (mcv_low or c.low("MCH"))) or (hgb_down and micro_trend and (mcv_low or c.low("MCH") or
                                                                              c.trending("MCV", "decreasing"))):
        developing = not hgb_low
        p = Pattern("iron_deficiency_type", "Possible iron-deficiency-type anemia pattern" if not developing
                    else "Possible developing iron-deficiency-type pattern (values still near the range)",
                    c, ["HGB", "MCV", "MCH", "MCHC", "RDW", "HCT", "RBC"])
        n = p.evidence_markers(["HGB", "HCT", "MCV", "MCH", "MCHC"], "LOW")
        if c.high("RDW"):
            n += 1
            p.current.append(c.cur_line("RDW"))
        p.add(f"{n} related marker(s) out of range in the current report", min(32, 8 * n))
        p.add_trends([("HGB", "decreasing"), ("MCV", "decreasing"), ("MCH", "decreasing"),
                      ("HCT", "decreasing"), ("MCHC", "decreasing")])
        p.add_persistence("HGB", "LOW")
        if "RDW" not in c.cur:
            p.missing.append("RDW (red cell size variation) was not in the report - it helps separate iron "
                             "deficiency from other causes of small red cells")
            p.add("RDW not available", -5)
        elif not c.high("RDW"):
            p.contra.append("RDW is within range; in iron deficiency it is often raised")
            p.add("RDW within range", -8)
        rbc, mcv = c.v("RBC"), c.v("MCV")
        if rbc and mcv and mcv / rbc < 13 and not c.low("RBC"):
            p.contra.append(f"Red cell count is not low (MCV/RBC = {mcv / rbc:.1f}); this pattern can also be "
                            "seen with an inherited trait such as thalassemia")
            p.add("Red cell count not low", -10)
        p.add_patient("anemia", "iron", "iron")
        p.add_patient("bleeding")
        thal = c.conditions_matching("thal")
        if thal:
            p.contra.append("You reported thalassemia, which can also cause small red cells")
        p.what = ("Several measurements related to your red blood cells are low and/or have been falling: "
                  "the cells are smaller and carry less hemoglobin than before.") if not developing else \
            ("Your hemoglobin is still within (or close to) the range, but it and your red-cell size have been "
             "falling steadily across reports.")
        p.meaning = ("In simple terms, your blood's oxygen-carrying measurements have gone down together. "
                     "This combination is often seen with iron deficiency, among other causes.")
        p.associations = ["Iron deficiency (low iron intake or absorption)", "Blood loss (for example heavy "
                          "periods or bleeding from the stomach/intestine)"]
        if c.sex == "female" and c.age and 12 <= c.age <= 50:
            p.associations.append("In women of reproductive age, menstrual blood loss is a common contributor")
        if rbc and mcv and mcv / rbc < 13:
            p.associations.append("Inherited red-cell traits such as thalassemia trait")
        if c.patient.get("pregnant"):
            p.patient_ctx.append("Pregnancy (provided by you): iron needs are higher and normal ranges differ")
        p.helpful = ["Ferritin and iron studies (serum iron, TIBC, transferrin saturation)",
                     "Reticulocyte count", "A peripheral blood smear"]
        if rbc and mcv and mcv / rbc < 13:
            p.helpful.append("Hemoglobin electrophoresis (to look for thalassemia trait)")
        p.next = ANEMIA_NEXT
        out.append(p)

    # ── macrocytic ───────────────────────────────────────────────────────
    elif (hgb_low or hgb_down) and (mcv_high or c.trending("MCV", "increasing")):
        p = Pattern("macrocytic", "Possible macrocytic (large red cell) anemia pattern", c,
                    ["HGB", "MCV", "MCH", "RDW", "HCT", "RBC"])
        n = p.evidence_markers(["HGB", "HCT", "RBC"], "LOW") + p.evidence_markers(["MCV", "MCH"], "HIGH")
        p.add(f"{n} related marker(s) out of range in the current report", min(32, 8 * n))
        p.add_trends([("HGB", "decreasing"), ("MCV", "increasing"), ("MCH", "increasing")])
        p.add_persistence("HGB", "LOW")
        if c.low("WBC") or c.low("PLT"):
            p.why.append("White cells and/or platelets are also low, which fits B12/folate-related patterns")
            p.add("Other cell lines also low", 5)
        p.add_patient("anemia", "macro", "macro")
        p.what = "Your hemoglobin is low or falling while your red cells are larger than usual."
        p.meaning = ("Large red cells together with low hemoglobin are often seen when the body is short of "
                     "vitamin B12 or folate, but there are other causes too.")
        p.associations = ["Low vitamin B12 or folate", "Alcohol use", "Thyroid or liver conditions",
                          "Some medicines"]
        p.helpful = ["Vitamin B12 and folate levels", "Reticulocyte count", "Thyroid and liver function tests",
                     "A peripheral blood smear"]
        p.next = ANEMIA_NEXT
        out.append(p)

    # ── normocytic ───────────────────────────────────────────────────────
    elif hgb_low and c.st("MCV") == "NORMAL":
        chrom_known = "MCH" in c.cur and "MCHC" in c.cur
        hypo = c.low("MCH") or c.low("MCHC")
        title = ("Possible normocytic anemia pattern with paler red cells" if hypo else
                 "Possible normocytic normochromic anemia pattern" if chrom_known else
                 "Possible normocytic anemia pattern")
        p = Pattern("normocytic", title, c, ["HGB", "HCT", "RBC", "MCV", "MCH", "MCHC"])
        n = p.evidence_markers(["HGB", "HCT", "RBC", "MCH", "MCHC"], "LOW")
        p.current.append(c.cur_line("MCV"))
        if n < 2 and c.mode == "single":
            return out          # a single low hemoglobin in one report is not a pattern
        p.add(f"{n} related marker(s) out of range in the current report", min(32, 8 * n))
        p.add_trends([("HGB", "decreasing"), ("HCT", "decreasing"), ("RBC", "decreasing")])
        p.add_persistence("HGB", "LOW")
        if not chrom_known:
            p.missing.append("MCH/MCHC were not both available, so red-cell color could not be judged")
            p.add("MCH/MCHC incomplete", -5)
        p.add_patient("anemia", "normo")
        p.add_patient(None, "iron", "iron")
        p.what = "Your hemoglobin is below the range while your red cells are a normal size."
        p.meaning = ("Low hemoglobin with normal-sized red cells has several possible explanations, such as "
                     "recent blood loss, long-term illness or inflammation, kidney problems, or an early "
                     "or mixed deficiency.")
        p.associations = ["Recent blood loss", "Long-term inflammation or illness", "Kidney problems",
                          "Early iron deficiency"]
        p.helpful = ["Reticulocyte count", "Ferritin and iron studies", "Kidney function tests"]
        p.next = ANEMIA_NEXT
        out.append(p)
    return out


def _simple_persistent(c: Ctx, pid, title, key, status, what, meaning, assoc, helpful, nxt,
                       extra_keys=(), sym=None, cond=None, med=None, min_single_markers=None):
    """Patterns driven mainly by one count that stays out of range across reports."""
    if c.st(key) != status:
        return None
    pers = c.persistent(key, status)
    related = [k for k in extra_keys if c.st(k) == status]
    single_ok = min_single_markers is not None and len(related) + 1 >= min_single_markers
    if pers < 2 and not single_ok:
        return None
    p = Pattern(pid, title, c, [key, *extra_keys])
    p.evidence_markers([key, *extra_keys], status)
    p.add_persistence(key, status)
    if pers >= 2:
        t = c.tr(key)
        p.why.append(f"{t['name']} has been {'below' if status == 'LOW' else 'above'} the range in your last "
                     f"{pers} results ({t.get('seriesText', '')})")
    p.add_trends([(key, "decreasing" if status == "LOW" else "increasing")] +
                 [(k, "decreasing" if status == "LOW" else "increasing") for k in extra_keys])
    if related:
        p.add(f"{len(related)} related marker(s) also {status.lower()}", 6 * len(related))
    p.add_patient(sym, cond, med)
    p.what, p.meaning, p.associations, p.helpful, p.next = what, meaning, assoc, helpful, nxt
    return p


def _eosinophil_pattern(c: Ctx) -> Pattern | None:
    pct_high, abs_high = c.high("EOSp"), c.high("EOS_abs")
    if not (pct_high or abs_high):
        return None
    pers_pct, pers_abs = c.persistent("EOSp", "HIGH"), c.persistent("EOS_abs", "HIGH")
    abs_val = c.v("EOS_abs")
    abs_calc = None
    if abs_val is None and c.v("WBC") is not None and c.v("EOSp") is not None:
        abs_calc = c.v("WBC") * c.v("EOSp") / 100
    if abs_high:
        title = ("Persistently raised eosinophil count" if pers_abs >= 2 else "Raised eosinophil count")
    else:
        if pers_pct < 2:
            return None      # one raised percentage in one report stays in Section A
        title = "Persistent elevation in eosinophil percentage"
    p = Pattern("eosinophil", title, c, ["EOSp", "EOS_abs", "WBC"])
    p.evidence_markers(["EOSp", "EOS_abs"], "HIGH")
    p.add_persistence("EOS_abs" if abs_high else "EOSp", "HIGH")
    p.add_trends([("EOSp", "increasing"), ("EOS_abs", "increasing")])
    if pers_pct >= 2:
        t = c.tr("EOSp")
        p.why = [w for w in p.why if not w.startswith("Eosinophils increased")]
        p.why.append(f"Eosinophil percentage has remained above the laboratory range ({t.get('seriesText', '')} %)")
    if abs_high:
        p.why.append("The absolute eosinophil count is also above the range")
        p.add("Absolute count raised", 15)
    elif abs_val is not None:
        t = c.tr("EOS_abs")
        p.contra.append("The absolute eosinophil count is within the laboratory range"
                        + (f" ({t.get('seriesText')})" if t.get("seriesText") else ""))
        p.add("Absolute count within range", -15)
    elif abs_calc is not None:
        p.needs_info.append(f"The report has no absolute eosinophil count; calculated from WBC it is about "
                            f"{abs_calc:.2f} ×10³/µL (typical upper limit about 0.5)")
        if abs_calc <= 0.5:
            p.contra.append("The calculated absolute eosinophil count is within the usual range")
            p.add("Calculated absolute count within usual range", -10)
    allergies = c.allergies() + c.conditions_matching("allergy")
    if allergies:
        p.patient_ctx.append("Known allergy / related condition: " + ", ".join(dict.fromkeys(allergies)))
        p.add("Known allergy provided", 5)
    p.add_patient("allergy")
    if c.patient.get("medications"):
        p.patient_ctx.append("You listed medicines - some medicines can raise eosinophils; a doctor can check this")
    p.what = ("Your eosinophils - white cells involved in allergies and fighting parasites - have been "
              "higher than the range" + (" as a share of white cells, while their actual number is within range."
                                         if not abs_high and abs_val is not None else "."))
    p.meaning = "An increased eosinophil level can occur with allergies, certain infections (such as worms), " \
                "medication reactions, and other causes. This pattern alone does not identify the cause."
    p.associations = ["Allergies (including asthma, eczema, hay fever)", "Parasitic (worm) infections",
                      "Reactions to medicines"]
    if allergies:
        p.associations[0] += " - may be relevant given the allergy you reported"
    p.helpful = ["A repeat CBC with absolute eosinophil count", "Stool examination if symptoms suggest worms",
                 "Review of medicines and allergy history with a doctor"]
    p.next = ("If you have itching, rash, wheezing, cough or stomach symptoms, or the level keeps rising, "
              "consider discussing it with a healthcare professional.")
    return p


def run_patterns(current: list[dict], trends: dict, patient: dict | None = None) -> dict:
    c = Ctx(current, trends, patient)
    patterns: list[Pattern] = []

    patterns += _anemia_patterns(c)

    # red cells high
    if c.high("HGB") or c.high("HCT"):
        key = "HGB" if c.high("HGB") else "HCT"
        p = _simple_persistent(
            c, "erythrocytosis", "Possible persistently high red-cell pattern", key, "HIGH",
            "Your hemoglobin/hematocrit has been above the range, meaning your blood has more red cells than usual.",
            "This is often temporary (for example with dehydration) but, if it persists, it is worth checking why.",
            ["Dehydration", "Smoking", "Living at high altitude", "Lung or sleep-breathing problems"],
            ["A repeat CBC when well hydrated", "Oxygen levels", "Further tests a doctor may consider (e.g. EPO)"],
            "If this persists on repeat testing, consider discussing it with a healthcare professional.",
            extra_keys=tuple(k for k in ("HCT", "RBC") if k != key), cond="red_high", min_single_markers=3)
        if p:
            patterns.append(p)

    # white cells
    for pid, title, key, status, what, meaning, assoc, helpful, sym, cond, med, extra in [
        ("leukocytosis", "Persistently raised white cell count", "WBC", "HIGH",
         "Your total white cell count has stayed above the range.",
         "White cells often rise during infections or inflammation, with stress, smoking or some medicines. "
         "A rise that persists across reports is worth understanding.",
         ["Ongoing infection or inflammation", "Smoking", "Some medicines (e.g. steroids)", "Stress"],
         ["A differential count (which white cells are raised)", "Inflammation markers (CRP/ESR)",
          "A peripheral blood smear if it persists"], "infection", None, "wbc_high", ("NEUT_abs", "LYM_abs")),
        ("leukopenia", "Persistently low white cell count", "WBC", "LOW",
         "Your total white cell count has stayed below the range.",
         "Low white cells can follow viral infections, occur with some medicines or vitamin deficiencies, and in "
         "some people are simply their normal level. Persistence across reports is worth discussing.",
         ["Recent viral infections", "Some medicines", "Low vitamin B12 or folate", "Autoimmune conditions"],
         ["A repeat CBC with differential", "Vitamin B12 and folate levels", "A peripheral blood smear"],
         "infection", "wbc_low", "wbc_low", ("NEUT_abs", "LYM_abs")),
    ]:
        p = _simple_persistent(c, pid, title, key, status, what, meaning, assoc, helpful,
                               "If this continues, or you get frequent infections or fevers, consider "
                               "discussing these results with a healthcare professional.",
                               extra_keys=extra, sym=sym, cond=cond, med=med, min_single_markers=3)
        if p:
            patterns.append(p)

    for pid, title, key, status, what, meaning, assoc, helpful, sym in [
        ("neutrophilia", "Persistently raised neutrophil count", "NEUT_abs", "HIGH",
         "Your neutrophils (bacteria-fighting white cells) have stayed above the range.",
         "This is most often seen with bacterial infections or inflammation, and also with smoking, stress or "
         "steroid medicines.", ["Bacterial infection or inflammation", "Smoking", "Steroid medicines"],
         ["Inflammation markers (CRP/ESR)", "A repeat CBC when well"], "infection"),
        ("neutropenia", "Persistently low neutrophil count", "NEUT_abs", "LOW",
         "Your neutrophils (bacteria-fighting white cells) have stayed below the range.",
         "This can follow viral infections or occur with some medicines; in some people it is a harmless normal "
         "variant. Very low levels increase infection risk.",
         ["Recent viral infections", "Some medicines", "Low B12/folate", "Benign ethnic neutropenia"],
         ["A repeat CBC with differential", "Vitamin B12 and folate levels"], "infection"),
        ("lymphocytosis", "Persistently raised lymphocyte count", "LYM_abs", "HIGH",
         "Your lymphocytes (virus-fighting white cells) have stayed above the range.",
         "This is common during or after viral infections. If it persists for months, doctors usually look further.",
         ["Viral infections", "Recovery after an infection", "Other causes a doctor can assess"],
         ["A repeat CBC in a few weeks", "A peripheral blood smear if it persists"], "infection"),
        ("lymphopenia", "Persistently low lymphocyte count", "LYM_abs", "LOW",
         "Your lymphocytes (virus-fighting white cells) have stayed below the range.",
         "Low lymphocytes can occur with infections, stress, steroid medicines and some chronic conditions.",
         ["Recent infection", "Steroid medicines", "Stress or intense exercise", "Some chronic conditions"],
         ["A repeat CBC with differential"], "infection"),
    ]:
        p = _simple_persistent(c, pid, title, key, status, what, meaning, assoc, helpful,
                               "If this continues across repeat tests, consider discussing it with a healthcare "
                               "professional.", sym=sym)
        if p:
            patterns.append(p)

    eo = _eosinophil_pattern(c)
    if eo:
        patterns.append(eo)

    # platelets
    for pid, title, status, what, meaning, assoc, helpful, sym in [
        ("thrombocytopenia", "Persistently low platelet count", "LOW",
         "Your platelet count has stayed below the range.",
         "Platelets help blood clot. A persistently low count can be linked to infections, medicines, liver "
         "problems or immune causes, and very low counts increase bleeding risk.",
         ["Recent viral infections (e.g. dengue)", "Some medicines", "Liver problems", "Immune causes"],
         ["A repeat platelet count", "A peripheral blood smear (to rule out clumping in the sample)",
          "Liver function tests"], "bleeding"),
        ("thrombocytosis", "Persistently high platelet count", "HIGH",
         "Your platelet count has stayed above the range.",
         "Platelets often rise for a while after infection, inflammation, surgery or with low iron. A rise that "
         "persists is worth checking.", ["Inflammation or recent infection", "Low iron", "Recent surgery"],
         ["Ferritin / iron studies", "Inflammation markers (CRP/ESR)", "A repeat platelet count"], None),
    ]:
        p = _simple_persistent(c, pid, title, "PLT", status, what, meaning, assoc, helpful,
                               "If this continues, or you notice unusual bruising or bleeding, consider discussing "
                               "it with a healthcare professional.", sym=sym, cond="plt", med="plt")
        if p:
            patterns.append(p)

    # all three cell lines low
    if c.low("HGB") and c.low("WBC") and c.low("PLT"):
        p = Pattern("pancytopenia", "Low counts in all three blood cell types", c, ["HGB", "WBC", "PLT"])
        p.evidence_markers(["HGB", "WBC", "PLT"], "LOW")
        p.add("All three cell lines below range", 35)
        for k in ("HGB", "WBC", "PLT"):
            p.add_persistence(k, "LOW")
        p.what = "Your red cells, white cells and platelets are all below their ranges."
        p.meaning = ("When all three are low together, doctors usually look for a shared cause, such as a "
                     "vitamin deficiency, an infection, a medicine effect or a bone-marrow problem.")
        p.associations = ["Vitamin B12 or folate deficiency", "Some infections or medicines", "Bone-marrow conditions"]
        p.helpful = ["A peripheral blood smear", "Vitamin B12 and folate levels", "Reticulocyte count"]
        p.next = "Please discuss these results with a healthcare professional soon."
        patterns.append(p)

    # other parameters that stay out of range but are not part of a pattern above
    covered = {k for p in patterns for k in p.keys}
    for k, t in c.params.items():
        if k in covered or "persistent_abnormal" not in t.get("types", []):
            continue
        if k not in c.cur:
            continue
        status = t["latestStatus"]
        p = Pattern(f"persistent_{k}", f"{t['name']} persistently {'below' if status == 'LOW' else 'above'} range",
                    c, [k])
        p.evidence_markers([k], status)
        p.add_persistence(k, status)
        p.add("Single marker only - not enough for a condition pattern", -15)
        p.why.append(t["sentence"])
        p.what = f"{t['name']} has been outside the range in several reports, without other related changes."
        p.meaning = ("On its own this does not point to a particular condition, but a value that stays out of "
                     "range is worth mentioning at your next check-up.")
        p.next = "Consider mentioning it to a healthcare professional at your next visit."
        patterns.append(p)

    # information that would help, even with no pattern
    needs = []
    if not c.sex:
        needs.append("Your sex (Settings) - several CBC ranges differ for men and women")
    if not c.patient.get("symptoms"):
        needs.append("Any symptoms you have (for example tiredness, bruising, fever)")
    if not c.patient.get("medications"):
        needs.append("Medicines you take regularly")
    if c.st("HGB") == "UNCERTAIN":
        needs.insert(0, "Your sex is needed to tell whether your hemoglobin is low")

    dicts = sorted((p.to_dict() for p in patterns), key=lambda d: d["score"], reverse=True)
    return {"patterns": dicts, "additionalInformationWouldHelp": needs}
