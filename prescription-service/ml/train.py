"""Train -> calibrate -> test -> save one screening model.

    python -m ml.train                      # trains all targets (low iron, low B12, low folate)
    python -m ml.train --target iron_deficiency --tune 40   # optional: tune LightGBM with Optuna

Steps (each is printed while it runs):
 1. load every ml/data/processed/*.csv (or --data files) - all already in ml/schema.py format
 2. clean: impossible values -> missing (same limits the app uses)
 3. label from the confirmatory test (ml/labels.py)
 4. split BY PATIENT and BY TIME: newest period (or --test-source) = untouched TEST set;
    the rest -> TRAIN (80 %) + CALIBRATION (20 %)
 5. compare models with 5-fold patient-grouped cross-validation on TRAIN:
    logistic regression (baseline), Random Forest, LightGBM
 6. fit the best one, calibrate its probabilities on CALIBRATION, choose the
    "likely" (>= 90 % right) and "unlikely" (>= 97 % right) thresholds
 7. evaluate ONCE on TEST with 95 % bootstrap confidence intervals + subgroups
 8. pass the quality gates -> status "validated", otherwise "experimental"
 9. save app/blood/data/models/<target>/{model.joblib, card.json} and ml/reports/<target>.md
"""

from __future__ import annotations

import argparse
import json
import warnings
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit, StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from app.blood.features import CBC_KEYS, FEATURES, feature_frame
from app.blood.risk_models import AGE_BANDS, CalibratedModel, age_band
from app.blood.structured import PLAUSIBLE
from ml.labels import TARGETS, label_description, make_label

warnings.filterwarnings("ignore", category=UserWarning)
ROOT = Path(__file__).resolve().parent
PROCESSED = ROOT / "data" / "processed"
MODELS = ROOT.parent / "app" / "blood" / "data" / "models"
REPORTS = ROOT / "reports"
SEED = 42

# A model is shown to users only if, on the untouched test set:
#  - when it says "likely", it is right >= 90 % of the time (precision, with >= 30 such people)
#  - when it says "unlikely", it is right >= 95 % of the time
#  - it separates the groups reasonably overall (AUROC CI lower bound >= 0.80)
#  - its probabilities are honest (calibration slope 0.8-1.25)
# How many people get a clear answer (coverage) is REPORTED, not gated: a CBC alone cannot
# answer everyone, and the app says "can't tell - get the test" for the rest.
GATES = {"ppv_likely": 0.90, "min_likely": 30, "npv_unlikely": 0.95, "auroc_ci_low": 0.80,
         "calibration_slope": (0.80, 1.25)}
PPV_TARGET, NPV_TARGET = 0.90, 0.97   # thresholds are chosen on the CALIBRATION set to hit these
MIN_STRATUM = 50     # labelled rows needed before a (sex, age band) group is "in population"
MIN_STRATUM_POS = 15  # ... and at least this many positives in that group


def log(msg: str) -> None:
    print(msg, flush=True)


# ─── 1-3 data ────────────────────────────────────────────────────────────

def load(files: list[str] | None) -> pd.DataFrame:
    paths = [Path(f) for f in files] if files else sorted(PROCESSED.glob("*.csv"))
    if not paths:
        raise SystemExit("No data in ml/data/processed/. Run `python -m ml.nhanes all` first (see ml/README.md).")
    df = pd.concat([pd.read_csv(p, low_memory=False) for p in paths], ignore_index=True)
    log(f"1. Loaded {len(df):,} CBC rows from {', '.join(p.name for p in paths)}")
    return df


def clean(df: pd.DataFrame) -> pd.DataFrame:
    n = 0
    for k in CBC_KEYS:
        if k in PLAUSIBLE and k in df:
            lo, hi = PLAUSIBLE[k]
            bad = df[k].notna() & ~df[k].between(lo, hi)
            n += int(bad.sum())
            df.loc[bad, k] = np.nan
    df = df[df["HGB"].notna() & df["sex"].isin(["male", "female"]) & df["age"].notna()].copy()
    log(f"2. Cleaned: {n} impossible values set to missing; {len(df):,} rows with Hb, sex and age")
    return df


