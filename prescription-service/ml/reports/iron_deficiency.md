# Low iron stores (iron deficiency) - model card

*Trained 2026-10-04 - status: **VALIDATED***

- Label: WHO 2020: ferritin < 15 ng/mL (< 12 under age 5); < 70 (< 30 under 5) if CRP > 5 mg/L
- Model: LightGBM (gradient-boosted trees) (isotonic calibration)
- Data: nhanes (14,134); tested on nhanes (1,945)
- Split: temporal: test = period >= 2021
- Population: {"strata": {"female": ["0-5", "5-12", "12-18", "18-50", "50-65", "65-120"], "male": ["0-5", "5-12", "12-18", "18-50", "50-65", "65-120"]}, "includesPregnancy": true}

## Test-set results (never seen during training)

| Metric | Value |
|---|---|
| AUROC | 0.836 (95% CI 0.816-0.857) |
| AUPRC | 0.657 (prevalence 24.6%) |
| **When it says 'likely', it is right** | **91.5%** (95% CI 86.5%-96.4%; 118 people) |
| When it says 'unlikely', it is right | 97.8% (89 people) |
| Accuracy on all clear answers | 94.2% (95% CI 91.0%-97.2%) |
| People who get a clear answer | 10.6% (the rest: 'can't tell - get the test') |
| Sensitivity at low threshold | 99.6% |
| Specificity at high threshold | 99.3% |
| Brier score | 0.139 |
| Calibration slope / intercept | 1.05 / -0.64 |

## Quality gates

- PASS - 'Likely' is right >= 90% of the time
- PASS - At least 30 test people got 'likely'
- PASS - 'Unlikely' is right >= 95% of the time (or zone off)
- PASS - AUROC 95% CI lower bound >= 0.8
- PASS - Calibration slope 0.8-1.25

## Model comparison (5-fold patient-grouped CV AUROC on train)

- logistic: 0.830
- random_forest: 0.837
- lightgbm: 0.847

## Simple rules on the same test set

| Rule | Sensitivity | Specificity | Accuracy |
|---|---|---|---|
| Anemia (Hb below sex range) | 41.8% | 83.1% | 73.0% |
| Small red cells (MCV < 80) | 32.2% | 86.2% | 72.9% |
| Low MCH (< 27) | 39.5% | 85.1% | 73.9% |

## Subgroups (test set)

| Group | n | Prevalence | AUROC |
|---|---|---|---|
| sex = female | 1811 | 26.1% | 0.829 |
| sex = male | 134 | 3.7% | nan |
| age band = 0-5 | 174 | 2.9% | nan |
| age band = 12-18 | 350 | 26.6% | 0.850 |
| age band = 18-50 | 1334 | 27.8% | 0.819 |
| age band = 5-12 | 87 | 10.3% | nan |
| pregnant = no | 979 | 25.6% | 0.820 |
| pregnant = unknown | 930 | 22.0% | 0.847 |
| pregnant = yes | 36 | 61.1% | 0.756 |
