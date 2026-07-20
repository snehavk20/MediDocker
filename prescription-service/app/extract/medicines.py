"""
Medicine extraction engine.

Pipeline

OCR
    ↓
Candidate Detection
    ↓
Dictionary Normalization
    ↓
RapidFuzz Matching
    ↓
RxNorm Verification
    ↓
NER Fusion (SciSpacy + BioBERT)
    ↓
Dosage/Frequency Association
    ↓
Confidence Scoring
    ↓
Deduplication
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

from cv2 import threshold
from rapidfuzz import fuzz

from app.extract.dosage import (
    DOSAGE_PATTERN,
    extract_dosage_from_text,
    extract_dosage_near_medicine,
)

from app.extract.frequency import extract_frequency

from app.normalize.fuzzy_match import (
    get_medicine_dictionary,
)

from app.ner.scispacy_ner import NEREntity


# ---------------------------------------------------------
# Cached dictionary
# ---------------------------------------------------------

@lru_cache(maxsize=1)
def _dictionary():
    return get_medicine_dictionary()


# ---------------------------------------------------------
# Data model
# ---------------------------------------------------------

@dataclass
class RawMedicine:
    name: str

    dosage: str | None = None

    frequency: str | None = None

    source_line: str = ""

    confidence: float = 0.0

    ner_sources: list[str] = field(default_factory=list)

    fuzzy_score: float = 0.0

    verified: bool = False


# ---------------------------------------------------------
# Regex
# ---------------------------------------------------------

MEDICINE_FORM_PATTERN = re.compile(
    r"\b("
    r"tab|tablet|cap|capsule|"
    r"syr|syrup|inj|injection|"
    r"cream|ointment|gel|"
    r"drops?|spray|lotion|"
    r"respule|respules|"
    r"powder|solution|"
    r"mouthwash|paint"
    r")\b",
    re.IGNORECASE,
)

DOSAGE_HINT_PATTERN = re.compile(
    r"\b\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|%)\b",
    re.IGNORECASE,
)

SCHEDULE_PATTERN = re.compile(
    r"\b([01]-[01]-[01])\b",
    re.IGNORECASE,
)

ALPHA_PATTERN = re.compile(r"[A-Za-z]+")

TOKEN_PATTERN = re.compile(
    r"[A-Za-z0-9][A-Za-z0-9.+/-]*"
)

FORM_WORDS = {

    "tab",
    "tablet",

    "cap",
    "capsule",

    "inj",
    "injection",

    "syr",
    "syrup",

    "gel",
    "cream",
    "ointment",

    "drop",
    "drops",

    "spray",
    "respule",
    "respules",

    "solution",
    "paint",
    "powder",
    "adv",
    "ad",
    "gum",
    "syp",
}

FREQUENCY_WORDS = {

    "od",
    "bd",
    "bid",
    "tds",
    "tid",
    "qid",

    "hs",
    "sos",
    "prn",

    "stat",

    "ac",
    "pc",
}
NON_MEDICINE_WORDS = {

    # Prescription headers

    "rx",
    "prescription",
    "doctor",
    "dr",
    "patient",
    "name",
    "age",
    "sex",
    "gender",

    "date",
    "address",

    "hospital",
    "clinic",
    "centre",
    "center",

    "phone",
    "mobile",
    "email",

    "signature",
    "sign",

    "review",
    "follow",
    "followup",
    "next",

    "history",
    "diagnosis",
    "complaint",
    "complaints",

    "before",
    "after",
    "meal",
    "meals",
    "food",

    "morning",
    "afternoon",
    "evening",
    "night",

    "daily",
    "week",
    "weeks",
    "month",
    "months",

    "continue",
    "stop",
    "repeat",
}

def _clean_name(text: str) -> str:

    text = text.lower()

    text = re.sub(
        MEDICINE_FORM_PATTERN,
        "",
        text,
    )

    text = re.sub(
        r"[^\w\s+-]",
        " ",
        text,
    )

    text = re.sub(
        r"\s+",
        " ",
        text,
    )

    return text.strip()


def _contains_real_word(text: str) -> bool:

    return any(

        token.isalpha()

        and len(token) >= 3

        for token in text.split()

    )


def _is_noise(text: str) -> bool:

    if not text:

        return True

    text = text.lower().strip()

    if len(text) < 3:

        return True

    if len(text) > 40:

        return True

    tokens = text.split()

    if all(token in NON_MEDICINE_WORDS for token in tokens):

        return True

    if not _contains_real_word(text):

        return True

    return False


def _line_context(

    full_text: str,

    start: int,

    end: int,

) -> str:

    left = full_text.rfind("\n", 0, start)

    right = full_text.find("\n", end)

    if left == -1:
        left = 0

    if right == -1:
        right = len(full_text)

    return full_text[left:right].strip()

# ---------------------------------------------------------
# Candidate Extraction
# ---------------------------------------------------------

def _candidate_tokens(line: str) -> list[str]:
    """
    Extract OCR tokens while preserving medicine names such as

        Dolo 650
        Pantocid 40
        Augmentin 625 Duo
    """
    line = re.sub(
        r'(?i)(tab|cap|adv|inj|syp|gel|cream|ointment)\.',
        r'\1 ',
        line,
    )

    return TOKEN_PATTERN.findall(line)


def _candidate_from_line(
    line: str,
) -> str | None:

    tokens = _candidate_tokens(line)

    if not tokens:
        return None

    candidate = []

    for index, token in enumerate(tokens):

        lower = token.lower().strip(".")

        # ignore dosage form at beginning
        if lower in FORM_WORDS and not candidate:
            continue

        # stop at schedule
        if lower in FREQUENCY_WORDS:
            break

        if SCHEDULE_PATTERN.match(token):
            break

        # stop after dosage if medicine already collected
        if DOSAGE_HINT_PATTERN.match(token) and candidate:
            break

        # ignore first isolated number
        if token.isdigit() and not candidate:
            continue

        candidate.append(token)

        if len(candidate) >= 4:
            break

    if not candidate:
        return None

    name = _clean_name(" ".join(candidate))

    if _is_noise(name):
        return None

    return name

# ---------------------------------------------------------
# Dictionary Matching
# ---------------------------------------------------------

def _dictionary_match(
    candidate: str,
    threshold: int = 90,
):

    dictionary = _dictionary()
    candidate = re.sub(
        r'^(s?tab\.?|adv\.?|ad\.?|cap\.?)',
        '',
        candidate,
        flags=re.I,
    ).strip()

    return dictionary.normalize(
        candidate,
        threshold=threshold,
    )

def _exact_dictionary_match(
    candidate: str,
):

    dictionary = _dictionary()

    key = candidate.lower().strip()

    if hasattr(dictionary, "exact_match"):

        return dictionary.exact_match(key)

    return None

def _normalize_candidate(
    candidate: str,
):

    if _is_noise(candidate):
        return None
    if len(candidate) < 4:
        return None

    if candidate.isdigit():
        return None

    if sum(c.isalpha() for c in candidate) < 3:
        return None
    
    letters = len(re.sub(r"[^A-Za-z]", "", candidate))
    threshold = 92 if letters <= 5 else 88

    exact = _exact_dictionary_match(candidate)

    if exact:

        return exact.brand, 100.0

    # from app.config import get_settings

    # settings = get_settings()

    # threshold = max(
    # threshold,
    # settings.fuzzy_match_threshold,
    # )
    if candidate.lower().startswith(("tab", "cap", "adv")):
        local_threshold = 75
    else:
        local_threshold = threshold

    print("Trying:", candidate)
    normalized = _dictionary_match(
        candidate,
        threshold=local_threshold,
    )

    print("Matched:", normalized)

    if normalized is None:
        return None
    return (
      normalized.brand,
      normalized.match_score,
    )

def _extract_candidate_from_line(
    line: str,
):

    raw = _candidate_from_line(line)

    if raw is None:
        return None

    result = _normalize_candidate(raw)

    if result is None:
        brand = raw
        score = 60
    else:
        brand, score = result

    return RawMedicine(

        name=brand,

        dosage=extract_dosage_near_medicine(
            line,
            brand,
        ),

        frequency=extract_frequency(
            line,
        ),

        source_line=line,

        confidence=0.0,

        fuzzy_score=score,

        verified=False,

        ner_sources=["candidate"],
    )

def _extract_candidates_from_line(
    line: str,
) -> list[RawMedicine]:

    medicines = []
    seen = set()

    tokens = _candidate_tokens(line)

    # DEBUG
    print("\nLINE:", line)
    print("TOKENS:", tokens)

    for i in range(len(tokens)):
        print(f"i={i}, token={tokens[i]}")

        candidates = [
            tokens[i],
        ]

        if i + 1 < len(tokens):
            candidates.append(
                tokens[i] + " " + tokens[i + 1]
            )

        if i + 2 < len(tokens):
            candidates.append(
                tokens[i]
                + " "
                + tokens[i + 1]
                + " "
                + tokens[i + 2]
            ) 
        candidates = sorted(
        candidates,
        key=len,
        reverse=True,
)

        for candidate in candidates:
            clean = re.sub(r"^(tab|adv|ad|cap)\.?\s*", "", candidate, flags=re.I).strip().lower()
            if len(candidate.replace(" ", "")) <= 1:
                continue
            if clean in FORM_WORDS:
                continue

            letters = re.sub(r"[^A-Za-z]", "", clean)

            if len(letters) < 4:
                continue

            clean_lower = clean.lower()

            if any(
                w in clean_lower
                for w in (
                    "meal",
                    "meals",
                    "massage",
                    "massoge",
                    "before",
                    "after",
                    "week",
                    "days",
                )
            ):
                continue
            print("Trying:", candidate)
            result = _normalize_candidate(candidate)

            if result is None:
                continue

            brand, score = result
            if score < 75:
                continue

            if brand.lower() in seen:
                continue

            seen.add(brand.lower())

            medicines.append(

                RawMedicine(
                    name=brand,
                    dosage=extract_dosage_near_medicine(
                        line,
                        brand,
                    ),
                    frequency=extract_frequency(line),
                    source_line=line,
                    confidence=0.0,
                    fuzzy_score=score,
                    verified=False,
                    ner_sources=["candidate"],
                )
                

        )    

    return medicines

# ---------------------------------------------------------
# NER Fusion
# ---------------------------------------------------------

def _match_ner_entity(
    medicine: RawMedicine,
    ner_entities: list[NEREntity],
) -> None:
    """
    Attach SciSpacy/BioBERT evidence to a detected medicine.
    """

    med_name = medicine.name.lower()

    for ent in ner_entities:

        entity = _clean_name(ent.text)

        if not entity:
            continue

        score = fuzz.token_sort_ratio(
            med_name,
            entity.lower(),
        )

        if score >= 90:

            medicine.ner_sources.append(ent.source)

            medicine.confidence += 0.18 * ent.confidence

            break


# ---------------------------------------------------------
# Confidence Scoring
# ---------------------------------------------------------

def _compute_confidence(
    medicine: RawMedicine,
    ocr_confidence: float,
):

    score = 0.0

    # -----------------------
    # OCR confidence
    # -----------------------

    score += ocr_confidence * 0.20

    # -----------------------
    # Fuzzy confidence
    # -----------------------

    score += (medicine.fuzzy_score / 100.0) * 0.35

    # -----------------------
    # Dosage present
    # -----------------------

    if medicine.dosage:

        score += 0.10

    # -----------------------
    # Frequency present
    # -----------------------

    if medicine.frequency:

        score += 0.08

    # -----------------------
    # NER evidence
    # -----------------------

    if "scispacy" in medicine.ner_sources:

        score += 0.15

    if "biobert" in medicine.ner_sources:

        score += 0.12

    # -----------------------
    # Candidate detector
    # -----------------------

    if "candidate" in medicine.ner_sources:

        score += 0.05

    # -----------------------
    # RxNorm verified
    # -----------------------

    if medicine.verified:

        score += 0.20

    medicine.confidence = round(
        min(score, 1.0),
        3
    )


# ---------------------------------------------------------
# NER Candidate Builder
# ---------------------------------------------------------

def _extract_from_ner(
    text: str,
    ner_entities: list[NEREntity],
    ocr_confidence: float,
) -> list[RawMedicine]:

    medicines: list[RawMedicine] = []

    for ent in ner_entities:

        name = _clean_name(ent.text)

        if _is_noise(name):
            continue

        normalized = _normalize_candidate(name)

        if normalized is None:
            continue

        brand, fuzzy_score = normalized

        line = _line_context(
            text,
            ent.start,
            ent.end,
        )

        med = RawMedicine(

            name=brand,

            dosage=extract_dosage_near_medicine(
                line,
                brand,
            ),

            frequency=extract_frequency(
                line,
            ),

            source_line=line,

            confidence=0.0,

            fuzzy_score=fuzzy_score,

            verified=False,

            ner_sources=[ent.source],
        )

        _compute_confidence(
            med,
            ocr_confidence,
        )

        medicines.append(med)

    return medicines


# ---------------------------------------------------------
# OCR Candidate Builder
# ---------------------------------------------------------

def _extract_from_lines(
    candidate_lines,
    ocr_confidence: float,
) -> list[RawMedicine]:

    medicines: list[RawMedicine] = []

    for line in candidate_lines:

        # Candidate detector may return strings or objects
        line_text = (
            line.text
            if hasattr(line, "text")
            else str(line)
        ).strip()

        if not line_text:
            continue

        candidates = _extract_candidates_from_line(line_text)

        if not candidates:
            continue

        for med in candidates:

            _compute_confidence(
                med,
                ocr_confidence,
            )

            medicines.append(med)

    return medicines

# ---------------------------------------------------------
# Merge Duplicate Medicines
# ---------------------------------------------------------

def deduplicate_medicines(
    medicines: list[RawMedicine],
) -> list[RawMedicine]:

    merged: dict[str, RawMedicine] = {}

    for med in medicines:

        key = _clean_name(med.name)

        if not key:
            continue

        existing = merged.get(key)

        if existing is None:
            merged[key] = med
            continue

        # Merge metadata
        if not existing.dosage and med.dosage:
            existing.dosage = med.dosage

        if not existing.frequency and med.frequency:
            existing.frequency = med.frequency

        existing.verified = existing.verified or med.verified

        existing.ner_sources = sorted(
            set(existing.ner_sources + med.ner_sources)
        )

        existing.fuzzy_score = max(
            existing.fuzzy_score,
            med.fuzzy_score,
        )

        # Keep highest confidence version
        if med.confidence > existing.confidence:

            merged[key] = med

        elif (
            abs(med.confidence - existing.confidence) < 2
            and len(med.name) > len(existing.name)
        ):

            merged[key] = med

    medicines = list(merged.values())

    medicines.sort(

        key=lambda x: (

            x.confidence,

            x.fuzzy_score,

            len(x.name),

        ),

        reverse=True,

    )

    return medicines

# ---------------------------------------------------------
# Public API
# ---------------------------------------------------------

def extract_medicines_from_text(
    text: str,
    ner_entities: list[NEREntity],
    ocr_confidence: float,
    candidate_lines,
) -> list[RawMedicine]:

    if not text.strip():

        return []

    medicines: list[RawMedicine] = []

    # --------------------------------------------------
    # OCR candidate detector
    # --------------------------------------------------

    medicines.extend(

    _extract_from_lines(

        candidate_lines,

        ocr_confidence,

    )

    )
    # --------------------------------------------------
    # SciSpacy / BioBERT candidates
    # --------------------------------------------------

    medicines.extend(

        _extract_from_ner(

            text,

            ner_entities,

            ocr_confidence,

        )

    )

    # --------------------------------------------------
    # Fuse NER evidence
    # --------------------------------------------------

    for medicine in medicines:

        _match_ner_entity(

            medicine,

            ner_entities,

        )

        _compute_confidence(

            medicine,

            ocr_confidence,

        )

    # --------------------------------------------------
    # Remove duplicates
    # --------------------------------------------------

    medicines = deduplicate_medicines(

        medicines,

    )

    # --------------------------------------------------
    # Reject weak predictions
    # --------------------------------------------------

    medicines = [

        med

        for med in medicines

        if (

            med.confidence >= 35

            or med.verified

            or "scispacy" in med.ner_sources

            or "biobert" in med.ner_sources

        )

    ]

    medicines.sort(

        key=lambda x: (

            x.verified,

            x.confidence,

            x.fuzzy_score,

        ),

        reverse=True,

    )

    return medicines