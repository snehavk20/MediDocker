"""Pydantic response models for the FastAPI service."""

from pydantic import BaseModel, Field


class MedicineItem(BaseModel):
    medicine: str
    genericName: str
    dosage: str
    frequency: str
    purpose: str
    confidence: float = Field(ge=0, le=1)
    rxnormVerified: bool = False


class ExtractionResponse(BaseModel):
    success: bool
    confidence: int = Field(ge=0, le=100)
    medicines: list[MedicineItem]
    ocrText: str = ""
    ocrConfidence: float = Field(default=0, ge=0, le=1)
    error: str | None = None


class HealthResponse(BaseModel):
    status: str
    service: str
