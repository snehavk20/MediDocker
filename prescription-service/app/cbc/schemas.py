from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ReferenceRange(BaseModel):
    min: float
    max: float
    unit: str = ""


class CBCParameter(BaseModel):
    """One raw/extracted CBC value.

    Extra fields are allowed because OCR and the blood-prediction
    pipeline may attach additional structured information.
    """

    model_config = ConfigDict(extra="allow")

    name: str
    value: float
    unit: str = ""

    # Structured extraction fields
    key: str | None = None
    rawValue: str | None = None
    referenceText: str = ""
    extractionConfidence: float | None = None
    ocrConfidence: float | None = None
    flags: list[str] = Field(default_factory=list)
    suggestedValue: float | None = None

    # OCR validation
    suspect: bool = False
    userVerified: bool = False

    # Reference range / interpretation
    referenceRange: Optional[ReferenceRange] = None
    status: str = "unknown"
    severity: str = "unknown"

    # Health-score fields
    paramScore: Optional[float] = None
    weight: Optional[float] = None
    plainMeaning: str = ""
    explanation: str = ""


class RiskFlag(BaseModel):
    condition: str
    level: str
    reason: str
    relatedParameters: list[str] = Field(default_factory=list)


class ScoreBreakdownItem(BaseModel):
    name: str
    status: str
    severity: str
    paramScore: float
    weight: float
    reason: str


class CBCPipelineResult(BaseModel):
    success: bool
    parameters: list[CBCParameter]
    ocrText: str = ""

    # New CBC extraction information
    engine: str = ""
    patientSex: str | None = None
    patientAge: int | None = None
    reportDate: str | None = None

    # Extraction error
    error: str | None = None

    # Existing CBC analysis / health score
    healthScore: Optional[float] = None
    scoreBreakdown: list[ScoreBreakdownItem] = Field(
        default_factory=list
    )
    summary: str = ""
    riskFlags: list[RiskFlag] = Field(
        default_factory=list
    )

    disclaimer: str = (
        "This summary is generated automatically by comparing your "
        "values against standard reference ranges. It is not a "
        "medical diagnosis. Please consult a doctor for interpretation "
        "and treatment."
    )