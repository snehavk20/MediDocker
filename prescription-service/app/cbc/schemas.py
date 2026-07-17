from pydantic import BaseModel


class CBCParameter(BaseModel):
    name: str
    value: float
    unit: str = ""


class CBCPipelineResult(BaseModel):
    success: bool
    parameters: list[CBCParameter]
    ocrText: str = ""
    error: str | None = None