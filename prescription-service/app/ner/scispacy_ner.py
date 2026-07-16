"""
SciSpacy biomedical NER.

Role in pipeline

Candidate Detector
        │
        ▼
RapidFuzz
        │
        ▼
RxNorm
        │
        ▼
SciSpacy Validation
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from app.config import get_settings


# ---------------------------------------------------------
# Entity
# ---------------------------------------------------------

@dataclass(slots=True)
class NEREntity:

    text: str

    label: str

    start: int

    end: int

    source: str = "scispacy"

    confidence: float = 1.0


# ---------------------------------------------------------
# SciSpacy
# ---------------------------------------------------------

class SciSpacyNER:

    def __init__(self):

        self._nlp: Any = None

        self.settings = get_settings()

        self.minimum_length = 3

        self.maximum_length = 40

        self.stop_words = {

            "tab",
            "tablet",
            "tablets",
            "cap",
            "capsule",
            "capsules",
            "cream",
            "gel",
            "ointment",
            "syrup",
            "drop",
            "drops",
            "morning",
            "afternoon",
            "night",
            "before",
            "after",
            "food",
            "daily",
            "week",
            "weeks",
            "month",
            "months",
            "pain",
            "fever",
            "blood",
            "water",
            "eye",
            "left",
            "right",
            "hand",
            "body",
            "review",
            "review after",
            "signature",
            "doctor",
            "patient",
        }

    # -----------------------------------------------------

    def _load(self):

        if self._nlp is not None:

            return self._nlp

        import spacy

        try:

            self._nlp = spacy.load(

                self.settings.scispacy_model

            )

        except OSError:

            self._nlp = spacy.load(

                "en_core_sci_sm"

            )

        return self._nlp

    # -----------------------------------------------------

    @staticmethod
    def _clean(text: str) -> str:

        text = text.strip()

        text = re.sub(r"\s+", " ", text)

        return text

    # -----------------------------------------------------

    def _valid(self, text: str) -> bool:

        text = self._clean(text)

        if not text:

            return False

        if len(text) < self.minimum_length:

            return False

        if len(text) > self.maximum_length:

            return False

        if text.lower() in self.stop_words:

            return False

        if text.isdigit():

            return False

        if re.fullmatch(r"[0-9./-]+", text):

            return False

        if re.fullmatch(r"[A-Za-z]", text):

            return False

        return True

    # -----------------------------------------------------

    def extract_medicines(

        self,

        text: str,

    ) -> list[NEREntity]:

        if not text.strip():

            return []

        doc = self._load()(text)

        entities: list[NEREntity] = []

        seen = set()

        for ent in doc.ents:

            if (

                ent.label_

                not in self.settings.medicine_entity_labels

            ):

                continue

            value = self._clean(ent.text)

            if not self._valid(value):

                continue

            key = value.lower()

            if key in seen:

                continue

            seen.add(key)

            entities.append(

                NEREntity(

                    text=value,

                    label=ent.label_,

                    start=ent.start_char,

                    end=ent.end_char,

                    source="scispacy",

                    confidence=0.90,

                )

            )

        entities.sort(

            key=lambda x: x.start

        )

        return entities

    # -----------------------------------------------------

    def validate(

        self,

        medicine: str,

    ) -> bool:

        """
        Returns True if SciSpacy
        recognizes this as
        a biomedical entity.
        """

        result = self.extract_medicines(

            medicine

        )

        return len(result) > 0


# ---------------------------------------------------------

@lru_cache(maxsize=1)

def get_scispacy_ner():

    return SciSpacyNER()