# ─── 4 split ─────────────────────────────────────────────────────────────

def split(df: pd.DataFrame, test_source: str | None, test_period: float | None):
    how = ""
    if test_source:
        test = df[df["source"] == test_source]
        pool = df[df["source"] != test_source]
        how = f"external: test = {test_source}"
    else:
        cut = test_period if test_period is not None else df["period"].max()
        test, pool = df[df["period"] >= cut], df[df["period"] < cut]
        how = f"temporal: test = period >= {cut:g}"
    ok = len(pool) >= 300 and len(test) >= 200 and test["y"].sum() >= 30 and pool["y"].nunique() == 2
    if not ok:
        gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=SEED)
        tr, te = next(gss.split(df, groups=df["patient_id"]))
        pool, test = df.iloc[tr], df.iloc[te]
        how = "random patient split (not enough data for a time/external split - collect more!)"
    pool = pool[~pool["patient_id"].isin(set(test["patient_id"]))]
    test = test.sample(frac=1, random_state=SEED).drop_duplicates("patient_id")   # one CBC per person
    gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=SEED)
    tr, ca = next(gss.split(pool, groups=pool["patient_id"]))
    train, cal = pool.iloc[tr], pool.iloc[ca]
    log(f"4. Split ({how}): train {len(train):,} | calibration {len(cal):,} | test {len(test):,} people")
    return train, cal, test, how


# ─── 5 models ────────────────────────────────────────────────────────────

def candidates(tune: int, X, y, groups) -> dict:
    c = {
        "logistic": lambda: make_pipeline(
            SimpleImputer(strategy="median", add_indicator=True, keep_empty_features=True),
            StandardScaler(), LogisticRegression(C=0.5, max_iter=3000)),
        "random_forest": lambda: make_pipeline(          # the algorithm MediDocker used before
            SimpleImputer(strategy="median", add_indicator=True, keep_empty_features=True),
            RandomForestClassifier(n_estimators=400, min_samples_leaf=5, n_jobs=-1, random_state=SEED)),
    }
    try:
        import lightgbm as lgb  # noqa: F401

        params = dict(n_estimators=500, learning_rate=0.03, num_leaves=15, min_child_samples=30,
                      subsample=0.8, subsample_freq=1, colsample_bytree=0.8, reg_lambda=1.0)
        if tune:
            params.update(_optuna(X, y, groups, tune))
        c["lightgbm"] = lambda: lgb.LGBMClassifier(**params, random_state=SEED, verbose=-1)
    except ImportError:
        log("   (lightgbm not installed - skipping; pip install lightgbm)")
    return c


def _optuna(X, y, groups, trials: int) -> dict:
    try:
        import lightgbm as lgb
        import optuna
    except ImportError:
        log("   (optuna not installed - using default LightGBM settings)")
        return {}
    optuna.logging.set_verbosity(optuna.logging.WARNING)

    def objective(t):
        p = dict(n_estimators=t.suggest_int("n_estimators", 200, 1200, step=100),
                 learning_rate=t.suggest_float("learning_rate", 0.01, 0.1, log=True),
                 num_leaves=t.suggest_int("num_leaves", 7, 63),
                 min_child_samples=t.suggest_int("min_child_samples", 10, 100),
                 subsample=t.suggest_float("subsample", 0.6, 1.0), subsample_freq=1,
                 colsample_bytree=t.suggest_float("colsample_bytree", 0.5, 1.0),
                 reg_lambda=t.suggest_float("reg_lambda", 1e-3, 10, log=True))
        return cv_auc(lambda: lgb.LGBMClassifier(**p, random_state=SEED, verbose=-1), X, y, groups, folds=3)

    study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=SEED))
    study.optimize(objective, n_trials=trials)
    log(f"   Optuna best CV AUROC {study.best_value:.3f}")
    return {**study.best_params, "subsample_freq": 1}


