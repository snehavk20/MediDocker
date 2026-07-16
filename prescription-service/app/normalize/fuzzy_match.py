"""
Advanced Medicine Normalization Engine

Pipeline

OCR Candidate
      │
      ▼
Cleaning
      │
      ▼
OCR Error Correction
      │
      ▼
Strength Removal
      │
      ▼
Dictionary Search
      │
      ▼
Multi RapidFuzz Scoring
      │
      ▼
Confidence Fusion
"""

from __future__ import annotations

import json
import re

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from unittest import result

from rapidfuzz import fuzz
from rapidfuzz import process

from app.config import get_settings


# ----------------------------------------------------------
# Data Classes
# ----------------------------------------------------------

@dataclass(slots=True)
class MedicineEntry:

    brand: str

    generic: str

    purpose: str

    aliases: list[str]


@dataclass(slots=True)
class NormalizedMedicine:

    brand: str

    generic: str

    purpose: str

    match_score: float

    original_name: str

    matched_key: str


# ----------------------------------------------------------
# OCR Corrections
# ----------------------------------------------------------

OCR_CORRECTIONS = {

    "0": "o",

    "1": "l",

    "5": "s",

    "8": "b",

}


# ----------------------------------------------------------
# Medicine Prefixes
# ----------------------------------------------------------

PREFIXES = {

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

}


# ----------------------------------------------------------
# Remove Strength

# Dolo650

# Pan40

# Augmentin625

# ----------------------------------------------------------

STRENGTH_PATTERN = re.compile(

    r"(\d{2,4})(mg|mcg|ml|g)?([a-z]{1,3})?$",

    re.I,

)


# ----------------------------------------------------------
# Remove punctuation
# ----------------------------------------------------------

PUNCT = re.compile(

    r"[^a-zA-Z0-9 ]"

)
# ----------------------------------------------------------
# Common OCR corrections
# ----------------------------------------------------------

COMMON_MEDICINE_FIXES = {
    "pan4o": "pan40",
    "do1o": "dolo",
    "doio": "dolo",
    "do10": "dolo",
    "augmentln": "augmentin",
    "augmentlm": "augmentin",
    "arnox": "amox",
    "clavui": "clavu",
    "clavu1": "clavul",
    "ornz": "orni",
}


# ----------------------------------------------------------
# Normalize spaces
# ----------------------------------------------------------

def _normalize_spaces(text: str) -> str:
    return " ".join(text.split())


# ----------------------------------------------------------
# Remove punctuation
# ----------------------------------------------------------

def _remove_punctuation(text: str) -> str:
    return PUNCT.sub(" ", text)


# ----------------------------------------------------------
# Remove medicine prefixes
# ----------------------------------------------------------

def _remove_prefix(text: str) -> str:

    words = text.split()

    if not words:
        return text

    if words[0] in PREFIXES:
        words = words[1:]

    return " ".join(words)


# ----------------------------------------------------------
# Remove dosage suffix
# ----------------------------------------------------------

def _remove_strength(text: str) -> str:
    """
    Examples

    Dolo650
        ↓
    Dolo

    Pan40
        ↓
    Pan

    Augmentin625
        ↓
    Augmentin
    """

    text = STRENGTH_PATTERN.sub("", text)

    text = re.sub(
        r"\b\d+\s*(mg|mcg|ml|g)\b",
        "",
        text,
        flags=re.I,
    )

    return text.strip()


# ----------------------------------------------------------
# OCR correction
# ----------------------------------------------------------

def _correct_ocr_errors(text: str) -> str:
    """
    Correct only OCR mistakes inside alphabetic words.

    We intentionally do NOT replace digits in medicine
    strengths such as 650 or 500.
    """

    words = []

    for token in text.split():

        # leave numeric tokens unchanged
        if token.isdigit():
            words.append(token)
            continue

        chars = []

        for c in token:

            if c in OCR_CORRECTIONS:

                # keep digits if token contains mostly digits
                digit_count = sum(ch.isdigit() for ch in token)

                if digit_count >= len(token) // 2:
                    chars.append(c)
                else:
                    chars.append(OCR_CORRECTIONS[c])

            else:
                chars.append(c)

        words.append("".join(chars))

    return " ".join(words)


# ----------------------------------------------------------
# Apply known medicine fixes
# ----------------------------------------------------------

