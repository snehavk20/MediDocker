"""Early-screening models (trained by ml/train.py on real lab-confirmed data).

Each model answers ONE narrow question that a confirmatory test can check, e.g.
"Are this person's iron stores likely low?" (checked by serum ferritin).

The answer has three zones instead of a bare percentage:
    likely     - probability above the high-specificity threshold   -> "ask for <test>"
    unlikely   - probability below the high-sensitivity threshold
    uncertain  - in between: the model says "I can't tell" instead of guessing
Accuracy is reported on the cases the model decides, together with how often it
decides (coverage). That is how a screening model honestly reaches 90 %+.

A model is shown to users only if its card says status == "validated" (it passed the
gates in ml/train.py on an untouched test set) and the person is inside the population
it was trained on (age / sex / pregnancy). Set MEDIDOCKER_SHOW_EXPERIMENTAL=1 to see
experimental models during development.
"""

from __future__ import annotations

import json
import logging
import math
import os
import threading
from pathlib import Path

import numpy as np

from app.blood.features import FEATURES, build_features

logger = logging.getLogger(__name__)

MODELS_DIR = Path(__file__).resolve().parent / "data" / "models"
MIN_CBC_VALUES = 6

PLAIN = {
    "HGB": "hemoglobin", "HCT": "hematocrit", "RBC": "red cell count", "MCV": "red cell size (MCV)",
    "MCH": "hemoglobin per cell (MCH)", "MCHC": "MCHC", "RDW": "red cell size variation (RDW)",
    "WBC": "white cell count", "PLT": "platelet count", "MPV": "platelet size", "NEUTp": "neutrophil %",
    "LYMp": "lymphocyte %", "MONOp": "monocyte %", "EOSp": "eosinophil %", "BASOp": "basophil %",
    "NEUT_abs": "neutrophil count", "LYM_abs": "lymphocyte count", "age": "age", "female": "sex",
    "pregnant": "pregnancy", "mentzer": "Mentzer index (MCV/RBC)", "rdwi": "RDW index",
    "green_king": "Green-King index", "england_fraser": "England-Fraser index",
    "srivastava": "MCH/RBC index", "nlr": "neutrophil/lymphocyte ratio", "plr": "platelet/lymphocyte ratio",
}

TEXT = {
    "iron_deficiency": {
        "likely": "Your blood count looks like the pattern seen when the body's iron stores are low - "
                  "often before hemoglobin drops much.",
        "unlikely": "Your blood count does not look like the low-iron pattern.",
        "uncertain": "Your blood count alone can't tell whether your iron stores are low.",
        "action": {"likely": "Ask your doctor for a serum ferritin test.",
                   "uncertain": "If you feel tired or have heavy periods, a ferritin test will give a clear answer.",
                   "unlikely": "No extra test needed for iron right now."},
    },
    "b12_deficiency": {
        "likely": "Your blood count looks like the pattern seen when vitamin B12 is low.",
        "unlikely": "Your blood count does not look like the low-B12 pattern.",
        "uncertain": "Your blood count alone can't tell whether your vitamin B12 is low.",
        "action": {"likely": "Ask your doctor for a vitamin B12 test.",
                   "uncertain": "If you are vegetarian, take metformin or antacids, or have tingling in hands/feet, "
                                "a B12 test will give a clear answer.",
                   "unlikely": "No extra test needed for B12 right now."},
    },
    "folate_deficiency": {
        "likely": "Your blood count looks like the pattern seen when folate (vitamin B9) is low.",
        "unlikely": "Your blood count does not look like the low-folate pattern.",
        "uncertain": "Your blood count alone can't tell whether your folate is low.",
        "action": {"likely": "Ask your doctor for a folate test.",
                   "uncertain": "A folate test will give a clear answer if you are concerned.",
                   "unlikely": "No extra test needed for folate right now."},
    },
}


# ─── model wrapper (pickled by ml/train.py, loaded here) ─────────────────

class CalibratedModel:
    """Base classifier + probability calibrator fitted on a separate calibration set."""

    def __init__(self, base, calibrator, kind: str, base_name: str):
        self.base, self.calibrator, self.kind, self.base_name = base, calibrator, kind, base_name

    def raw_proba(self, X) -> np.ndarray:
        return self.base.predict_proba(X)[:, 1]

    def predict_proba(self, X) -> np.ndarray:
        p = self.raw_proba(X)
        if self.kind == "isotonic":
            q = self.calibrator.predict(p)
        else:  # sigmoid (Platt) on logit
            z = np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
            q = self.calibrator.predict_proba(z.reshape(-1, 1))[:, 1]
        return np.clip(q, 0.0, 1.0)

    def contributions(self, X) -> np.ndarray | None:
        """Per-feature contribution (SHAP values for LightGBM, coef*x for logistic)."""
        try:
            if self.base_name == "lightgbm":
                c = self.base.predict(X, pred_contrib=True)
                return np.asarray(c)[:, :-1]
            if self.base_name == "logistic":
                pre = self.base[:-1].transform(X)
                return pre[:, : len(FEATURES)] * self.base[-1].coef_[0][: len(FEATURES)]
        except Exception:  # noqa: BLE001
            logger.debug("contributions unavailable", exc_info=True)
        return None


