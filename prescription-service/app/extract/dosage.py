"""
Advanced dosage extraction for handwritten prescriptions.
"""

from __future__ import annotations

import re

# ---------------------------------------------------------
# Dosage Units
# ---------------------------------------------------------

DOSAGE_UNITS = (
    "mg",
    "mcg",
    "g",
    "gm",
    "ml",
    "iu",
    "units",
    "tablet",
    "tablets",
    "tab",
    "tabs",
    "capsule",
    "capsules",
    "cap",
    "caps",
    "drop",
    "drops",
    "puff",
    "spray",
)

# ---------------------------------------------------------
# 500 mg
# 5 ml
# 2 tablets
# ---------------------------------------------------------

DOSAGE_PATTERN = re.compile(
    rf"\b(\d+(?:\.\d+)?)\s*({'|'.join(DOSAGE_UNITS)})\b",
    re.IGNORECASE,
)

# ---------------------------------------------------------
# Brand strengths
#
# Dolo 650
# Pantocid 40
# Augmentin 625
# Met XL 25
# ---------------------------------------------------------

STRENGTH_PATTERN = re.compile(
    r"\b([A-Za-z][A-Za-z0-9+\-]*)\s+(\d{2,4})\b"
)

# ---------------------------------------------------------
# Tablet count
#
# 1 tab
# 2 caps
# ---------------------------------------------------------

COUNT_PATTERN = re.compile(
    r"\b(\d+)\s*(tab|tabs|tablet|tablets|cap|caps|capsule|capsules)\b",
    re.IGNORECASE,
)

# ---------------------------------------------------------
# Normalize units
# ---------------------------------------------------------

UNIT_MAP = {

    "tab": "tablet",

    "tabs": "tablets",

    "tablet": "tablet",

    "tablets": "tablets",

    "cap": "capsule",

    "caps": "capsules",

    "capsule": "capsule",

    "capsules": "capsules",

    "gm": "g",

    "units": "units",

    "drop": "drops",

    "drops": "drops",

    "spray": "spray",

    "puff": "puff",
}


# ---------------------------------------------------------

def normalize_dosage(value: str) -> str:

    value = value.strip()

    match = DOSAGE_PATTERN.search(value)

    if match:

        amount = match.group(1)

        unit = match.group(2).lower()

        unit = UNIT_MAP.get(unit, unit)

        return f"{amount} {unit}"

    return value


# ---------------------------------------------------------

def extract_dosage_from_text(
    text: str,
) -> str | None:

    if not text:

        return None

    match = DOSAGE_PATTERN.search(text)

    if match:

        return normalize_dosage(match.group(0))

    match = COUNT_PATTERN.search(text)

    if match:

        amount = match.group(1)

        unit = UNIT_MAP.get(

            match.group(2).lower(),

            match.group(2),

        )

        return f"{amount} {unit}"

    return None


# ---------------------------------------------------------

def extract_strength_from_name(
    medicine_name: str,
) -> str | None:

    if not medicine_name:

        return None

    match = STRENGTH_PATTERN.search(

        medicine_name,

    )

    if not match:

        return None

    strength = match.group(2)

    return f"{strength} mg"


# ---------------------------------------------------------

def extract_dosage_near_medicine(

    line: str,

    medicine_name: str,

) -> str | None:

    dosage = extract_dosage_from_text(

        line,

    )

    if dosage:

        return dosage

    dosage = extract_strength_from_name(

        medicine_name,

    )

    if dosage:

        return dosage

    return None


# ---------------------------------------------------------

def extract_all_dosages(

    text: str,

) -> list[str]:

    results = []

    seen = set()

    for match in DOSAGE_PATTERN.finditer(text):

        value = normalize_dosage(

            match.group(0),

        )

        if value not in seen:

            seen.add(value)

            results.append(value)

    return results