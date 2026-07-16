"""
Production PaddleOCR Service
Optimized for handwritten prescription simplification.

Pipeline:

Image
   ↓
PaddleOCR
   ↓
Duplicate box removal
   ↓
Bounding-box clustering
   ↓
Reading-order reconstruction
   ↓
OCR normalization
   ↓
Confidence scoring
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import re
import numpy as np

from app.config import get_settings
from app.preprocess.image import PreprocessedImage


# ==========================================================
# OCR DATA STRUCTURES
# ==========================================================

@dataclass
class OCRLine:
    text: str
    confidence: float
    bbox: list[list[float]]


@dataclass
class OCRResult:
    full_text: str
    reconstructed_lines: list[str]
    words: list[OCRLine]
    confidence: float


# ==========================================================
# OCR SERVICE
# ==========================================================

class PaddleOCRService:

    def __init__(self):

        self.settings = get_settings()
        self.engine = None

    # ------------------------------------------------------
    # Lazy Loading
    # ------------------------------------------------------

    def _load_engine(self):

        if self.engine is not None:
            return self.engine

        from paddleocr import PaddleOCR

        self.engine = PaddleOCR(
            use_angle_cls=self.settings.paddle_use_angle_cls,

            lang=self.settings.paddle_lang,

            use_gpu=self.settings.paddle_use_gpu,

            det=True,

            rec=True,

            cls=True,

            # Better handwritten detection
            det_db_thresh=0.20,

            det_db_box_thresh=0.25,

            det_db_unclip_ratio=2.2,

            show_log=False,
        )

        return self.engine

    # ======================================================
    # TEXT CLEANING
    # ======================================================

    def _clean_text(self, text: str) -> str:

        if not text:
            return ""

        text = text.strip()

        # Replace OCR separators
        text = (
            text.replace("|", " ")
                .replace("_", " ")
                .replace("•", " ")
                .replace("·", " ")
                .replace("…", " ")
        )

        # Remove repeated punctuation
        text = re.sub(r"[.,]{2,}", ".", text)

        # Remove strange OCR symbols
        text = re.sub(
            r"[^A-Za-z0-9\s\-\+\./()]",
            " ",
            text,
        )

        # Collapse spaces
        text = re.sub(r"\s+", " ", text).strip()

        return text

    # ======================================================
    # MEDICINE OCR NORMALIZATION
    # ======================================================

    def _normalize_word(self, word: str) -> str:
        """
        Fix common handwritten OCR mistakes.

        Only applied to alphabetic medicine tokens.
        """

        if len(word) < 3:
            return word

        alpha = sum(c.isalpha() for c in word)

        if alpha < len(word) * 0.6:
            return word

        replacements = {
            "0": "O",
            "1": "l",
            "5": "S",
        }

        corrected = ""

        for ch in word:
            corrected += replacements.get(ch, ch)

        corrected = corrected.replace("rn", "m")
        corrected = corrected.replace("vv", "w")

        return corrected
    
        # ======================================================
    # BOUNDING BOX UTILITIES
    # ======================================================

    def _bbox_area(self, bbox: list[list[float]]) -> float:
        """
        Approximate bounding box area.
        """
        xs = [p[0] for p in bbox]
        ys = [p[1] for p in bbox]

        width = max(xs) - min(xs)
        height = max(ys) - min(ys)

        return max(width, 1) * max(height, 1)

    def _bbox_center(self, bbox: list[list[float]]) -> tuple[float, float]:
        xs = [p[0] for p in bbox]
        ys = [p[1] for p in bbox]

        return (
            sum(xs) / len(xs),
            sum(ys) / len(ys),
        )

    def _bbox_rect(self, bbox: list[list[float]]) -> tuple[float, float, float, float]:
        xs = [p[0] for p in bbox]
        ys = [p[1] for p in bbox]

        return (
            min(xs),
            min(ys),
            max(xs),
            max(ys),
        )

    # ======================================================
    # IOU CALCULATION
    # ======================================================

    def _iou(
        self,
        bbox1: list[list[float]],
        bbox2: list[list[float]],
    ) -> float:
        """
        Intersection-over-Union between two OCR boxes.
        """

        x1_min, y1_min, x1_max, y1_max = self._bbox_rect(bbox1)
        x2_min, y2_min, x2_max, y2_max = self._bbox_rect(bbox2)

        inter_left = max(x1_min, x2_min)
        inter_top = max(y1_min, y2_min)
        inter_right = min(x1_max, x2_max)
        inter_bottom = min(y1_max, y2_max)

        if inter_right <= inter_left or inter_bottom <= inter_top:
            return 0.0

        intersection = (
            (inter_right - inter_left)
            * (inter_bottom - inter_top)
        )

        area1 = (x1_max - x1_min) * (y1_max - y1_min)
        area2 = (x2_max - x2_min) * (y2_max - y2_min)

        union = area1 + area2 - intersection

        if union <= 0:
            return 0.0

        return intersection / union

    # ======================================================
    # REMOVE DUPLICATE OCR BOXES
    # ======================================================

    def _remove_duplicate_boxes(
        self,
        items: list,
        overlap_threshold: float = 0.60,
    ) -> list:
        """
        PaddleOCR occasionally detects the same handwritten
        medicine twice with slightly shifted boxes.

        Keep only the highest-confidence detection.
        """

        if not items:
            return []

        items = sorted(
            items,
            key=lambda x: float(x[1][1]),
            reverse=True,
        )

        filtered: list = []

        for candidate in items:

            candidate_box = candidate[0]
            keep = True

            for accepted in filtered:

                accepted_box = accepted[0]

                if self._iou(candidate_box, accepted_box) >= overlap_threshold:
                    keep = False
                    break

            if keep:
                filtered.append(candidate)

        return filtered
    
        # ======================================================
    # LINE CLUSTERING
    # ======================================================

    def _cluster_lines(self, items: list) -> list[list]:
        """
        Cluster OCR words into prescription lines using the
        vertical centre of each bounding box.

        Returns
        -------
        [
            [item,item,item],
            [item,item],
            ...
        ]
        """

        if not items:
            return []

        # sort by vertical position
        items = sorted(
            items,
            key=lambda x: self._bbox_center(x[0])[1]
        )

        lines = []

        current_line = []

        current_y = None

        for item in items:

            _, cy = self._bbox_center(item[0])

            x1, y1, x2, y2 = self._bbox_rect(item[0])

            height = y2 - y1

            tolerance = max(12, height * 0.60)

            if current_line == []:

                current_line.append(item)

                current_y = cy

                continue

            if abs(cy - current_y) <= tolerance:

                current_line.append(item)

                current_y = (current_y + cy) / 2

            else:

                lines.append(current_line)

                current_line = [item]

                current_y = cy

        if current_line:

            lines.append(current_line)

        return lines


    # ======================================================
    # SORT INSIDE EACH LINE
    # ======================================================

    def _sort_inside_line(
        self,
        line: list,
    ) -> list:

        return sorted(
            line,
            key=lambda x: self._bbox_center(x[0])[0]
        )


    # ======================================================
    # RECONSTRUCT LINES
    # ======================================================

    def _reconstruct_lines(
        self,
        items: list,
    ) -> tuple[list[str], list[OCRLine], float]:
        """
        Converts OCR detections into readable prescription lines.

        Output example

        Tab Dolo 650 BD
        Cap Augmentin 625 TDS
        Pantocid 40 OD
        """

        clustered = self._cluster_lines(items)

        reconstructed = []

        words = []

        confidences = []

        for line in clustered:

            line = self._sort_inside_line(line)

            tokens = []

            for item in line:

                bbox = item[0]

                text, score = item[1]

                text = self._clean_text(text)

                text = self._normalize_word(text)

                if not text:
                    continue

                score = float(score)

                if score < self.settings.ocr_min_confidence:
                    continue

                tokens.append(text)

                confidences.append(score)

                words.append(
                    OCRLine(
                        text=text,
                        confidence=score,
                        bbox=bbox,
                    )
                )

            if tokens:

                reconstructed.append(" ".join(tokens))

        avg_conf = (
            sum(confidences) / len(confidences)
            if confidences else 0.0
        )

        return reconstructed, words, avg_conf
    
        # ======================================================
    # OCR SINGLE IMAGE
    # ======================================================

    def _ocr_image(
        self,
        image: np.ndarray,
    ) -> OCRResult:

        engine = self._load_engine()

        result = engine.ocr(image, cls=True)

        if not result:
            return OCRResult(
                full_text="",
                reconstructed_lines=[],
                words=[],
                confidence=0.0,
            )

        raw_items = []

        for page in result:

            if not page:
                continue

            raw_items.extend(page)

        # Remove overlapping duplicate detections
        raw_items = self._remove_duplicate_boxes(raw_items)

        reconstructed_lines, words, confidence = self._reconstruct_lines(raw_items)

        full_text = "\n".join(reconstructed_lines)

        return OCRResult(
            full_text=full_text,
            reconstructed_lines=reconstructed_lines,
            words=words,
            confidence=confidence,
        )
    
    def _ocr_with_horizontal_crops(self, image):

        h, w = image.shape[:2]

        step = h // 4

        all_words = []

        for y in range(0, h, step):

            crop = image[y:min(y + step + 150, h), :]

            result = self._ocr_image(crop)

            all_words.extend(result.words)

        return all_words

    # ======================================================
    # OCR RESULT SCORING
    # ======================================================

    def _score_result(
        self,
        result: OCRResult,
    ) -> float:
        """
        Weighted scoring used to select the best OCR output
        among enhanced / sharpened / binary images.
        """

        if not result.words:
            return 0.0

        medicine_like = 0

        for word in result.words:

            token = word.text.lower()

            # likely medicine token
            if (
                len(token) >= 4
                and any(c.isalpha() for c in token)
            ):
                medicine_like += 1

        confidence_score = result.confidence * 0.55
        medicine_score = medicine_like * 0.30
        coverage_score = len(result.words) * 0.15

        return (
            confidence_score
            + medicine_score
            + coverage_score
        )

    # ======================================================
    # PUBLIC ENTRY
    # ======================================================

    def extract(
        self,
        images: PreprocessedImage,
    ) -> OCRResult:
        """
        Run OCR on multiple preprocessed images and
        automatically choose the best output.

        Order:
            1. enhanced
            2. sharpened
            3. binary
        """

        candidates = []

        if images.original is not None:

            result = self._ocr_image(images.original)

            crop_words = self._ocr_with_horizontal_crops(
                images.original
            )

            # Merge crop OCR
            result.words.extend(crop_words)

            # -----------------------------
            # Remove duplicate OCR words
            # -----------------------------
            unique = {}

            for word in result.words:

                key = (
                    word.text.lower(),
                    round(min(p[0] for p in word.bbox) / 20),
                    round(min(p[1] for p in word.bbox) / 20),
                )

                if key not in unique:
                    unique[key] = word

            result.words = list(unique.values())

            # -----------------------------
            # Reconstruct text
            # -----------------------------
            from app.ocr.layout import reconstruct_lines

            lines = reconstruct_lines(result.words)

            result.reconstructed_lines = [
                line.text
                for line in lines
            ]

            result.full_text = "\n".join(result.reconstructed_lines)

            candidates.append(result)

        if images.enhanced is not None:

            result = self._ocr_image(images.enhanced)

            print("\n===== Enhanced OCR =====")
            for w in result.words:
                print(w.text)

            candidates.append(result)

        if images.sharpened is not None:

             result = self._ocr_image(images.sharpened)

             print("\n===== Sharpened OCR =====")
             for w in result.words:
                 print(w.text)

             candidates.append(result)

        if images.binary is not None:

             result = self._ocr_image(images.binary)

             print("\n===== Binary OCR =====")
             for w in result.words:
                print(w.text)

             candidates.append(result)

        if not candidates:
            return OCRResult(
                full_text="",
                reconstructed_lines=[],
                words=[],
                confidence=0.0,
            )

        # -----------------------------------------------------
        # Merge OCR results from all preprocessing variants
        # -----------------------------------------------------

        merged_words: list[OCRLine] = []
        seen: dict[tuple, OCRLine] = {}

        for result in candidates:

            for word in result.words:

                key = (
                    word.text.lower().strip(),
                    round(min(p[0] for p in word.bbox) / 8),
                    round(min(p[1] for p in word.bbox) / 8),
                )

                existing = seen.get(key)

                if existing is None or word.confidence > existing.confidence:
                    seen[key] = word

        merged_words = list(seen.values())

        # Preserve reading order
        merged_words.sort(
            key=lambda w: (
                min(p[1] for p in w.bbox),
                min(p[0] for p in w.bbox),
            )
        )

        full_text = "\n".join(
            word.text
            for word in merged_words
        )

        avg_confidence = (
            sum(w.confidence for w in merged_words) / len(merged_words)
            if merged_words
            else 0.0
        )

        return OCRResult(
            full_text=full_text,
            reconstructed_lines=[],
            words=merged_words,
            confidence=avg_confidence,
        )


# ==========================================================
# SINGLETON
# ==========================================================

@lru_cache(maxsize=1)
def get_ocr_service() -> PaddleOCRService:
    return PaddleOCRService()