def cv_auc(make, X, y, groups, folds: int = 5) -> float:
    aucs = []
    for tr, va in StratifiedGroupKFold(folds, shuffle=True, random_state=SEED).split(X, y, groups):
        m = make()
        m.fit(X[tr], y[tr])
        aucs.append(roc_auc_score(y[va], m.predict_proba(X[va])[:, 1]))
    return float(np.mean(aucs))


# ─── 6 calibration + thresholds ──────────────────────────────────────────

def calibrate(base, name: str, Xc, yc) -> CalibratedModel:
    p = base.predict_proba(Xc)[:, 1]
    if min(yc.sum(), len(yc) - yc.sum()) >= 100:
        cal = IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1).fit(p, yc)
        kind = "isotonic"
    else:
        z = np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6))).reshape(-1, 1)
        cal = LogisticRegression().fit(z, yc)
        kind = "sigmoid"
    return CalibratedModel(base, cal, kind, name)


def thresholds(p: np.ndarray, y: np.ndarray, min_n: int = 20) -> dict:
    """'likely'  = smallest cut-off where >= 90 % of people above it truly have the condition
       'unlikely' = largest cut-off where >= 97 % of people below it truly don't.
    No cut-off reaches the target -> that zone is switched off (the model never says it)."""
    ts = np.unique(np.round(p, 4))
    high = [t for t in ts if (p >= t).sum() >= min_n and y[p >= t].mean() >= PPV_TARGET]
    low = [t for t in ts if (p < t).sum() >= min_n and 1 - y[p < t].mean() >= NPV_TARGET]
    hi = float(min(high)) if high else 1.01
    lo = float(max(low)) if low else 0.0
    if lo > hi:
        lo = hi
    return {"low": round(lo, 4), "high": round(hi, 4)}


# ─── 7 evaluation ────────────────────────────────────────────────────────

def _zone_metrics(p, y, th) -> dict:
    likely, unlikely = p >= th["high"], p < th["low"]
    decided = likely | unlikely
    correct = (likely & (y == 1)) | (unlikely & (y == 0))
    return {
        "coverage": float(decided.mean()),
        "decided_accuracy": float(correct[decided].mean()) if decided.any() else float("nan"),
        "ppv_likely": float(y[likely].mean()) if likely.any() else float("nan"),
        "npv_unlikely": float(1 - y[unlikely].mean()) if unlikely.any() else float("nan"),
        "sensitivity_at_low": float((p[y == 1] >= th["low"]).mean()),
        "specificity_at_high": float((p[y == 0] < th["high"]).mean()),
        "share_likely": float(likely.mean()), "share_uncertain": float((~decided).mean()),
    }


def _calibration(p, y) -> tuple[float, float]:
    z = np.log(np.clip(p, 1e-4, 1 - 1e-4) / (1 - np.clip(p, 1e-4, 1 - 1e-4))).reshape(-1, 1)
    lr = LogisticRegression(C=1e6).fit(z, y)
    return float(lr.coef_[0][0]), float(lr.intercept_[0])


def evaluate(p: np.ndarray, y: np.ndarray, th: dict, boot: int = 500) -> dict:
    m = {"n": int(len(y)), "positives": int(y.sum()), "prevalence": float(y.mean()),
         "auroc": float(roc_auc_score(y, p)), "auprc": float(average_precision_score(y, p)),
         "brier": float(brier_score_loss(y, p))}
    m["calibration_slope"], m["calibration_intercept"] = _calibration(p, y)
    m.update(_zone_metrics(p, y, th))
    rng = np.random.default_rng(SEED)
    m["n_likely"] = int((p >= th["high"]).sum())
    m["n_unlikely"] = int((p < th["low"]).sum())
    au, da, pp = [], [], []
    for _ in range(boot):
        i = rng.integers(0, len(y), len(y))
        if y[i].min() == y[i].max():
            continue
        au.append(roc_auc_score(y[i], p[i]))
        z = _zone_metrics(p[i], y[i], th)
        da.append(z["decided_accuracy"])
        pp.append(z["ppv_likely"])
    ci = lambda v: [float(np.nanpercentile(v, 2.5)), float(np.nanpercentile(v, 97.5))] if np.isfinite(v).any() else [float("nan")] * 2  # noqa: E731
    m["auroc_ci"] = ci(np.array(au))
    m["decided_accuracy_ci"] = ci(np.array(da, dtype=float))
    m["ppv_likely_ci"] = ci(np.array(pp, dtype=float))
    return m


