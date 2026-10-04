# CBC screening models - real data only

The app never uses made-up data. Everything here is trained on **NHANES** (US CDC national
health survey - free, public, no approval), where the CBC and the confirming lab test
(ferritin, vitamin B12, folate) come from the **same blood sample**.

## Run it (on a normal internet connection)

```
cd prescription-service
pip install -r requirements.txt
python -m ml.nhanes all      # download (~100 MB) + build ml/data/processed/nhanes.csv
python -m ml.train           # trains low iron, low B12, low folate
```

Each model's report is written to `ml/reports/<target>.md`; the model itself to
`app/blood/data/models/<target>/` (the app picks it up on restart).

## What train.py does

1. Load + clean (same units / impossible-value limits as the app)
2. Label from the real lab test (`labels.py`): ferritin < 15 ng/mL (WHO 2020, < 70 with inflammation),
   B12 < 200 pg/mL, folate < 3 ng/mL
3. Split by person and by time: the newest NHANES cycle is the untouched test set
4. Compare logistic regression, Random Forest and LightGBM (5-fold cross-validation); keep the best
5. Calibrate probabilities; on a separate calibration set pick the "likely" cut-off (>= 90 % of people
   above it truly have the condition) and "unlikely" cut-off (>= 97 % below it truly don't).
   In between the app says "can't tell - get the test" instead of guessing.
6. Test once on the untouched test set, with 95 % confidence intervals and subgroups (sex, age, pregnancy)
7. **Gates** - "likely" right >= 90 % (>= 30 people), "unlikely" right >= 95 %, AUROC CI lower bound
   >= 0.80, calibration slope 0.8-1.25. Pass = `validated` (shown in the app). Fail = `experimental` (hidden).
   How many people get a clear answer is reported, not gated - a CBC alone can't answer everyone.

A model is only used for the age/sex groups with enough data (>= 50 people and >= 15 with the condition).

## Trend analysis needs no training

`app/blood/setpoint.py` uses published biological-variation figures (EFLM database) to decide
whether a change between reports is real, the person's usual level, and the speed of change.

## Tests

`python -m tests.test_ml_pipeline` runs the whole pipeline on **simulated** data
(`tests/fake_lab_data.py`) only to check the code works - its numbers mean nothing.
