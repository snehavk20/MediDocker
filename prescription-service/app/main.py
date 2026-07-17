"""FastAPI entry point for prescription extraction."""

from __future__ import annotations

import logging
from app.cbc.pipeline import run_cbc_pipeline
from app.cbc.schemas import CBCPipelineResult

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.pipeline import run_prescription_pipeline
from app.schemas import ExtractionResponse, HealthResponse, MedicineItem

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()
app = FastAPI(title=settings.app_name, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_service_key(x_api_key: str | None = Header(default=None)) -> None:
    if settings.service_api_key and x_api_key != settings.service_api_key:
        raise HTTPException(status_code=401, detail="Invalid service API key")


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", service=settings.app_name)


@app.post("/extract", response_model=ExtractionResponse, dependencies=[Depends(verify_service_key)])
async def extract_prescription(file: UploadFile = File(...)) -> ExtractionResponse:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Upload must be an image file")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    logger.info("Processing prescription: %s (%d bytes)", file.filename, len(image_bytes))
    result = run_prescription_pipeline(image_bytes)

    medicines = [
        MedicineItem(
            medicine=m.medicine,
            genericName=m.genericName,
            dosage=m.dosage,
            frequency=m.frequency,
            purpose=m.purpose,
            confidence=m.confidence,
            rxnormVerified=m.rxnormVerified,
        )
        for m in result.medicines
    ]

    return ExtractionResponse(
        success=result.success,
        confidence=result.confidence,
        medicines=medicines,
        ocrText=result.ocrText,
        ocrConfidence=result.ocrConfidence,
        error=result.error,
    )

# NEW
@app.post(
    "/cbc/extract",
    response_model=CBCPipelineResult,
    dependencies=[Depends(verify_service_key)],
)
async def extract_cbc_report(
    file: UploadFile = File(...)
) -> CBCPipelineResult:

    if (
        not file.content_type
        or not file.content_type.startswith("image/")
    ):
        raise HTTPException(
            status_code=400,
            detail="Upload must be an image file",
        )

    image_bytes = await file.read()

    if not image_bytes:

        raise HTTPException(
            status_code=400,
            detail="Empty file uploaded",
        )

    result = run_cbc_pipeline(
        image_bytes
    )

    return result
