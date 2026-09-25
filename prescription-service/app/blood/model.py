"""ML model for blood-disease classification from CBC values.

Training data (in priority order):
  1. app/blood/data/diagnosed_cbc_data_v4.csv  - the public Kaggle
     "Anemia Types Classification" dataset (ehababoelnaga/anemia-types-classification).
     Download it and drop it in that folder, then run:  python -m app.blood.train
  2. Otherwise, synthetic CBC profiles generated from clinical reference
     distributions (so the module works out of the box). Replace with real data
     before relying on the ML probabilities.

Usage:
    from app.blood.model import get_model
    model = get_model()          # loads cached .pkl, trains once if missing
    model.predict_proba_dict({...canonical values...})
"""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path

import numpy as np

logger = logging.getLogger(__name__)

BLOOD_DIR = Path(__file__).resolve().parent
DATA_DIR = BLOOD_DIR / "data"
MODEL_PATH = DATA_DIR / "blood_model.pkl"
META_PATH = DATA_DIR / "blood_model_meta.json"
REAL_DATASET = DATA_DIR / "diagnosed_cbc_data_v4.csv"

# Feature order (names match the Kaggle dataset columns)
FEATURES = ["WBC", "LYMp", "NEUTp", "RBC", "HGB", "HCT", "MCV", "MCH", "MCHC", "PLT"]

CLASSES = [
    "Healthy",
    "Iron deficiency anemia",
    "Other microcytic anemia",
    "Normocytic normochromic anemia",
    "Normocytic hypochromic anemia",
    "Macrocytic anemia",
    "Thrombocytopenia",
    "Leukemia",
    "Leukemia with thrombocytopenia",
]

# ML class -> rule-engine finding id (for combining both sources)
CLASS_TO_FINDING = {
    "Iron deficiency anemia": "iron_deficiency_anemia",
    "Other microcytic anemia": "thalassemia_trait",
    "Normocytic normochromic anemia": "normocytic_anemia",
    "Normocytic hypochromic anemia": "normocytic_anemia",
    "Macrocytic anemia": "macrocytic_anemia",
    "Thrombocytopenia": "thrombocytopenia",
    "Leukemia": "possible_leukemia",
    "Leukemia with thrombocytopenia": "possible_leukemia",
}


# ─── Synthetic data ────────────────────────────────────────────────────────

def _synthetic_dataset(n_per_class: int = 700, seed: int = 42):
    """Generate CBC profiles per class from clinically plausible distributions."""
    rng = np.random.default_rng(seed)

    def N(mu, sd, n, lo=None, hi=None):
        x = rng.normal(mu, sd, n)
        return np.clip(x, lo if lo is not None else -np.inf, hi if hi is not None else np.inf)

    rows, labels = [], []
    for cls in CLASSES:
        n = n_per_class
        female = rng.random(n) < 0.5
        hgb_normal = np.where(female, N(13.5, 0.9, n), N(15.0, 1.0, n))
        p = {
            "WBC": N(7.0, 1.6, n, 4.2, 10.8),
            "LYMp": N(32, 7, n, 20, 45),
            "RBC": np.where(female, N(4.6, 0.3, n), N(5.1, 0.35, n)),
            "HGB": hgb_normal,
            "MCV": N(89, 4.5, n, 81, 99),
            "MCHC": N(33.8, 0.9, n, 32.2, 35.8),
            "PLT": N(260, 55, n, 155, 440),
        }

        if cls == "Iron deficiency anemia":
            p["HGB"] = N(9.3, 1.4, n, 5, 11.9)
            p["MCV"] = N(69, 5.5, n, 52, 79)
            p["MCHC"] = N(30.2, 1.3, n, 26, 32.5)
            p["RBC"] = N(3.9, 0.4, n, 2.8, 4.8)
            p["PLT"] = N(360, 90, n, 150, 700)  # reactive thrombocytosis common
        elif cls == "Other microcytic anemia":  # thalassaemia trait-like
            p["HGB"] = N(10.8, 0.9, n, 8, 12.4)
            p["MCV"] = N(65, 4, n, 55, 76)
            p["MCHC"] = N(31.8, 1.0, n, 29, 34)
            p["RBC"] = N(5.5, 0.45, n, 4.6, 6.8)  # high RBC, Mentzer < 13
        elif cls == "Normocytic normochromic anemia":
            p["HGB"] = N(9.8, 1.3, n, 6, 11.9)
            p["MCV"] = N(88, 5, n, 80.5, 99)
            p["MCHC"] = N(33.5, 0.9, n, 32.2, 35.5)
            p["RBC"] = N(3.4, 0.4, n, 2.3, 4.2)
        elif cls == "Normocytic hypochromic anemia":
            p["HGB"] = N(10.0, 1.2, n, 6.5, 11.9)
            p["MCV"] = N(84, 3.5, n, 80.2, 95)
            p["MCHC"] = N(30.4, 0.9, n, 27.5, 31.9)
            p["RBC"] = N(3.9, 0.35, n, 3.0, 4.6)
        elif cls == "Macrocytic anemia":
            p["HGB"] = N(9.5, 1.5, n, 5, 11.9)
            p["MCV"] = N(110, 7, n, 101, 130)
            p["MCHC"] = N(34, 1.0, n, 32, 36)
            p["RBC"] = N(2.8, 0.4, n, 1.6, 3.8)
            p["WBC"] = N(5.5, 1.5, n, 2.5, 9)
            p["PLT"] = N(190, 60, n, 60, 350)
        elif cls == "Thrombocytopenia":
            p["PLT"] = np.clip(rng.lognormal(np.log(70), 0.55, n), 5, 145)
        elif cls in ("Leukemia", "Leukemia with thrombocytopenia"):
            p["WBC"] = np.clip(rng.lognormal(np.log(45), 0.7, n), 13, 300)
            p["LYMp"] = N(60, 18, n, 5, 95)
            p["HGB"] = N(9.8, 1.9, n, 5, 13.5)
            p["RBC"] = N(3.4, 0.6, n, 2.0, 4.8)
            p["PLT"] = (np.clip(rng.lognormal(np.log(55), 0.6, n), 5, 145)
                        if cls.endswith("thrombocytopenia") else N(230, 70, n, 155, 450))

        p["NEUTp"] = np.clip(100 - p["LYMp"] - N(9, 3, n, 3, 18), 2, 95)
        # Consistent indices: HCT = MCV * RBC / 10 ; MCH = MCHC * MCV / 100
        p["HCT"] = p["MCV"] * p["RBC"] / 10
        p["MCH"] = p["MCHC"] * p["MCV"] / 100
        # Tie RBC to HGB so the numbers are internally consistent
        p["RBC"] = p["HGB"] / p["MCH"] * 10
        p["HCT"] = p["MCV"] * p["RBC"] / 10

        X = np.column_stack([p[f] for f in FEATURES])
        rows.append(X)
        labels += [cls] * n

    X = np.vstack(rows)
    y = np.array(labels)

    # Real reports often miss some values - teach the model to cope with gaps
    mask = rng.random(X.shape) < 0.08
    for j, f in enumerate(FEATURES):
        if f in ("HGB", "WBC", "PLT"):
            mask[:, j] = rng.random(len(X)) < 0.02
    X[mask] = np.nan
    return X, y


