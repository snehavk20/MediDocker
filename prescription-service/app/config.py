"""Central configuration for the prescription extraction pipeline."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "MediDocker Prescription Extraction Service"
    debug: bool = False

    # Service auth (optional shared key for Express → FastAPI calls)
    service_api_key: str = ""

    # OCR
    qwen_model: str = "qwen2.5vl"
    qwen_temperature: float = 0.0
    qwen_purpose_match_threshold: float = 95.0
    paddle_lang: str = "en"
    paddle_use_angle_cls: bool = True
    paddle_use_gpu: bool = False
    ocr_min_confidence: float = 0.35

    # Fuzzy matching
    fuzzy_match_threshold: int = 75
    fuzzy_high_confidence: int = 95

    # RxNorm
    rxnorm_base_url: str = "https://rxnav.nlm.nih.gov/REST"
    rxnorm_cache_ttl_seconds: int = 86400
    rxnorm_request_timeout: float = 8.0

    # NER
    scispacy_model: str = "en_ner_bc5cdr_md"
    biobert_model: str = "d4data/biomedical-ner-all"
    biobert_confidence_threshold: float = 0.55
    medicine_entity_labels: tuple[str, ...] = (
        "CHEMICAL",
        "DRUG",
        "Medication",
        "Drug",
        "Chemical",
    )

    # Paths
    data_dir: Path = Path(__file__).resolve().parent / "data"
    medicine_dict_path: Path = data_dir / "medicines.json"
    rxnorm_cache_path: Path = data_dir / "rxnorm_cache.json"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"  # allow other keys (CBC_ENGINE, ...) in .env


@lru_cache
def get_settings() -> Settings:
    return Settings()
