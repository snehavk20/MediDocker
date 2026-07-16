"""
Medicine Candidate Detector

Filters OCR lines and keeps only lines that are
likely to contain medicine names.

This dramatically reduces false positives before
NER and RxNorm.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.ocr.layout import TextLine
from app.normalize.fuzzy_match import get_medicine_dictionary

# ---------------------------------------------------------
# Dataclass
# ---------------------------------------------------------

@dataclass
class CandidateLine:

    text: str

    confidence: float

    score: float

    reasons: list[str]


# ---------------------------------------------------------
# Medicine prefixes
# ---------------------------------------------------------

MEDICINE_PREFIXES = {

    "tab",
    "tablet",

    "cap",
    "capsule",

    "inj",
    "injection",

    "syp",
    "syrup",

    "cream",

    "ointment",

    "oint",

    "drop",

    "drops",

    "gel",

    "powder",

    "spray",

}


# ---------------------------------------------------------
# Reject words
# ---------------------------------------------------------

STOPWORDS = {

    "age",

    "sex",

    "male",

    "female",

    "bp",

    "pulse",

    "weight",

    "height",

    "diagnosis",

    "review",

    "review after",

    "signature",

    "doctor",

    "dr",

    "follow",

    "followup",

    "follow-up",

    "complaint",

    "history",

    "advice",

    "investigation",

    "blood",

    "sugar",

    "pressure",

    "temperature",

    "date",

    "name",

    "patient",

    "hospital",

    "clinic",

    "food",

    "before food",

    "after food",

    "morning",

    "night",

    "afternoon",

}


# ---------------------------------------------------------
# Dosage patterns
# ---------------------------------------------------------

DOSAGE_PATTERN = re.compile(

    r"\b\d+\s*(mg|mcg|ml|g|iu|units?)\b",

    re.I,

)

NUMBER_PATTERN = re.compile(

    r"\b\d{2,4}\b"

)

FREQUENCY_PATTERN = re.compile(

    r"\b("
    r"[01]-[01]-[01]|"
    r"od|bd|tid|tds|qid|bid|hs|sos|prn|stat"
    r")\b",
    re.I,

)

MEDICINE_WITH_NUMBER = re.compile(

    r"[A-Za-z]{3,}\d{2,4}"

)


# ---------------------------------------------------------
# Score a line
# ---------------------------------------------------------

def score_line(line: TextLine) -> CandidateLine:

    text = line.text.strip()

    lower = text.lower()

    score = 0.0

    reasons = []

    # -----------------------------------------

    # Reject obvious stopwords

    # -----------------------------------------

    for stop in STOPWORDS:

        if stop in lower:

            score -= 5

            reasons.append(f"stopword:{stop}")

    # -----------------------------------------

    # Prefix

    # -----------------------------------------

    words = re.findall(r"[A-Za-z]+", lower)

    if any(word in MEDICINE_PREFIXES for word in words):
        score += 5
        reasons.append("medicine_prefix")

    # -----------------------------------------

    # Dosage

    # -----------------------------------------

    if DOSAGE_PATTERN.search(lower):

        score += 4

        reasons.append("dosage")

    # -----------------------------------------

    # 650 etc

    # -----------------------------------------

    if NUMBER_PATTERN.fullmatch(lower.strip()):
        score -= 4
        reasons.append("number_only")

    # -----------------------------------------

    # Dolo650

    # -----------------------------------------

    if MEDICINE_WITH_NUMBER.search(text):

        score += 4

        reasons.append("medicine_with_strength")

    # -----------------------------------------

    # Frequency

    # -----------------------------------------

    if FREQUENCY_PATTERN.search(lower):

        score += 2

        reasons.append("frequency")

    # -----------------------------------------

    # Short medicine-like token

    # -----------------------------------------

    tokens = [

        t

        for t in re.findall(

            r"[A-Za-z]+",

            text,

        )

        if len(t) >= 3

    ]

    if tokens:

        score += 1

    # ---------------------------------------------------------
    # Dictionary Match (NEW)
    # ---------------------------------------------------------

    dictionary = get_medicine_dictionary()

    for token in tokens:

       normalized = dictionary.normalize(
         token,
         threshold=70,
    )

       if normalized:

          score += 6

          reasons.append("dictionary_match")

          break    

    # -----------------------------------------

    # Long paragraph?

    # -----------------------------------------

    if len(tokens) > 8:

        score -= 3

        reasons.append("paragraph")

    # -----------------------------------------

    # Confidence

    # -----------------------------------------

    score += line.confidence * 2

    return CandidateLine(

        text=line.text,

        confidence=line.confidence,

        score=score,

        reasons=reasons,

    )


# ---------------------------------------------------------
# Main API
# ---------------------------------------------------------

def detect_candidate_lines(

    lines: list[TextLine],

    threshold: float = 2.5,

) -> list[CandidateLine]:

    output = []

    for line in lines:

        candidate = score_line(line)

        if candidate.score >= threshold:

            output.append(candidate)

    output.sort(

        key=lambda x: x.score,

        reverse=True,

    )

    return output