from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class BloodParameter(BaseModel):
    """A raw or previously-structured CBC parameter. Extra fields (rawValue,
    referenceText, referenceLow/High/Unit, extractionConfidence, flags,
    userVerified, ...) are accepted and passed through to the pipeline."""

    model_config = ConfigDict(extra="allow")

    name: str
    value: float
    unit: str = ""
    suspect: bool = False


class BloodPredictRequest(BaseModel):
    parameters: list[BloodParameter]
    age: float | None = None
    gender: str | None = None


class BloodAlert(BaseModel):
    level: str
    message: str


class BloodPredictResponse(BaseModel):
    success: bool
    results: list[dict[str, Any]] = Field(default_factory=list)   # structured CBC results
    currentReport: dict[str, Any] | None = None                   # SECTION A (this report only)
    values: dict[str, float] = Field(default_factory=dict)
    alerts: list[BloodAlert] = Field(default_factory=list)
    missingParameters: list[str] = Field(default_factory=list)
    excludedParameters: list[str] = Field(default_factory=list)
    sexUsed: str | None = None
    summary: str = ""
    disclaimer: str = ""


class HistoryReport(BaseModel):
    model_config = ConfigDict(extra="allow")

    reportId: str
    reportDate: str | None = None
    patientSex: str | None = None
    parameters: list[dict[str, Any]] = Field(default_factory=list)


class PatientInfo(BaseModel):
    """Only information the user actually provided. Nothing is inferred."""
    model_config = ConfigDict(extra="ignore")

    age: float | None = None
    sex: str | None = None
    conditions: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    medications: list[str] = Field(default_factory=list)
    symptoms: list[str] = Field(default_factory=list)
    pregnant: bool | None = None


class HistoryRequest(BaseModel):
    reports: list[HistoryReport]
    currentReportId: str | None = None
    patient: PatientInfo | None = None
