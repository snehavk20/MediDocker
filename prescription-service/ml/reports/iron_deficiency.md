# Low iron stores (iron deficiency) - model card

*Trained 2026-10-04 - status: **VALIDATED***

- Label: WHO 2020: ferritin < 15 ng/mL (< 12 under age 5); < 70 (< 30 under 5) if CRP > 5 mg/L
- Model: Random Forest (isotonic calibration)
- Data: nhanes (14,134); tested on nhanes (1,945)
- Split: temporal: test = period >= 2021
- Population: {"strata": {"female": ["0-5", "5-12", "12-18", "18-50", "50-65", "65-120"], "male": ["0-5", "5-12", "12-18", "18-50", "50-65", "65-120"]}, "includesPregnancy": true}

## Test-set results (never seen during training)

| Metric | Value |
|---|---|
| AUROC | 0.837 (95% CI 0.814-0.858) |
| AUPRC | 0.669 (prevalence 24.6%) |
| **When it says 'likely', it is right** | **92.9%** (95% CI 87.6%-97.7%; 84 people) |
| When it says 'unlikely', it is right | 96.8% (251 people) |
| Accuracy on all clear answers | 95.8% (95% CI 93.5%-98.0%) |
| People who get a clear answer | 17.2% (the rest: 'can't tell - get the test') |
| Sensitivity at low threshold | 98.3% |
| Specificity at high threshold | 99.6% |
| Brier score | 0.135 |
| Calibration slope / intercept | 0.97 / -0.60 |

## Quality gates

- PASS - 'Likely' is right >= 90% of the time
- PASS - At least 30 test people got 'likely'
- PASS - 'Unlikely' is right >= 95% of the time (or zone off)
- PASS - AUROC 95% CI lower bound >= 0.8
- PASS - Calibration slope 0.8-1.25

## Model comparison (5-fold patient-grouped CV AUROC on train)

- logistic: 0.830
- random_forest: 0.837

## Simple rules on the same test set

| Rule | Sensitivity | Specificity | Accuracy |
|---|---|---|---|
| Anemia (Hb below sex range) | 41.8% | 83.1% | 73.0% |
| Small red cells (MCV < 80) | 32.2% | 86.2% | 72.9% |
| Low MCH (< 27) | 39.5% | 85.1% | 73.9% |

## Subgroups (test set)

| Group | n | Prevalence | AUROC |
|---|---|---|---|
| sex = female | 1811 | 26.1% | 0.832 |
| sex = male | 134 | 3.7% | nan |
| age band = 0-5 | 174 | 2.9% | nan |
| age band = 12-18 | 350 | 26.6% | 0.854 |
| age band = 18-50 | 1334 | 27.8% | 0.823 |
| age band = 5-12 | 87 | 10.3% | nan |
| pregnant = no | 979 | 25.6% | 0.827 |
| pregnant = unknown | 930 | 22.0% | 0.841 |
| pregnant = yes | 36 | 61.1% | 0.878 |
