"""CBC report extraction.

Engine (env CBC_ENGINE):
  auto (default) - fast PaddleOCR table parser first; fall back to the vision
                   LLM only if OCR found too few values
  ocr            - PaddleOCR only (never uses the slow vision model)
  vlm            - vision LLM only (qwen2.5vl via Ollama)
"""

import base64
import json
import logging
import os
import time

from ollama import chat

from app.cbc.schemas import CBCParameter, CBCPipelineResult
from app.config import get_settings
from app.preprocess.shrink import (
    OLLAMA_KEEP_ALIVE,
    shrink_image,
    vision_model_slot,
)

logger = logging.getLogger(__name__)

CBC_ENGINE = os.getenv("CBC_ENGINE", "auto").lower()

# Vision-model speed depends on image size.
MAX_IMAGE_SIDE = int(os.getenv("CBC_MAX_IMAGE_SIDE", "1024"))

# OCR is considered good enough when it finds at least this many
# important CBC parameters.
MIN_OCR_PARAMS = int(os.getenv("CBC_MIN_OCR_PARAMS", "4"))

CORE_NAMES = (
    "Hemoglobin",
    "RBC Count",
    "Hematocrit (PCV)",
    "MCV",
    "MCH",
    "MCHC",
    "Total Leukocyte Count (WBC)",
    "Platelet Count",
)


def _run_ocr(
    image_bytes: bytes,
) -> tuple[list[CBCParameter], str, dict]:
    """Run the PaddleOCR CBC extraction pipeline."""

    from app.cbc.ocr_extract import ocr_extract_cbc

    params, text, patient = ocr_extract_cbc(image_bytes)

    return (
        [CBCParameter(**p) for p in params],
        text,
        patient,
    )


def _run_vlm(
    image_bytes: bytes,
) -> tuple[list[CBCParameter], str, dict]:
    """Run Qwen vision-model extraction."""

    settings = get_settings()

    image_b64 = base64.b64encode(
        shrink_image(
            image_bytes,
            MAX_IMAGE_SIDE,
        )
    ).decode()

    with vision_model_slot():

        started = time.time()

        response = chat(
            model=settings.qwen_model,
            messages=[
                {
                    "role": "user",
                    "content": """
You are a medical CBC report extractor.

Read the CBC report image carefully and extract ALL visible CBC test results.

RULES:

1. Extract every visible CBC result.
2. Copy every number EXACTLY as printed.
3. Keep decimal points and leading zeros.
4. Do NOT calculate or modify values.
5. Do NOT convert units.
6. Do NOT interpret whether a value is normal, high, or low.
7. Do NOT invent missing values.
8. Include the printed reference range when visible.
9. If patient sex is visible, return it.
10. If patient age is visible, return it.
11. If the report date is visible, return it.

Return ONLY valid JSON.

Example:

{
  "patientSex": "male",
  "patientAge": 35,
  "reportDate": "2026-09-20",
  "parameters": [
    {
      "name": "Hemoglobin",
      "value": "11.8",
      "unit": "g/dL",
      "referenceRange": "M: 13.0-17.0 F: 11.5-15.5"
    }
  ]
}

If a field is not visible, use null.

Do not add explanations outside the JSON.
""",
                    "images": [image_b64],
                }
            ],
            format="json",
            options={
                "temperature": 0,
            },
            keep_alive=OLLAMA_KEEP_ALIVE,
        )

        logger.info(
            "%s CBC extraction took %.1fs",
            settings.qwen_model,
            time.time() - started,
        )

    text = (
        response["message"]["content"]
        .replace("```json", "")
        .replace("```", "")
        .strip()
    )

    data = json.loads(text)

    from app.cbc.ocr_extract import parse_number

    params = []

    for item in data.get("parameters", []):

        try:

            num = parse_number(
                str(item["value"])
            )

            if num is None:
                continue

            params.append(
                CBCParameter(
                    name=item["name"],
                    value=num[0],
                    rawValue=num[1],
                    unit=item.get("unit", "") or "",
                    referenceText=str(
                        item.get("referenceRange") or ""
                    ),
                    flags=num[2],
                    extractionConfidence=0.8,
                )
            )

        except (
            KeyError,
            TypeError,
            ValueError,
        ):
            continue

    sex = str(
        data.get("patientSex") or ""
    ).lower()

    if sex not in ("male", "female"):
        sex = None

    age = data.get("patientAge")

    try:
        age = int(age) if age is not None else None
    except (
        TypeError,
        ValueError,
    ):
        age = None

    patient = {
        "patientSex": sex,
        "patientAge": age,
        "reportDate": data.get("reportDate"),
    }

    return (
        params,
        text,
        patient,
    )