def subgroups(test: pd.DataFrame, p: np.ndarray) -> list[dict]:
    out = []
    y = test["y"].to_numpy()
    groups = {"sex": test["sex"], "age band": test["age"].map(age_band),
              "pregnant": test["pregnant"].map({1.0: "yes", 0.0: "no"}).fillna("unknown")}
    for gname, col in groups.items():
        for val in sorted(col.dropna().unique()):
            mask = (col == val).to_numpy()
            yy, pp = y[mask], p[mask]
            row = {"group": f"{gname} = {val}", "n": int(mask.sum()), "prevalence": float(yy.mean())}
            if yy.sum() >= 10 and (len(yy) - yy.sum()) >= 10:
                row["auroc"] = float(roc_auc_score(yy, pp))
            out.append(row)
    return out


def baselines(test: pd.DataFrame) -> list[dict]:
    """Simple rules a doctor might use, measured on the same TEST set for comparison."""
    y = test["y"].to_numpy()
    rules = {
        "Anemia (Hb below sex range)": np.where(test["sex"] == "female", test["HGB"] < 12, test["HGB"] < 13),
        "Small red cells (MCV < 80)": test["MCV"] < 80,
        "Low MCH (< 27)": test["MCH"] < 27,
    }
    out = []
    for name, pred in rules.items():
        pred = np.asarray(pred, dtype=bool)
        out.append({"rule": name, "sensitivity": float(pred[y == 1].mean()),
                    "specificity": float((~pred[y == 0]).mean()),
                    "accuracy": float((pred == (y == 1)).mean())})
    return out


# ─── 8-9 gates, card, report ─────────────────────────────────────────────

def gates(m: dict) -> dict:
    lo, hi = GATES["calibration_slope"]
    ok = lambda v, t: v == v and v >= t  # noqa: E731  (NaN-safe)
    return {
        f"'Likely' is right >= {GATES['ppv_likely']:.0%} of the time": ok(m["ppv_likely"], GATES["ppv_likely"]),
        f"At least {GATES['min_likely']} test people got 'likely'": m["n_likely"] >= GATES["min_likely"],
        f"'Unlikely' is right >= {GATES['npv_unlikely']:.0%} of the time (or zone off)":
            m["n_unlikely"] == 0 or ok(m["npv_unlikely"], GATES["npv_unlikely"]),
        f"AUROC 95% CI lower bound >= {GATES['auroc_ci_low']}": ok(m["auroc_ci"][0], GATES["auroc_ci_low"]),
        f"Calibration slope {lo}-{hi}": lo <= m["calibration_slope"] <= hi,
    }


def population(train: pd.DataFrame) -> dict:
    strata: dict[str, list[str]] = {}
    grp = train.groupby([train["sex"], train["age"].map(age_band)])["y"].agg(["size", "sum"])
    for (sex, band), row in grp.iterrows():
        if row["size"] >= MIN_STRATUM and row["sum"] >= MIN_STRATUM_POS:
            strata.setdefault(sex, []).append(band)
    order = [f"{a}-{b}" for a, b in AGE_BANDS]
    strata = {s: sorted(b, key=order.index) for s, b in strata.items()}
    return {"strata": strata, "includesPregnancy": int((train["pregnant"] == 1).sum()) >= MIN_STRATUM}


