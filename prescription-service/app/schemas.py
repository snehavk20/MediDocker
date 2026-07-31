"""Pydantic response models for the FastAPI service."""

from pydantic import BaseModel, Field


class MedicineItem(BaseModel):
    """The only fields returned for each medicine extracted by Qwen."""

    name: str = Field(min_length=1)
    dosage: str = ""
    purpose: str = ""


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