def run_cbc_pipeline(
    image_bytes: bytes,
) -> CBCPipelineResult:

    ocr_params: list[CBCParameter] = []
    ocr_text = ""
    ocr_patient: dict = {}

    errors = []

    # =========================================================
    # STEP 0 — PDF REPORTS
    # Text PDFs are read exactly (no OCR); scanned PDFs are
    # rendered to an image and continue through OCR below.
    # =========================================================

    from app.cbc.pdf_input import is_pdf

    if is_pdf(image_bytes):

        try:
            from app.cbc.pdf_input import read_pdf
        except ImportError:
            return CBCPipelineResult(
                success=False,
                parameters=[],
                engine="pdf",
                error=(
                    "PDF reports need the pypdfium2 package. "
                    "Run: pip install pypdfium2  (then restart the service)"
                ),
            )

        try:
            items, page_png = read_pdf(image_bytes)
        except Exception as exc:
            logger.exception("Could not read PDF report")
            return CBCPipelineResult(
                success=False,
                parameters=[],
                engine="pdf",
                error=f"Could not read this PDF: {exc}",
            )

        if items:
            from app.cbc.ocr_extract import extract_from_items

            raw, pdf_text, pdf_patient = extract_from_items(None, items, None)
            # Digital PDF text is exact (no OCR), so OCR-misread checks don't apply:
            # these values are trusted like values the user has confirmed.
            pdf_params = [
                CBCParameter(**p, userVerified=True, readFrom="pdf_text")
                for p in raw
            ]
            core = sum(p.name in CORE_NAMES for p in pdf_params)

            if core >= MIN_OCR_PARAMS:
                logger.info("PDF text extraction: %d values", len(pdf_params))
                return CBCPipelineResult(
                    success=True,
                    parameters=pdf_params,
                    ocrText=pdf_text,
                    engine="pdf_text",
                    **pdf_patient,
                )

            logger.info(
                "PDF text gave only %d core CBC values - reading it as an image",
                core,
            )

        if page_png is None:
            import pypdfium2 as pdfium

            pdf = pdfium.PdfDocument(image_bytes)
            try:
                import io

                buf = io.BytesIO()
                pdf[0].render(scale=200 / 72).to_pil().save(buf, format="PNG")
                page_png = buf.getvalue()
            finally:
                pdf.close()

        image_bytes = page_png

    # =========================================================
    # STEP 1 — OCR
    # =========================================================

    if CBC_ENGINE in ("auto", "ocr"):

        try:

            (
                ocr_params,
                ocr_text,
                ocr_patient,
            ) = _run_ocr(image_bytes)

            core = sum(
                p.name in CORE_NAMES
                for p in ocr_params
            )

            # OCR is considered sufficient.
            if (
                core >= MIN_OCR_PARAMS
                or CBC_ENGINE == "ocr"
            ):

                return CBCPipelineResult(
                    success=bool(ocr_params),
                    parameters=ocr_params,
                    ocrText=ocr_text,
                    engine="ocr",
                    **ocr_patient,
                    error=(
                        None
                        if ocr_params
                        else "No CBC values found in the image."
                    ),
                )

            logger.info(
                "OCR found only %d core CBC values - "
                "trying vision model",
                core,
            )

        except Exception as exc:

            logger.exception(
                "PaddleOCR CBC extraction failed"
            )

            errors.append(
                f"OCR: {exc}"
            )

    # =========================================================
    # STEP 2 — VISION MODEL FALLBACK
    # =========================================================

    try:

        (
            params,
            text,
            patient,
        ) = _run_vlm(image_bytes)

        return CBCPipelineResult(
            success=bool(params),
            parameters=params,
            ocrText=text,
            engine="vlm",
            patientSex=(
                patient["patientSex"]
                or ocr_patient.get("patientSex")
            ),
            patientAge=(
                patient["patientAge"]
                or ocr_patient.get("patientAge")
            ),
            reportDate=(
                patient["reportDate"]
                or ocr_patient.get("reportDate")
            ),
            error=(
                None
                if params
                else "No CBC values found in the image."
            ),
        )

    except Exception as exc:

        errors.append(str(exc))

        # =====================================================
        # OCR FALLBACK
        # =====================================================

        if ocr_params:

            return CBCPipelineResult(
                success=True,
                parameters=ocr_params,
                ocrText=ocr_text,
                engine="ocr",
                error=None,
                **ocr_patient,
            )

        return CBCPipelineResult(
            success=False,
            parameters=[],
            ocrText=ocr_text,
            error="; ".join(errors),
        )