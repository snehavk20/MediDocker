"""Prescription extraction AI microservice."""

# Load prescription-service/.env into os.environ so settings read with
# os.getenv (CBC_ENGINE, CBC_MAX_IMAGE_SIDE, ...) work too.
try:
    from pathlib import Path as _Path

    from dotenv import load_dotenv as _load_dotenv

    _load_dotenv(_Path(__file__).resolve().parent.parent / ".env")
except ImportError:  # python-dotenv not installed - use real env vars
    pass
