"""Train / retrain the blood-disease ML model.

    cd prescription-service
    python -m app.blood.train

Put the Kaggle "Anemia Types Classification" CSV at
app/blood/data/diagnosed_cbc_data_v4.csv to train on real data;
otherwise synthetic data is used.
"""

import logging

from app.blood.model import MODEL_PATH, train

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    meta = train(save=True)
    print(f"\nData source   : {meta['source']} ({meta['rows']} rows)")
    print(f"Test accuracy : {meta['test_accuracy'] * 100:.1f}%")
    print(meta["report"])
    print(f"Saved model to {MODEL_PATH}")
    if meta["source"] == "synthetic":
        print("NOTE: trained on SYNTHETIC data. Add the real dataset for meaningful ML probabilities.")
