"""The ONE table format every data source is converted into before training.

One row = one CBC sample of one person, plus the confirmatory tests taken close to it.
Units are the canonical units of app/blood/units.py.
"""

from app.blood.features import CBC_KEYS

ID_COLS = ["source", "patient_id", "sample_id", "period"]     # period = year/cycle used for the time split
DEMO_COLS = ["sex", "age", "pregnant"]                         # sex: "male"/"female"; pregnant: 1/0/NaN
CONFIRM_COLS = ["ferritin", "crp_mg_l", "b12", "folate"]  # ng/mL, mg/L, pg/mL, ng/mL
COLUMNS = ID_COLS + DEMO_COLS + CBC_KEYS + CONFIRM_COLS


def to_schema(df):
    """Add any missing columns as NaN and order them."""
    import numpy as np

    for c in COLUMNS:
        if c not in df.columns:
            df[c] = np.nan
    return df[COLUMNS]