def _load_real_dataset():
    import pandas as pd

    df = pd.read_csv(REAL_DATASET)
    df.columns = [c.strip() for c in df.columns]
    missing = [f for f in FEATURES + ["Diagnosis"] if f not in df.columns]
    if missing:
        raise ValueError(f"Dataset is missing columns: {missing}")
    df = df[FEATURES + ["Diagnosis"]].dropna(subset=["Diagnosis"])
    df["Diagnosis"] = df["Diagnosis"].str.strip()
    # Drop physiologically impossible rows (known data-entry errors in the public file)
    df = df[(df["HGB"] > 2) & (df["HGB"] < 25) & (df["MCV"] > 40) & (df["MCV"] < 150)]
    return df[FEATURES].to_numpy(dtype=float), df["Diagnosis"].to_numpy()


# ─── Training ──────────────────────────────────────────────────────────────

def train(save: bool = True) -> dict:
    import joblib
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import classification_report
    from sklearn.model_selection import train_test_split

    if REAL_DATASET.exists():
        X, y = _load_real_dataset()
        source = "kaggle:anemia-types-classification"
    else:
        X, y = _synthetic_dataset()
        source = "synthetic"
    logger.info("Training blood model on %s data (%d rows)", source, len(y))

    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
    clf = RandomForestClassifier(
        n_estimators=300, min_samples_leaf=2, class_weight="balanced", random_state=42, n_jobs=-1
    )
    clf.fit(X_tr, y_tr)  # scikit-learn >= 1.4 handles NaN (missing values) natively
    acc = float(clf.score(X_te, y_te))
    report = classification_report(y_te, clf.predict(X_te), zero_division=0)

    # Refit on everything for the saved model
    clf.fit(X, y)
    meta = {"source": source, "rows": int(len(y)), "test_accuracy": round(acc, 4),
            "features": FEATURES, "classes": [str(c) for c in clf.classes_]}
    if save:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(clf, MODEL_PATH)
        META_PATH.write_text(json.dumps(meta, indent=2))
    meta["report"] = report
    return meta


# ─── Inference ─────────────────────────────────────────────────────────────

class BloodModel:
    def __init__(self, clf, meta: dict):
        self.clf = clf
        self.meta = meta

    def predict_proba_dict(self, values: dict[str, float]) -> dict[str, float]:
        x = np.array([[values.get(f, np.nan) for f in FEATURES]], dtype=float)
        probs = self.clf.predict_proba(x)[0]
        return {str(c): float(p) for c, p in zip(self.clf.classes_, probs)}


_model: BloodModel | None = None
_lock = threading.Lock()


def get_model() -> BloodModel | None:
    """Load the cached model (training it once if needed). Returns None on failure."""
    global _model
    if _model is not None:
        return _model
    with _lock:
        if _model is not None:
            return _model
        try:
            import joblib

            if not MODEL_PATH.exists():
                train(save=True)
            clf = joblib.load(MODEL_PATH)
            meta = json.loads(META_PATH.read_text()) if META_PATH.exists() else {}
            _model = BloodModel(clf, meta)
        except Exception:  # noqa: BLE001 - rules still work without the model
            logger.exception("Blood ML model unavailable; using rules only")
            return None
    return _model
