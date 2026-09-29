"""Pydantic response models for the FastAPI service."""

from pydantic import BaseModel, Field


class MedicineItem(BaseModel):
    """One medicine: read by Qwen, verified by RxNorm, explained from trusted facts."""

    name: str = Field(min_length=1)
    genericName: str = ""
    dosage: str = ""
    purpose: str = ""
    warning: str = ""
    status: str = "unverified"        # rxnorm | known | unverified
    verified: bool = False            # True when RxNorm confirmed the medicine
    rxcui: str = ""
    dosageVerified: bool = False      # strength exists as a real RxNorm product
    source: str = ""
    confidence: float = Field(default=0, ge=0, le=100)


class ExtractionResponse(BaseModel):
    success: bool
    confidence: float = Field(ge=0, le=100)
    medicines: list[MedicineItem]
    ocrText: str = ""
    ocrConfidence: float = Field(default=0, ge=0, le=1)
    error: str | None = None


class HealthResponse(BaseModel):
    status: str
    service: str