def _apply_dictionary_fixes(text: str) -> str:

    words = []

    for token in text.split():

        token = COMMON_MEDICINE_FIXES.get(token, token)

        words.append(token)

    return " ".join(words)


# ----------------------------------------------------------
# Final cleaning pipeline
# ----------------------------------------------------------

def clean_medicine_name(raw: str) -> str:
    """
    Convert noisy OCR text into a canonical string suitable
    for fuzzy matching.

    Examples
    --------
    Tab. Augmentin-625
        -> augmentin

    Cap Dolo650
        -> dolo

    Pan4O
        -> pan40

    TAB PARACETAMOL 500 MG
        -> paracetamol
    """

    if not raw:
        return ""

    text = raw.lower().strip()

    text = _remove_punctuation(text)

    text = _normalize_spaces(text)

    text = _remove_prefix(text)

    text = _correct_ocr_errors(text)

    text = _apply_dictionary_fixes(text)

    text = _remove_strength(text)

    text = _normalize_spaces(text)

    return text

# ----------------------------------------------------------
# Individual similarity scorers
# ----------------------------------------------------------

def _ratio_score(query: str, candidate: str) -> float:
    return float(fuzz.ratio(query, candidate))


def _partial_score(query: str, candidate: str) -> float:
    return float(fuzz.partial_ratio(query, candidate))


def _token_sort_score(query: str, candidate: str) -> float:
    return float(fuzz.token_sort_ratio(query, candidate))


def _token_set_score(query: str, candidate: str) -> float:
    return float(fuzz.token_set_ratio(query, candidate))


def _wratio_score(query: str, candidate: str) -> float:
    return float(fuzz.WRatio(query, candidate))


# ----------------------------------------------------------
# Prefix bonus
# ----------------------------------------------------------

def _prefix_bonus(query: str, candidate: str) -> float:

    if not query or not candidate:
        return 0

    count = 0

    for a, b in zip(query, candidate):

        if a == b:
            count += 1
        else:
            break

    return min(count * 3, 18)


# ----------------------------------------------------------
# Suffix bonus
# ----------------------------------------------------------

def _suffix_bonus(query: str, candidate: str) -> float:

    if not query or not candidate:
        return 0

    count = 0

    for a, b in zip(query[::-1], candidate[::-1]):

        if a == b:
            count += 1
        else:
            break

    return min(count * 2, 10)


# ----------------------------------------------------------
# Length similarity
# ----------------------------------------------------------

def _length_bonus(query: str, candidate: str) -> float:

    diff = abs(len(query) - len(candidate))

    if diff == 0:
        return 5

    if diff == 1:
        return 4

    if diff == 2:
        return 2

    return 0


# ----------------------------------------------------------
# Combined score
# ----------------------------------------------------------

def combined_similarity(query: str, candidate: str) -> float:
    """
    Compute a weighted similarity score.

    Returns a value roughly in the range 0–100.
    """

    wratio = _wratio_score(query, candidate)

    ratio = _ratio_score(query, candidate)

    partial = _partial_score(query, candidate)

    token_sort = _token_sort_score(query, candidate)

    token_set = _token_set_score(query, candidate)

    prefix = _prefix_bonus(query, candidate)

    suffix = _suffix_bonus(query, candidate)

    length = _length_bonus(query, candidate)

    base = (
    wratio*0.35 +
    ratio*0.20 +
    partial*0.15 +
    token_sort*0.15 +
    token_set*0.15
)

    bonus = min(
    prefix +
    suffix +
    length,
    10,
)

    return min(base+bonus,100)


# ----------------------------------------------------------
# Top candidate search
# ----------------------------------------------------------

def best_dictionary_match(
    query: str,
    candidates: list[str],
):
    """
    Returns:
        (candidate, score)

    or

        None
    """

    if not query:
        return None

    best_name = None

    best_score = 0.0

    for candidate in candidates:

        score = combined_similarity(
            query,
            candidate,
        )

        if score > best_score:

            best_score = score

            best_name = candidate

    if best_name is None:
        return None

    return best_name, best_score
# ----------------------------------------------------------
# Medicine Dictionary
# ----------------------------------------------------------