def write_report(card: dict, path: Path) -> None:
    m = card["metrics"]["test"]
    lines = [f"# {card['title']} - model card", "",
             f"*Trained {card['trainedAt']} - status: **{card['status'].upper()}***", "",
             f"- Label: {card['labelDefinition']}",
             f"- Model: {card['modelName']} ({card['calibration']} calibration)",
             f"- Data: {card['trainedOnText']}; tested on {card['testedOnText']}",
             f"- Split: {card['split']}",
             f"- Population: {json.dumps(card['population'])}", "",
             "## Test-set results (never seen during training)", "",
             f"| Metric | Value |", "|---|---|",
             f"| AUROC | {m['auroc']:.3f} (95% CI {m['auroc_ci'][0]:.3f}-{m['auroc_ci'][1]:.3f}) |",
             f"| AUPRC | {m['auprc']:.3f} (prevalence {m['prevalence']:.1%}) |",
             f"| **When it says 'likely', it is right** | **{m['ppv_likely']:.1%}** (95% CI {m['ppv_likely_ci'][0]:.1%}-{m['ppv_likely_ci'][1]:.1%}; {m['n_likely']} people) |",
             f"| When it says 'unlikely', it is right | {m['npv_unlikely']:.1%} ({m['n_unlikely']} people) |",
             f"| Accuracy on all clear answers | {m['decided_accuracy']:.1%} (95% CI {m['decided_accuracy_ci'][0]:.1%}-{m['decided_accuracy_ci'][1]:.1%}) |",
             f"| People who get a clear answer | {m['coverage']:.1%} (the rest: 'can't tell - get the test') |",
             f"| Sensitivity at low threshold | {m['sensitivity_at_low']:.1%} |",
             f"| Specificity at high threshold | {m['specificity_at_high']:.1%} |",
             f"| Brier score | {m['brier']:.3f} |",
             f"| Calibration slope / intercept | {m['calibration_slope']:.2f} / {m['calibration_intercept']:.2f} |", "",
             "## Quality gates", ""] + [f"- {'PASS' if ok else 'FAIL'} - {g}" for g, ok in card["gates"].items()] + [
             "", "## Model comparison (5-fold patient-grouped CV AUROC on train)", ""] + [
             f"- {k}: {v:.3f}" for k, v in card["metrics"]["cv"].items()] + [
             "", "## Simple rules on the same test set", "", "| Rule | Sensitivity | Specificity | Accuracy |", "|---|---|---|---|"] + [
             f"| {b['rule']} | {b['sensitivity']:.1%} | {b['specificity']:.1%} | {b['accuracy']:.1%} |" for b in card["baselines"]] + [
             "", "## Subgroups (test set)", "", "| Group | n | Prevalence | AUROC |", "|---|---|---|---|"] + [
             f"| {s['group']} | {s['n']} | {s['prevalence']:.1%} | {s.get('auroc', float('nan')):.3f} |" for s in card["subgroups"]]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run(target: str, files=None, test_source=None, test_period=None, tune: int = 0,
        ferritin_cutoff=None, out_dir: Path = MODELS, boot: int = 500) -> dict:
    import joblib
    import sklearn

    df = clean(load(files))
    df["y"] = make_label(df, target, ferritin_cutoff)
    df = df[df["y"].notna()].copy()
    if df["y"].nunique() < 2:
        raise SystemExit(f"No usable {target} labels: the data needs {TARGETS[target]['needs']}.")
    log(f"3. Labelled: {len(df):,} rows with {', '.join(TARGETS[target]['needs'])}; "
        f"{int(df['y'].sum()):,} positive ({df['y'].mean():.1%})")

    train, cal, test, how = split(df, test_source, test_period)
    X, y, g = feature_frame(train).to_numpy(), train["y"].to_numpy().astype(int), train["patient_id"].to_numpy()
    Xc, yc = feature_frame(cal).to_numpy(), cal["y"].to_numpy().astype(int)
    Xt, yt = feature_frame(test).to_numpy(), test["y"].to_numpy().astype(int)

    log("5. Comparing models (5-fold cross-validation, grouped by patient):")
    cands = candidates(tune, X, y, g)
    cv = {}
    for name, make in cands.items():
        cv[name] = cv_auc(make, X, y, g)
        log(f"   {name:10s} AUROC {cv[name]:.3f}")
    best = max(cv, key=cv.get)
    if best != "logistic" and cv[best] - cv["logistic"] < 0.005:
        best = "logistic"            # not meaningfully better -> keep the simpler, more explainable model
    log(f"   -> chosen: {best}")

    base = cands[best]()
    base.fit(X, y)
    model = calibrate(base, best, Xc, yc)
    th = thresholds(model.predict_proba(Xc), yc)
    log(f"6. Calibrated ({model.kind}); thresholds: unlikely < {th['low']:.3f} <= uncertain < {th['high']:.3f} <= likely")

    pt = model.predict_proba(Xt)
    m = evaluate(pt, yt, th, boot)
    gate = gates(m)
    status = "validated" if all(gate.values()) else "experimental"
    log(f"7. TEST: AUROC {m['auroc']:.3f} ({m['auroc_ci'][0]:.3f}-{m['auroc_ci'][1]:.3f}), "
        f"'likely' right {m['ppv_likely']:.1%} ({m['n_likely']} people), 'unlikely' right {m['npv_unlikely']:.1%} "
        f"({m['n_unlikely']}), clear answer for {m['coverage']:.1%}, "
        f"calibration slope {m['calibration_slope']:.2f}")
    log(f"8. Gates: {sum(gate.values())}/{len(gate)} passed -> {status.upper()}")

    src = lambda d: ", ".join(f"{s} ({n:,})" for s, n in d["source"].value_counts().items())  # noqa: E731
    card = {
        "target": target, "title": TARGETS[target]["title"], "confirmTest": TARGETS[target]["confirmTest"],
        "status": status, "trainedAt": date.today().isoformat(),
        "labelDefinition": label_description(target, ferritin_cutoff),
        "modelName": {"lightgbm": "LightGBM (gradient-boosted trees)", "logistic": "Logistic regression", "random_forest": "Random Forest"}[best],
        "calibration": model.kind, "features": FEATURES, "thresholds": th, "split": how,
        "trainedOnText": src(train), "testedOnText": src(test),
        "population": population(train),
        "metrics": {"cv": cv, "test": m}, "gates": gate, "baselines": baselines(test),
        "subgroups": subgroups(test, pt),
        "headlineMetrics": {"auroc": round(m["auroc"], 3), "decidedAccuracy": round(m["decided_accuracy"], 3),
                            "ppvLikely": round(m["ppv_likely"], 3) if m["ppv_likely"] == m["ppv_likely"] else None,
                            "coverage": round(m["coverage"], 3), "testPeople": m["n"]},
        "versions": {"sklearn": sklearn.__version__},
    }
    dest = out_dir / target
    dest.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, dest / "model.joblib")
    (dest / "card.json").write_text(json.dumps(card, indent=2), encoding="utf-8")
    write_report(card, REPORTS / f"{target}.md")
    log(f"9. Saved {dest / 'model.joblib'} + card.json; report: {REPORTS / (target + '.md')}")
    return card


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", default="all", choices=["all", *TARGETS])
    ap.add_argument("--data", nargs="*", help="processed CSVs (default: all of ml/data/processed/)")
    ap.add_argument("--test-source", help="use this data source as the external test set")
    ap.add_argument("--test-period", type=float, help="periods >= this go to the test set (default: newest)")
    ap.add_argument("--tune", type=int, default=0, help="Optuna trials for LightGBM (pip install optuna)")
    ap.add_argument("--ferritin-cutoff", type=float, help="e.g. 30 for the clinical cut-off instead of WHO 15")
    a = ap.parse_args()
    for t in (TARGETS if a.target == "all" else [a.target]):
        log(f"\n=== {TARGETS[t]['title']} ===")
        try:
            run(t, a.data, a.test_source, a.test_period, a.tune, a.ferritin_cutoff)
        except SystemExit as e:
            log(f"   skipped: {e}")
