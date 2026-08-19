from typing import Optional

from pydantic import BaseModel


class ReferenceRange(BaseModel):
    min: float
    max: float
    unit: str = ""


class CBCParameter(BaseModel):
    name: str
    value: float
    unit: str = ""

    referenceRange: Optional[ReferenceRange] = None
    status: str = "unknown"        # "low" | "normal" | "high" | "unknown"
    severity: str = "unknown"      # "normal" | "borderline" | "mild" | "moderate" | "severe" | "unknown"
    paramScore: Optional[float] = None   # 0-10, None if not scoreable
    weight: Optional[float] = None       # weight used for the overall health score
    plainMeaning: str = ""         # what the parameter is, in plain English
    explanation: str = ""          # what this specific value means


class RiskFlag(BaseModel):
    condition: str
    level: str                     # "info" | "caution" | "high"
    reason: str
    relatedParameters: list[str] = []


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
    error: Optional[str] = None

    healthScore: Optional[float] = None
    scoreBreakdown: list[ScoreBreakdownItem] = []
    summary: str = ""
    riskFlags: list[RiskFlag] = []
    disclaimer: str = (
        "This summary is generated automatically by comparing your values against "
        "standard reference ranges. It is not a medical diagnosis. Please consult "
        "a doctor for interpretation and treatment."
    )
