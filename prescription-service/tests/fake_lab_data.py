"""SIMULATED data in ml/schema.py format - ONLY for testing that the pipeline code runs.

Never train a real model on this: its numbers are made up, so any accuracy it gives
is meaningless. Real models are trained on NHANES / MIMIC / partner data (ml/README.md).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ml.schema import to_schema


def make(n: int = 4000, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    female = rng.random(n) < 0.8
    age = np.where(female, rng.uniform(12, 49, n), rng.uniform(1, 5, n)).round()
    log_fer = rng.normal(3.4, 0.9, n)                  # ferritin ~ 30 ng/mL median
    fer = np.exp(log_fer)
    iron = np.clip((np.log(40) - log_fer) / 1.5, 0, 1.5)   # how depleted iron stores are
    crp = np.exp(rng.normal(0.3, 1.0, n))
    hgb = np.where(female, 13.3, 12.4) - 1.6 * iron + rng.normal(0, 0.8, n)
    mcv = 89 - 9 * iron + rng.normal(0, 4, n)
    mchc = 33.8 - 1.2 * iron + rng.normal(0, 0.8, n)
    rdw = 12.8 + 2.2 * iron + rng.normal(0, 0.8, n)
    mch = mchc * mcv / 100
    rbc = hgb / mch * 10
    df = pd.DataFrame({
        "source": "fake", "patient_id": [f"p{i}" for i in range(n)], "sample_id": [f"s{i}" for i in range(n)],
        "period": rng.choice([2015, 2017, 2021], n, p=[0.35, 0.35, 0.3]),
        "sex": np.where(female, "female", "male"), "age": age,
        "pregnant": np.where(female & (age > 19), (rng.random(n) < 0.05).astype(float), np.nan),
        "HGB": hgb, "HCT": rbc * mcv / 10, "RBC": rbc, "MCV": mcv, "MCH": mch, "MCHC": mchc, "RDW": rdw,
        "WBC": rng.lognormal(np.log(7), 0.25, n), "PLT": rng.normal(270, 60, n) + 40 * iron,
        "MPV": rng.normal(9, 1, n), "NEUTp": rng.normal(58, 8, n), "LYMp": rng.normal(32, 7, n),
        "MONOp": rng.normal(7, 2, n), "EOSp": rng.lognormal(np.log(2.5), 0.5, n), "BASOp": rng.normal(0.6, 0.2, n),
        "ferritin": fer, "crp_mg_l": crp,
    })
    df["NEUT_abs"] = df["WBC"] * df["NEUTp"] / 100
    df["LYM_abs"] = df["WBC"] * df["LYMp"] / 100
    hide = rng.random(n) < 0.05
    df.loc[hide, "RDW"] = np.nan                       # some reports have no RDW
    return to_schema(df)
