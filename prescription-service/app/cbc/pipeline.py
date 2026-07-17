from app.preprocess.image import preprocess_prescription_image
from app.ocr.paddle_ocr import get_ocr_service
from app.cbc.parser import parse_cbc_text
from app.cbc.schemas import CBCPipelineResult, CBCParameter

ocr = get_ocr_service


def run_cbc_pipeline(image_bytes: bytes) -> CBCPipelineResult:
    """
    CBC Processing Pipeline

    Image
        ↓
    Preprocess
        ↓
    PaddleOCR
        ↓
    Extract Text
        ↓
    Parse CBC Values
        ↓
    JSON
    """

    try:

        # -----------------------------
        # Image Preprocessing
        # -----------------------------
        processed = preprocess_prescription_image(
            image_bytes
        )

        # -----------------------------
        # OCR
        # -----------------------------
        ocr_result = ocr().extract(
            processed
        )

        if (
            ocr_result is None
            or not ocr_result.full_text.strip()
        ):
            return CBCPipelineResult(
                success=False,
                parameters=[],
                ocrText="",
                error="No readable CBC report detected."
            )

        # -----------------------------
        # Parse Parameters
        # -----------------------------
        parsed = parse_cbc_text(
            ocr_result.full_text
        )

        parameters = []

        for item in parsed["parameters"]:

            parameters.append(
                CBCParameter(
                    name=item["name"],
                    value=item["value"],
                    unit=item["unit"],
                )
            )

        return CBCPipelineResult(
            success=True,
            parameters=parameters,
            ocrText=ocr_result.full_text,
            error=None,
        )

    except Exception as exc:

        return CBCPipelineResult(
            success=False,
            parameters=[],
            ocrText="",
            error=str(exc),
        )