# ─── loading ─────────────────────────────────────────────────────────────

_lock = threading.Lock()
_cache: dict | None = None


def _load() -> dict:
    global _cache
    if _cache is not None:
        return _cache
    with _lock:
        if _cache is not None:
            return _cache
        found = {}
        if MODELS_DIR.exists():
            for card_path in sorted(MODELS_DIR.glob("*/card.json")):
                try:
                    import joblib

                    card = json.loads(card_path.read_text(encoding="utf-8"))
                    model = joblib.load(card_path.parent / "model.joblib")
                    found[card["target"]] = {"card": card, "model": model}
                except Exception:  # noqa: BLE001
                    logger.exception("Could not load screening model %s", card_path.parent.name)
        _cache = found
    return _cache


def reload() -> None:
    global _cache
    _cache = None


def available_models() -> list[dict]:
    return [m["card"] for m in _load().values()]


# ─── inference ───────────────────────────────────────────────────────────

AGE_BANDS = [(0, 5), (5, 12), (12, 18), (18, 50), (50, 65), (65, 120)]


def age_band(age: float) -> str:
    for lo, hi in AGE_BANDS:
        if lo <= age < hi:
            return f"{lo}-{hi}"
    return f"{AGE_BANDS[-1][0]}-{AGE_BANDS[-1][1]}"


def _in_population(card: dict, sex, age, pregnant) -> str | None:
    """The model is only used for (sex, age band) groups it had enough labelled data for."""
    pop = card.get("population", {})
    strata = pop.get("strata", {})          # {"female": ["12-18", "18-50"], "male": ["0-5"]}
    if sex is None:
        return "Your sex is needed for this check (add it in Settings)."
    if age is None:
        return "Your age is needed for this check (add it in Settings)."
    if age_band(age) not in strata.get(sex, []):
        groups = "; ".join(f"{s} {', '.join(b)}" for s, b in strata.items())
        return f"This check has only been validated for: {groups} (years)."
    if pregnant and not pop.get("includesPregnancy", False):
        return "This check was not validated during pregnancy."
    return None


def _top_factors(model: CalibratedModel, x: np.ndarray, row: dict, n: int = 3) -> list[dict]:
    c = model.contributions(x)
    if c is None:
        return []
    c = c[0]
    order = np.argsort(-np.abs(c))
    out = []
    for j in order:
        f = FEATURES[j]
        if len(out) >= n or abs(c[j]) < 1e-3:
            break
        if f in ("female", "pregnant", "age") or row.get(f) is None or (isinstance(row[f], float) and math.isnan(row[f])):
            continue
        out.append({"feature": f, "name": PLAIN.get(f, f), "value": round(float(row[f]), 2),
                    "direction": "raises" if c[j] > 0 else "lowers"})
    return out


def screen(values: dict, sex: str | None, age: float | None, pregnant: bool | None = None) -> list[dict]:
    """values: canonical CBC values from structured results (verified values only)."""
    show_experimental = os.environ.get("MEDIDOCKER_SHOW_EXPERIMENTAL") == "1"
    out = []
    for target, m in _load().items():
        card, model = m["card"], m["model"]
        meta = TEXT.get(target, {})
        item = {"id": target, "title": card.get("title", target), "confirmTest": card.get("confirmTest"),
                "status": card.get("status"), "applicable": False, "reason": None,
                "model": {"name": card.get("modelName"), "trainedOn": card.get("trainedOnText"),
                          "testedOn": card.get("testedOnText"), "metrics": card.get("headlineMetrics", {})}}
        if card.get("status") != "validated" and not show_experimental:
            continue
        why_not = _in_population(card, sex, age, pregnant)
        n_cbc = sum(1 for k in ("HGB", "HCT", "RBC", "MCV", "MCH", "MCHC", "RDW", "WBC", "PLT") if values.get(k) is not None)
        if why_not is None and n_cbc < MIN_CBC_VALUES:
            why_not = f"At least {MIN_CBC_VALUES} red-cell / count values are needed; the report has {n_cbc}."
        if why_not:
            item["reason"] = why_not
            out.append(item)
            continue
        row = build_features(values, sex, age, pregnant)
        x = np.array([[row[f] for f in FEATURES]], dtype=float)
        p = float(model.predict_proba(x)[0])
        th = card["thresholds"]
        zone = "likely" if p >= th["high"] else "unlikely" if p < th["low"] else "uncertain"
        item.update(applicable=True, probability=round(p, 3), zone=zone,
                    sentence=meta.get(zone, ""), action=meta.get("action", {}).get(zone, ""),
                    topFactors=_top_factors(model, x, row))
        out.append(item)
    return out
