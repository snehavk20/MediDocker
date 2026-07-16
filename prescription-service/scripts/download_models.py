"""Download SciSpacy biomedical NER model."""

import subprocess
import sys

MODEL_URL = (
    "https://s3-us-west-2.amazonaws.com/ai2-s2-scispacy/releases/v0.5.4/"
    "en_ner_bc5cdr_md-0.5.4.tar.gz"
)


def main() -> None:
    print("Installing SciSpacy BC5CDR NER model...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", MODEL_URL])
    print("Model installed successfully.")


if __name__ == "__main__":
    main()
