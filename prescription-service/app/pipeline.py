"""
Production Prescription Processing Pipeline

Flow:
Image
    ↓
Preprocessing
    ↓
PaddleOCR
    ↓
Layout Reconstruction
    ↓
Candidate Detection
    ↓
Medicine Extraction
    ↓
SciSpacy Validation
    ↓
BioBERT Supplement
    ↓
RapidFuzz Normalization
    ↓
RxNorm Verification
    ↓
Purpose Resolution
    ↓
Confidence Fusion
    ↓
Final JSON
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.preprocess.image import preprocess_prescription_image
from app.ocr.paddle_ocr import OCRResult, get_ocr_service
from app.ocr.layout import reconstruct_lines

from app.extract.candidate_detector import detect_candidate_lines
from app.extract.medicines import (
    RawMedicine,
    extract_medicines_from_text,
    deduplicate_medicines,
)

from app.ner.scispacy_ner import get_scispacy_ner
from app.ner.biobert_ner import get_biobert_ner

from app.normalize.fuzzy_match import get_medicine_dictionary

from app.enrich.rxnorm import get_rxnorm_client
from app.enrich.purpose import resolve_purpose

from app.normalize.fuzzy_match import get_medicine_dictionary

# ==========================================================
# OUTPUT MODELS
# ==========================================================

@dataclass
class MedicineResult:
    medicine: str
    genericName: str
    dosage: str
    frequency: str
    purpose: str
    confidence: float
    rxnormVerified: bool


@dataclass
class PipelineResult:
    success: bool
    confidence: int
    medicines: list[MedicineResult]
    ocrText: str
    ocrConfidence: float
    error: str | None = None


# ==========================================================
# PIPELINE CONSTANTS
# ==========================================================

MIN_DISPLAY_CONFIDENCE = 0.45

NER_BONUS = 0.10
FUZZY_BONUS = 0.20
RXNORM_BONUS = 0.15


# ==========================================================
# SINGLETON HELPERS
# ==========================================================

ocr = get_ocr_service

dictionary = get_medicine_dictionary

rxnorm = get_rxnorm_client

scispacy = get_scispacy_ner

biobert = get_biobert_ner
# ==========================================================
# OCR STAGE
# ==========================================================

def _ocr_stage(image_bytes: bytes) -> tuple[OCRResult, float]:
    """
    Execute image preprocessing and OCR.
    """

    processed = preprocess_prescription_image(
        image_bytes
    )

    result = ocr().extract(
        processed
    )

    return result, result.confidence


# ==========================================================
# OCR VALIDATION
# ==========================================================

def _validate_ocr(
    result: OCRResult,
) -> None:
    """
    Validate OCR output before proceeding.
    """

    if result is None:
        raise RuntimeError(
            "OCR returned no result."
        )

    if not result.full_text.strip():
        raise RuntimeError(
            "No readable prescription text detected."
        )


# ==========================================================
# LAYOUT RECONSTRUCTION
# ==========================================================

def _layout_stage(
    ocr_result: OCRResult,
):

    print("\n===== OCR Words =====")

    for word in ocr_result.words:
        print(
            f"{word.text:20}"
            f"x={min(p[0] for p in word.bbox):.0f} "
            f"y={min(p[1] for p in word.bbox):.0f}"
        )

    reconstructed_lines = reconstruct_lines(
        ocr_result.words
    )

    print("\n===== Reconstructed Lines =====")
    for line in reconstructed_lines:
        print(line.text)

    return reconstructed_lines


# ==========================================================
# CANDIDATE DETECTION
# ==========================================================

def _candidate_stage(
    reconstructed_lines,
):
    """
    Detect probable medicine lines.
    """

    return detect_candidate_lines(
        reconstructed_lines
    )


# ==========================================================
# COMPLETE OCR PIPELINE
# ==========================================================

def _run_ocr_pipeline(
    image_bytes: bytes,
):
    """
    Image
        ↓
    Preprocessing
        ↓
    PaddleOCR
        ↓
    Layout Reconstruction
        ↓
    Candidate Detection
    """

    ocr_result, confidence = _ocr_stage(
        image_bytes
    )

    _validate_ocr(
        ocr_result
    )

    reconstructed_lines = _layout_stage(
        ocr_result
    )

    candidate_lines = _candidate_stage(
        reconstructed_lines
    )
    print("===== Candidate Lines =====")
    print(candidate_lines)

    return (
        ocr_result,
        reconstructed_lines,
        candidate_lines,
        confidence,
    )
# ==========================================================
# MEDICINE EXTRACTION
# ==========================================================

def _medicine_stage(
    full_text: str,
    candidate_lines,
    ocr_confidence: float,
) -> list[RawMedicine]:
    """
    Convert OCR text into structured medicine objects.
    """

    medicines = extract_medicines_from_text(
        text=full_text,
        candidate_lines=candidate_lines,
        ner_entities=[],
        ocr_confidence=ocr_confidence,
    )
    print("===== Raw Medicines =====")
    print(medicines)

    medicines = deduplicate_medicines(
        medicines
    )
    dictionary = get_medicine_dictionary()
    print(dictionary.normalize("Enzgflam"))
    print(dictionary.normalize("Enzgflam Mi"))
    print(dictionary.normalize("Enzoflam"))

    return medicines


# ==========================================================
# EXTRACTION PIPELINE
# ==========================================================

def _run_extraction_pipeline(
    ocr_result: OCRResult,
    candidate_lines,
    ocr_confidence: float,
) -> list[RawMedicine]:
    """
    Candidate Detection
            ↓
    Medicine Extraction
            ↓
    Deduplication
    """

    medicines = _medicine_stage(
        full_text=ocr_result.full_text,
        candidate_lines=candidate_lines,
        ocr_confidence=ocr_confidence,
    )

    return medicines
# ==========================================================
# NER VALIDATION
# ==========================================================

def _ner_stage(
    text: str,
):
    """
    Run biomedical NER.

    SciSpacy is primary.
    BioBERT supplements missing entities.
    """

    primary = []

    try:
        primary = scispacy().extract_medicines(text)
    except Exception:
        primary = []

    try:
        entities = biobert().supplement(
            text,
            primary,
        )
    except Exception:
        entities = primary

    return entities


# ==========================================================
# VALIDATE EXTRACTED MEDICINES
# ==========================================================

def _validate_medicines(
    medicines: list[RawMedicine],
    entities,
) -> list[RawMedicine]:
    """
    Increase confidence for medicines confirmed
    by biomedical NER.
    """

    for medicine in medicines:

        name = medicine.name.lower()

        for entity in entities:

            entity_name = entity.text.lower()

            if (
                entity_name == name
                or entity_name in name
                or name in entity_name
            ):

                medicine.confidence = min(
                    1.0,
                    medicine.confidence + NER_BONUS,
                )

                if entity.source not in medicine.ner_sources:
                    medicine.ner_sources.append(
                        entity.source
                    )

                break

    return medicines


# ==========================================================
# COMPLETE NER PIPELINE
# ==========================================================

def _run_ner_pipeline(
    text: str,
    medicines: list[RawMedicine],
) -> list[RawMedicine]:
    """
    Medicine Extraction
            ↓
    SciSpacy
            ↓
    BioBERT
            ↓
    Confidence Update
    """

    entities = _ner_stage(
        text
    )

    medicines = _validate_medicines(
        medicines,
        entities,
    )

    return medicines

# ==========================================================
# NORMALIZATION STAGE
# ==========================================================

def _normalize_stage(
    medicines: list[RawMedicine],
):
    """
    Normalize medicine names using
    the medicine dictionary.
    """

    med_dictionary = dictionary()

    normalized = []

    for medicine in medicines:

        result = med_dictionary.normalize(
            medicine.name
        )

        normalized.append(
            (
                medicine,
                result,
            )
        )

    return normalized


# ==========================================================
# RXNORM VERIFICATION
# ==========================================================

def _rxnorm_stage(
    normalized_records,
):
    """
    Verify normalized medicines using RxNorm.
    """

    client = rxnorm()

    verified = []

    cache = {}

    for raw, normalized in normalized_records:

        rx_result = None

        if normalized is not None:

            key = normalized.brand.lower()

            if key in cache:

                rx_result = cache[key]

            else:

                try:

                    rx_result = client.verify(
                        normalized.brand
                    )

                except Exception:

                    rx_result = None

                cache[key] = rx_result

        verified.append(
            (
                raw,
                normalized,
                rx_result,
            )
        )

    return verified


# ==========================================================
# PURPOSE RESOLUTION
# ==========================================================

def _purpose_stage(
    verified_records,
):
    """
    Resolve medicine purpose.
    """

    med_dictionary = dictionary()

    enriched = []

    for raw, normalized, rx_result in verified_records:

        purpose = resolve_purpose(

            normalized,

            rx_result,

            med_dictionary,

        )

        enriched.append(

            (
                raw,
                normalized,
                rx_result,
                purpose,
            )

        )

    return enriched


# ==========================================================
# COMPLETE ENRICHMENT PIPELINE
# ==========================================================

def _run_enrichment_pipeline(
    medicines: list[RawMedicine],
):
    """
    Medicines
        ↓
    RapidFuzz
        ↓
    RxNorm
        ↓
    Purpose
    """

    normalized = _normalize_stage(
        medicines
    )

    verified = _rxnorm_stage(
        normalized
    )

    return _purpose_stage(
        verified
    )
# ==========================================================
# BUILD MEDICINE RESULT
# ==========================================================

def _build_result(
    raw: RawMedicine,
    normalized,
    rx_result,
    purpose: str,
) -> MedicineResult:
    """
    Convert enriched medicine into final API model.
    """

    medicine_name = raw.name
    generic_name = raw.name
    verified = False

    confidence = raw.confidence

    # -------------------------
    # Dictionary normalization
    # -------------------------
    if normalized is not None:

        medicine_name = normalized.brand
        generic_name = normalized.generic or medicine_name

        confidence += (
            normalized.match_score / 100
        ) * FUZZY_BONUS

    # -------------------------
    # RxNorm verification
    # -------------------------
    if rx_result is not None and rx_result.verified:

        verified = True

        generic_name = (
            rx_result.generic_name
            or generic_name
        )

        confidence += (
            rx_result.confidence / 100
        ) * RXNORM_BONUS

    confidence = min(
        round(confidence, 3),
        1.0,
    )

    return MedicineResult(

        medicine=medicine_name,

        genericName=generic_name,

        dosage=raw.dosage
        or "Not specified",

        frequency=raw.frequency
        or "Not specified",

        purpose=purpose,

        confidence=confidence,

        rxnormVerified=verified,
    )


# ==========================================================
# BUILD FINAL RESULTS
# ==========================================================

def _build_results(
    enriched_records,
) -> list[MedicineResult]:
    """
    Convert enriched records into API results.
    """

    results = []

    for (
        raw,
        normalized,
        rx_result,
        purpose,
    ) in enriched_records:

        results.append(

            _build_result(

                raw,

                normalized,

                rx_result,

                purpose,

            )

        )

    return results


# ==========================================================
# FILTER & DEDUPLICATE
# ==========================================================

def _finalize_results(
    medicines: list[MedicineResult],
) -> list[MedicineResult]:
    """
    Remove duplicates and
    low-confidence medicines.
    """

    medicines.sort(
        key=lambda m: m.confidence,
        reverse=True,
    )

    final = []
    seen = set()

    for medicine in medicines:

        key = medicine.medicine.lower()

        if key in seen:
            continue

        if medicine.confidence < MIN_DISPLAY_CONFIDENCE:
            continue

        seen.add(key)

        final.append(medicine)

    return final
# ==========================================================
# MAIN PIPELINE
# ==========================================================

def run_prescription_pipeline(
    image_bytes: bytes,
) -> PipelineResult:
    """
    Execute the complete prescription extraction pipeline.
    """

    try:

        # --------------------------------------------------
        # OCR
        # --------------------------------------------------

        (
            ocr_result,
            reconstructed_lines,
            candidate_lines,
            ocr_confidence,
        ) = _run_ocr_pipeline(
            image_bytes
        )

        # --------------------------------------------------
        # Medicine Extraction
        # --------------------------------------------------

        medicines = _run_extraction_pipeline(
            ocr_result=ocr_result,
            candidate_lines=candidate_lines,
            ocr_confidence=ocr_confidence,
        )

        # --------------------------------------------------
        # NER Validation
        # --------------------------------------------------

        medicines = _run_ner_pipeline(
            ocr_result.full_text,
            medicines,
        )

        # --------------------------------------------------
        # Dictionary + RxNorm + Purpose
        # --------------------------------------------------

        enriched = _run_enrichment_pipeline(
            medicines
        )

        # --------------------------------------------------
        # Build Final Results
        # --------------------------------------------------

        results = _build_results(
            enriched
        )

        results = _finalize_results(
            results
        )

        # --------------------------------------------------
        # Pipeline Result
        # --------------------------------------------------

        return PipelineResult(

            success=len(results) > 0,

            confidence=_overall_confidence(
                ocr_confidence,
                results,
            ),

            medicines=results,

            ocrText=ocr_result.full_text,

            ocrConfidence=round(
                ocr_confidence,
                3,
            ),

            error=None if results else
            "No medicines detected.",

        )

    except Exception as exc:

        return PipelineResult(

            success=False,

            confidence=0,

            medicines=[],

            ocrText="",

            ocrConfidence=0.0,

            error=str(exc),

        )
# ==========================================================
# OVERALL PIPELINE CONFIDENCE
# ==========================================================

def _overall_confidence(
    ocr_confidence: float,
    medicines: list[MedicineResult],
) -> int:
    """
    Compute overall pipeline confidence.

    Weighting:
        OCR         : 35%
        Medicines   : 65%
    """

    if not medicines:
        return int(
            round(
                ocr_confidence * 100
            )
        )

    medicine_score = (
        sum(
            medicine.confidence
            for medicine in medicines
        )
        / len(medicines)
    )

    overall = (

        ocr_confidence * 0.35

        +

        medicine_score * 0.65

    )

    overall = max(
        0.0,
        min(
            overall,
            1.0,
        ),
    )

    return int(
        round(
            overall * 100
        )
    )


# ==========================================================
# HEALTH CHECK
# ==========================================================

def pipeline_ready() -> bool:
    """
    Verify that all pipeline components
    can be initialized successfully.
    """

    try:

        dictionary()

        rxnorm()

        scispacy()

        biobert()

        ocr()

        return True

    except Exception:

        return False