class MedicineDictionary:

    """
    High-performance searchable medicine dictionary.

    Creates indexes for

        • Brand names
        • Generic names
        • Aliases

    so lookup is O(1) before fuzzy matching.
    """

    def __init__(self, path: Path):

        self.entries: list[MedicineEntry] = []

        self.brand_index: dict[str, MedicineEntry] = {}

        self.generic_index: dict[str, MedicineEntry] = {}

        self.alias_index: dict[str, MedicineEntry] = {}

        self.search_keys: list[str] = []

        self.lookup: dict[str, MedicineEntry] = {}

        self._load(path)

    # ------------------------------------------------------

    def _normalize(self, text: str) -> str:

        return clean_medicine_name(text)

    # ------------------------------------------------------

    def _register(
        self,
        key: str,
        entry: MedicineEntry,
    ):

        key = self._normalize(key)

        if not key:
            return

        if key not in self.lookup:

            self.lookup[key] = entry

            self.search_keys.append(key)

    # ------------------------------------------------------

    def _load(self, path: Path):

        if not path.exists():

            raise FileNotFoundError(path)

        with open(
            path,
            encoding="utf-8",
        ) as f:

            data = json.load(f)

        for item in data:

            entry = MedicineEntry(

                brand=item["brand"],

                generic=item["generic"],

                purpose=item["purpose"],

                aliases=item.get("aliases", []),

            )

            self.entries.append(entry)

            # ---------------------------------------------

            brand = self._normalize(entry.brand)

            self.brand_index[brand] = entry

            self._register(entry.brand, entry)

            # ---------------------------------------------

            generic = self._normalize(entry.generic)

            self.generic_index[generic] = entry

            self._register(entry.generic, entry)

            # ---------------------------------------------

            for alias in entry.aliases:

                alias = self._normalize(alias)

                self.alias_index[alias] = entry

                self._register(alias, entry)

    # ------------------------------------------------------

    def exact_match(
        self,
        name: str,
    ) -> MedicineEntry | None:

        key = self._normalize(name)

        if key in self.brand_index:
            return self.brand_index[key]

        if key in self.generic_index:
            return self.generic_index[key]

        if key in self.alias_index:
            return self.alias_index[key]

        return None

    # ------------------------------------------------------

    def fuzzy_match(
        self,
        name: str,
    ):

        query = self._normalize(name)

        result = best_dictionary_match(

            query,

            self.search_keys,

        )

        if result is None:

            return None

        key, score = result

        entry = self.lookup[key]

        return entry, score

    # ------------------------------------------------------

    def get_purpose_for_generic(
        self,
        generic: str,
    ) -> str | None:

        key = self._normalize(generic)

        if key in self.generic_index:

            return self.generic_index[key].purpose

        return None

    # ------------------------------------------------------

    def __len__(self):
     return len(self.entries)

# ----------------------------------------------------------
# Public API
# ----------------------------------------------------------

    def normalize(
        self,
        raw_name: str,
        threshold: float | None = None,
    ) -> NormalizedMedicine | None:

        settings = get_settings()

        if threshold is None:
            threshold = settings.fuzzy_match_threshold

        if not raw_name:
            return None

        cleaned = clean_medicine_name(raw_name)

        if not cleaned:
            return None

    # --------------------------------------------------
    # Exact lookup
    # --------------------------------------------------

        exact = self.exact_match(cleaned)

        if exact is not None:
           return NormalizedMedicine(
             brand=exact.brand,
             generic=exact.generic,
             purpose=exact.purpose,
             match_score=100.0,
             original_name=raw_name,
             matched_key=cleaned,
        )

    # --------------------------------------------------
    # Fuzzy lookup
    # --------------------------------------------------

        result = self.fuzzy_match(cleaned)

        # ---------------------------------------
        # Try prefixes if full word fails
        # ---------------------------------------

        if result is None:

            for length in range(len(cleaned), 3, -1):

                result = self.fuzzy_match(cleaned[:length])

                if result is not None:
                    break

        if result is None:
            return None

        entry, score = result

        if score < threshold:
            return None

        return NormalizedMedicine(
         brand=entry.brand,
         generic=entry.generic,
         purpose=entry.purpose,
         match_score=round(score, 2),
         original_name=raw_name,
         matched_key=cleaned,
    )

@lru_cache
def get_medicine_dictionary() -> MedicineDictionary:

    settings = get_settings()

    return MedicineDictionary(
        settings.medicine_dict_path
    )