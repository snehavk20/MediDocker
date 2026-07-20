"""FastAPI entry point for prescription extraction."""

from __future__ import annotations

import logging
from app.cbc.pipeline import run_cbc_pipeline
from app.cbc.schemas import CBCPipelineResult
from app.llama_validation import validate_medicines
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from app.llama_prescription_pipeline import run_llama_prescription_pipeline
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


@app.post("/extract",
response_model=ExtractionResponse,
dependencies=[Depends(verify_service_key)])
async def extract_prescription(
    file: UploadFile = File(...)
):

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Upload must be an image file"
        )


    image_bytes = await file.read()

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="Empty file uploaded"
        )


    logger.info(
        "Processing prescription: %s (%d bytes)",
        file.filename,
        len(image_bytes)
    )


    result = run_llama_prescription_pipeline(
        image_bytes
    )


    raw_medicines = result.get(
        "medicines",
        []
    )


    validated = validate_medicines(
        raw_medicines
    )


    medicines = [
        MedicineItem(
            medicine=m["medicine"],
            dosage=m.get("dosage"),
            purpose=m.get("purpose",""),
            confidence=m["confidence"] / 100,
            rxnormVerified=False,
        )
        for m in validated
    ]


    return ExtractionResponse(
        success=result.get(
            "success",
            False
        ),
        confidence=70,
        medicines=medicines,
        ocrText=result.get(
            "raw",
            ""
        ),
        ocrConfidence=0.7,
        error=None,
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
