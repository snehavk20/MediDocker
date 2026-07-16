"""
Advanced prescription frequency extraction.
"""

from __future__ import annotations

import re

# ---------------------------------------------------------
# Standard abbreviations
# ---------------------------------------------------------

FREQUENCY_MAP = {
    "od": "Once daily",
    "bd": "Twice daily",
    "bid": "Twice daily",
    "tds": "Three times daily",
    "tid": "Three times daily",
    "qid": "Four times daily",
    "qid.": "Four times daily",
    "qid": "Four times daily",
    "hs": "At bedtime",
    "sos": "As needed",
    "prn": "As needed",
    "stat": "Immediately",
    "ac": "Before meals",
    "pc": "After meals",
    "qam": "Every morning",
    "qpm": "Every evening",
}

# ---------------------------------------------------------
# 1-0-1 / 0-1-1 / 1-1-1
# ---------------------------------------------------------

NUMERIC_PATTERN = re.compile(
    r"\b([01])[-/]([01])[-/]([01])\b"
)

# ---------------------------------------------------------
# Half tablet
#
# 1/2-0-1
# ---------------------------------------------------------

HALF_PATTERN = re.compile(
    r"\b(1/2|0\.5)-([01])-([01])\b",
    re.IGNORECASE,
)

# ---------------------------------------------------------
# OD BD TDS etc.
# ---------------------------------------------------------

WORD_PATTERN = re.compile(
    r"\b(OD|BD|BID|TDS|TID|QID|HS|SOS|PRN|STAT|AC|PC|QAM|QPM)\b",
    re.IGNORECASE,
)

# ---------------------------------------------------------
# Every X hours
# ---------------------------------------------------------

HOURLY_PATTERN = re.compile(
    r"\b(?:Q|EVERY)\s*(\d{1,2})\s*(H|HR|HRS|HOUR|HOURS)\b",
    re.IGNORECASE,
)

# ---------------------------------------------------------
# Daily wording
# ---------------------------------------------------------

TEXT_PATTERN = re.compile(
    r"(once daily|twice daily|three times daily|four times daily|once weekly)",
    re.IGNORECASE,
)

# ---------------------------------------------------------

def _numeric_to_text(m: str, a: str, e: str) -> str:

    slots = []

    if m != "0":
        slots.append("morning")

    if a != "0":
        slots.append("afternoon")

    if e != "0":
        slots.append("evening")

    if not slots:
        return "Not specified"

    if len(slots) == 1:
        return f"Once daily ({slots[0]})"

    if len(slots) == 2:
        return f"Twice daily ({' & '.join(slots)})"

    return "Three times daily"

# ---------------------------------------------------------

def extract_frequency(text: str) -> str | None:

    if not text:
        return None

    text = text.strip()

    # ----------------------------
    # Half tablet schedule
    # ----------------------------

    match = HALF_PATTERN.search(text)

    if match:
        return "Half tablet in morning"

    # ----------------------------
    # 1-0-1
    # ----------------------------

    match = NUMERIC_PATTERN.search(text)

    if match:
        return _numeric_to_text(
            match.group(1),
            match.group(2),
            match.group(3),
        )

    # ----------------------------
    # OD BD etc.
    # ----------------------------

    match = WORD_PATTERN.search(text)

    if match:

        key = match.group(1).lower()

        return FREQUENCY_MAP.get(
            key,
            match.group(1).upper(),
        )

    # ----------------------------
    # Every 6 hours
    # ----------------------------

    match = HOURLY_PATTERN.search(text)

    if match:

        return f"Every {match.group(1)} hours"

    # ----------------------------
    # Plain English
    # ----------------------------

    match = TEXT_PATTERN.search(text)

    if match:

        return match.group(1).title()

    return None

# ---------------------------------------------------------

def extract_all_frequencies(text: str) -> list[str]:

    frequencies = []

    seen = set()

    for pattern in (
        NUMERIC_PATTERN,
        HALF_PATTERN,
        WORD_PATTERN,
        HOURLY_PATTERN,
        TEXT_PATTERN,
    ):

        for match in pattern.finditer(text):

            value = extract_frequency(match.group(0))

            if value and value not in seen:

                seen.add(value)

                frequencies.append(value)

    return frequencies