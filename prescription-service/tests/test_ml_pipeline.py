"""End-to-end check of ml/ (train -> card -> app screening) on SIMULATED data.

    python -m tests.test_ml_pipeline
"""

from __future__ import annotations

import json
import logging
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
logging.disable(logging.INFO)

import numpy as np  # noqa: E402

from app.blood import risk_models  # noqa: E402
from app.blood.features import FEATURES, build_features  # noqa: E402
from ml import labels, train  # noqa: E402
from tests.fake_lab_data import make  # noqa: E402

TMP = Path(tempfile.mkdtemp())
CSV = TMP / "fake.csv"
make().to_csv(CSV, index=False)
CARD = None


def _card():
    global CARD
    if CARD is None:
        import contextlib
        import io

        with contextlib.redirect_stdout(io.StringIO()):
            CARD = train.run("iron_deficiency", [str(CSV)], out_dir=TMP / "models", boot=100)
    return CARD


def test_who_label_uses_crp_adjusted_cutoff():
    import pandas as pd

    df = pd.DataFrame({"ferritin": [10, 40, 40, None], "crp_mg_l": [1, 1, 8, 1], "age": [30, 30, 30, 30]})
    assert labels.make_label(df, "iron_deficiency").tolist()[:3] == [1.0, 0.0, 1.0]
    assert np.isnan(labels.make_label(df, "iron_deficiency").iloc[3])


def test_features_never_impute_healthy_values():
    f = build_features({"HGB": 10.0}, "female", 30)
    assert list(f) == FEATURES and np.isnan(f["MCV"]) and np.isnan(f["mentzer"])


def test_training_uses_time_split_and_saves_card():
    c = _card()
    assert c["split"].startswith("temporal")
    assert set(c["metrics"]["cv"]) >= {"logistic", "random_forest", "lightgbm"}
    m = c["metrics"]["test"]
    assert 0.5 < m["auroc"] <= 1 and m["auroc_ci"][0] <= m["auroc"] <= m["auroc_ci"][1]
    assert 0 <= c["thresholds"]["low"] <= c["thresholds"]["high"] <= 1
    assert (TMP / "models" / "iron_deficiency" / "model.joblib").exists()
    assert json.loads((TMP / "models" / "iron_deficiency" / "card.json").read_text())["target"] == "iron_deficiency"


def test_population_excludes_groups_without_data():
    pop = _card()["population"]["strata"]
    assert "18-50" in pop["female"] and "18-50" not in pop.get("male", [])


def test_app_screening_uses_model_with_zones_and_population_check():
    _card()
    risk_models.MODELS_DIR = TMP / "models"
    risk_models.reload()
    os.environ["MEDIDOCKER_SHOW_EXPERIMENTAL"] = "1"
    low_iron = {"HGB": 10.9, "HCT": 34, "RBC": 4.4, "MCV": 74, "MCH": 24, "MCHC": 31, "RDW": 16.5, "WBC": 7, "PLT": 380}
    healthy = {"HGB": 13.8, "HCT": 41, "RBC": 4.6, "MCV": 91, "MCH": 30, "MCHC": 33.8, "RDW": 12.6, "WBC": 7, "PLT": 260}
    a = risk_models.screen(low_iron, "female", 28)[0]
    b = risk_models.screen(healthy, "female", 28)[0]
    assert a["applicable"] and b["applicable"] and a["probability"] > b["probability"]
    assert a["zone"] in ("likely", "uncertain") and b["zone"] in ("unlikely", "uncertain")
    assert a["sentence"] and a["action"]
    man = risk_models.screen(low_iron, "male", 40)[0]
    assert not man["applicable"] and "validated" in man["reason"]
    few = risk_models.screen({"HGB": 10, "PLT": 300}, "female", 28)[0]
    assert not few["applicable"]
    os.environ.pop("MEDIDOCKER_SHOW_EXPERIMENTAL")


TESTS = [v for k, v in dict(globals()).items() if k.startswith("test_")]

if __name__ == "__main__":
    ok = 0
    for t in TESTS:
        try:
            t()
            print(f"PASS  {t.__name__}")
            ok += 1
        except AssertionError as e:
            import traceback
            traceback.print_exc()
            print(f"FAIL  {t.__name__}: {e}")
    print(f"\n{ok}/{len(TESTS)} passed")
    sys.exit(0 if ok == len(TESTS) else 1)
