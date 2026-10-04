"""Model features from one CBC - shared by TRAINING (ml/) and the APP (risk_models.py).

Keeping one feature builder for both is what stops "it worked in training but not in
the app" bugs: the model always sees exactly the same columns, units and formulas.

All CBC values are in the canonical units of app/blood/units.py
(HGB g/dL, PLT/WBC 10^9/L, RBC 10^12/L, MCV fL, MCH pg, MCHC g/dL, RDW %).
Missing values stay NaN - gradient-boosted trees handle them natively. They are
NEVER filled with "healthy" values, because that silently pulls a result to normal.
"""

from __future__ import annotations

import math

CBC_KEYS = ["HGB", "HCT", "RBC", "MCV", "MCH", "MCHC", "RDW", "WBC", "PLT", "MPV",
            "NEUTp", "LYMp", "MONOp", "EOSp", "BASOp", "NEUT_abs", "LYM_abs"]
DEMOGRAPHIC = ["age", "female", "pregnant"]
# Published red-cell indices (iron deficiency vs thalassemia trait and others)
DERIVED = ["mentzer", "rdwi", "green_king", "england_fraser", "srivastava", "nlr", "plr"]
FEATURES = CBC_KEYS + DEMOGRAPHIC + DERIVED

NAN = float("nan")


def _f(v) -> float:
    try:
        x = float(v)
        return x if math.isfinite(x) else NAN
    except (TypeError, ValueError):
        return NAN


def _div(a: float, b: float) -> float:
    return a / b if (b == b and a == a and b not in (0.0,)) else NAN


def build_features(values: dict, sex: str | None = None, age=None, pregnant=None) -> dict[str, float]:
    """values: {canonical key: number}. Returns {feature: float or NaN} in FEATURES order."""
    v = {k: _f(values.get(k)) for k in CBC_KEYS}
    out = dict(v)
    out["age"] = _f(age)
    out["female"] = 1.0 if sex == "female" else 0.0 if sex == "male" else NAN
    out["pregnant"] = 1.0 if pregnant is True else 0.0 if pregnant is False else NAN

    hgb, rbc, mcv, mch, rdw = v["HGB"], v["RBC"], v["MCV"], v["MCH"], v["RDW"]
    out["mentzer"] = _div(mcv, rbc)                                   # < 13 suggests thal trait
    out["rdwi"] = _div(mcv * rdw, rbc)                                # RDW index
    out["green_king"] = _div(mcv * mcv * rdw, hgb * 100)              # Green & King
    out["england_fraser"] = (mcv - rbc - 5 * hgb - 3.4) if all(x == x for x in (mcv, rbc, hgb)) else NAN
    out["srivastava"] = _div(mch, rbc)
    neut = v["NEUT_abs"] if v["NEUT_abs"] == v["NEUT_abs"] else _div(v["WBC"] * v["NEUTp"], 100.0)
    lym = v["LYM_abs"] if v["LYM_abs"] == v["LYM_abs"] else _div(v["WBC"] * v["LYMp"], 100.0)
    out["nlr"] = _div(neut, lym)
    out["plr"] = _div(v["PLT"], lym)
    return {k: out[k] for k in FEATURES}


def feature_frame(rows):
    """List of feature dicts (or a DataFrame of raw columns) -> DataFrame in FEATURES order."""
    import pandas as pd

    if hasattr(rows, "to_dict"):
        rows = [build_features(r, r.get("sex"), r.get("age"), _preg(r.get("pregnant")))
                for r in rows.to_dict("records")]
    return pd.DataFrame(rows, columns=FEATURES).astype(float)


def _preg(p):
    if p is None or p != p:
        return None
    return bool(p)
