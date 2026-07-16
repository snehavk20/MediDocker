"""BioBERT-based NER — secondary validation and fallback layer."""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from app.config import get_settings
from app.ner.scispacy_ner import NEREntity


class BioBERTNER:
    """Transformer NER pipeline for biomedical entities."""

    def __init__(self) -> None:
        self._pipeline: Any = None
        self._settings = get_settings()

    def _load(self) -> Any:
        if self._pipeline is None:
            from transformers import pipeline

            self._pipeline = pipeline(
                "token-classification",
                model=self._settings.biobert_model,
                aggregation_strategy="simple",
                device=-1,
            )
        return self._pipeline

    def extract_medicines(self, text: str) -> list[NEREntity]:
        if not text.strip():
            return []

        ner = self._load()
        raw = ner(text)
        entities: list[NEREntity] = []

        for item in raw:
            label = item.get("entity_group") or item.get("entity") or ""
            label = label.replace("B-", "").replace("I-", "")
            if label not in self._settings.medicine_entity_labels:
                continue
            score = float(item.get("score", 0))
            if score < self._settings.biobert_confidence_threshold:
                continue
            word = (item.get("word") or "").strip()
            if not word or len(word) < 2:
                continue
            entities.append(
                NEREntity(
                    text=word,
                    label=label,
                    start=int(item.get("start", 0)),
                    end=int(item.get("end", 0)),
                    source="biobert",
                    confidence=score,
                )
            )

        return entities

    def supplement(
        self,
        text: str,
        primary: list[NEREntity],
    ) -> list[NEREntity]:
        """Add BioBERT entities not already covered by SciSpacy."""
        secondary = self.extract_medicines(text)
        if not primary:
            return secondary

        merged = list(primary)
        covered = {e.text.lower() for e in primary}

        for ent in secondary:
            key = ent.text.lower()
            if key in covered:
                continue
            if any(key in c or c in key for c in covered):
                continue
            merged.append(ent)
            covered.add(key)

        return merged


@lru_cache
def get_biobert_ner() -> BioBERTNER:
    return BioBERTNER()
