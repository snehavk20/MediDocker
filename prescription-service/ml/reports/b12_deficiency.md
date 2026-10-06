# Low vitamin B12 - model card

*Trained 2026-10-06 - status: **EXPERIMENTAL***

- Label: Vitamin B12 < 200 pg/mL
- Model: Random Forest (sigmoid calibration)
- Data: nhanes (2,923); tested on nhanes (1,219)
- Split: random patient split (not enough data for a time/external split - collect more!)
- Population: {"strata": {"female": ["18-50"]}, "includesPregnancy": false}

## Test-set results (never seen during training)

| Metric | Value |
|---|---|
| AUROC | 0.648 (95% CI 0.508-0.781) |
| AUPRC | 0.023 (prevalence 1.2%) |
| **When it says 'likely', it is right** | **nan%** (95% CI nan%-nan%; 0 people) |
| When it says 'unlikely', it is right | 98.8% (1216 people) |
| Accuracy on all clear answers | 98.8% (95% CI 98.1%-99.3%) |
| People who get a clear answer | 99.8% (the rest: 'can't tell - get the test') |
| Sensitivity at low threshold | 0.0% |
| Specificity at high threshold | 100.0% |
| Brier score | 0.012 |
| Calibration slope / intercept | 1.03 / -0.26 |

## Quality gates

- FAIL - 'Likely' is right >= 90% of the time
- FAIL - At least 30 test people got 'likely'
- PASS - 'Unlikely' is right >= 95% of the time (or zone off)
- FAIL - AUROC 95% CI lower bound >= 0.8
- PASS - Calibration slope 0.8-1.25

## Model comparison (5-fold patient-grouped CV AUROC on train)

- logistic: 0.474
- random_forest: 0.535
- lightgbm: 0.430

## Simple rules on the same test set

| Rule | Sensitivity | Specificity | Accuracy |
|---|---|---|---|
| Anemia (Hb below sex range) | 6.7% | 87.4% | 86.4% |
| Small red cells (MCV < 80) | 0.0% | 93.9% | 92.7% |
| Low MCH (< 27) | 0.0% | 92.3% | 91.1% |

## Subgroups (test set)

| Group | n | Prevalence | AUROC |
|---|---|---|---|
| sex = female | 627 | 1.4% | nan |
| sex = male | 592 | 1.0% | nan |
| age band = 18-50 | 653 | 0.5% | nan |
| age band = 50-65 | 321 | 2.5% | nan |
| age band = 65-120 | 245 | 1.6% | nan |
| pregnant = no | 250 | 0.0% | nan |
| pregnant = unknown | 953 | 1.6% | 0.648 |
| pregnant = yes | 16 | 0.0% | nan |
