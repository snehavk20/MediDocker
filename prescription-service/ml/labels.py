"""Target definitions. A label ALWAYS comes from a confirmatory lab test, never from a
diagnosis typed by someone - that is what makes the accuracy numbers meaningful.

iron_deficiency (WHO 2020 ferritin guideline):
    ferritin < 15 ng/mL (age >= 5) or < 12 ng/mL (age < 5)
    if inflammation (CRP > 5 mg/L) ferritin is falsely raised, so the cut-off becomes
    < 70 ng/mL (age >= 5) or < 30 ng/mL (age < 5)
    --ferritin-cutoff 30 switches to the stricter clinical cut-off used by many labs.

b12_deficiency:    B12 < 200 pg/mL                         (NHANES 2011-14)
folate_deficiency: serum folate < 3 ng/mL (WHO, 6.8 nmol/L) (NHANES 2011-14)
"""

from __future__ import annotations

import numpy as np
import pandas as pd

TARGETS = {
    "iron_deficiency": {
        "title": "Low iron stores (iron deficiency)",
        "needs": ["ferritin"],
        "confirmTest": "Serum ferritin",
    },
    "b12_deficiency": {
        "title": "Low vitamin B12",
        "needs": ["b12"],
        "confirmTest": "Vitamin B12 level",
    },
    "folate_deficiency": {
        "title": "Low folate",
        "needs": ["folate"],
        "confirmTest": "Serum folate level",
    },
}


def make_label(df: pd.DataFrame, target: str, ferritin_cutoff: float | None = None) -> pd.Series:
    """Returns 1 / 0 / NaN (NaN = confirmatory test not available -> row not used)."""
    if target == "iron_deficiency":
        fer = df["ferritin"]
        inflamed = df["crp_mg_l"].fillna(0) > 5
        child = df["age"] < 5
        if ferritin_cutoff:
            cut = np.where(inflamed, max(70.0, ferritin_cutoff), ferritin_cutoff)
        else:
            cut = np.where(child, np.where(inflamed, 30.0, 12.0), np.where(inflamed, 70.0, 15.0))
        lab = (fer < cut).astype(float)
        return lab.where(fer.notna())
    if target == "b12_deficiency":
        return (df["b12"] < 200).astype(float).where(df["b12"].notna())
    if target == "folate_deficiency":
        return (df["folate"] < 3).astype(float).where(df["folate"].notna())
    raise ValueError(f"Unknown target {target}")


def label_description(target: str, ferritin_cutoff: float | None = None) -> str:
    if target == "iron_deficiency":
        if ferritin_cutoff:
            return f"Ferritin < {ferritin_cutoff:g} ng/mL (< 70 if CRP > 5 mg/L)"
        return "WHO 2020: ferritin < 15 ng/mL (< 12 under age 5); < 70 (< 30 under 5) if CRP > 5 mg/L"
    return {"b12_deficiency": "Vitamin B12 < 200 pg/mL",
            "folate_deficiency": "Serum folate < 3 ng/mL (WHO)"}[target]
