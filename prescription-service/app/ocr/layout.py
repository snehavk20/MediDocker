"""
OCR Layout Reconstruction

Groups PaddleOCR bounding boxes into logical prescription lines.

Input:
    OCRLine objects from PaddleOCR

Output:
    Reconstructed text lines preserving reading order.

This greatly improves downstream medicine extraction.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List

import numpy as np

from app.ocr.paddle_ocr import OCRLine


# ---------------------------------------------------------
# Output dataclass
# ---------------------------------------------------------

@dataclass
class TextLine:
    text: str
    confidence: float
    bbox: list[list[float]]
    words: list[OCRLine]


# ---------------------------------------------------------
# Bounding box helpers
# ---------------------------------------------------------

def bbox_top(box):
    return min(p[1] for p in box)


def bbox_bottom(box):
    return max(p[1] for p in box)


def bbox_left(box):
    return min(p[0] for p in box)


def bbox_right(box):
    return max(p[0] for p in box)


def bbox_height(box):
    return bbox_bottom(box) - bbox_top(box)


def bbox_center_y(box):
    return (bbox_top(box) + bbox_bottom(box)) / 2


# ---------------------------------------------------------
# Merge Bounding Boxes
# ---------------------------------------------------------

def merge_boxes(boxes):

    xs = []
    ys = []

    for box in boxes:
        for x, y in box:
            xs.append(x)
            ys.append(y)

    return [
        [min(xs), min(ys)],
        [max(xs), min(ys)],
        [max(xs), max(ys)],
        [min(xs), max(ys)],
    ]


# ---------------------------------------------------------
# Estimate average text height
# ---------------------------------------------------------

def average_height(words: List[OCRLine]):

    heights = [
        bbox_height(w.bbox)
        for w in words
        if w.bbox is not None
    ]

    if not heights:
        return 20

    return float(np.median(heights))


# ---------------------------------------------------------
# Sort OCR boxes
# ---------------------------------------------------------

def sort_reading_order(words: List[OCRLine]):

    avg_height = average_height(words)

    return sorted(
      words,
      key=lambda w: (
        round(bbox_center_y(w.bbox) / (avg_height * 0.5)),
        bbox_left(w.bbox),
     ),
    )


# ---------------------------------------------------------
# Cluster words into lines
# ---------------------------------------------------------

def cluster_lines(words: List[OCRLine]) -> list[list[OCRLine]]:

    if not words:
        return []

    words = sorted(
        words,
        key=lambda w: (
            bbox_top(w.bbox),
            bbox_left(w.bbox),
        ),
    )

    avg_height = average_height(words)

    vertical_threshold = avg_height * 0.45

    clusters = []

    current = [words[0]]

    current_y = bbox_center_y(words[0].bbox)

    for word in words[1:]:

        cy = bbox_center_y(word.bbox)

        if abs(cy - current_y) <= vertical_threshold:

            current.append(word)

            current_y = (
                current_y * (len(current)-1) + cy
            ) / len(current)

        else:

            clusters.append(current)

            current = [word]

            current_y = cy

    clusters.append(current)

    return clusters

# ---------------------------------------------------------
# Sort words inside line
# ---------------------------------------------------------

def sort_line(words: list[OCRLine]):

    return sorted(
        words,
        key=lambda w: bbox_left(w.bbox),
    )


# ---------------------------------------------------------
# Merge OCR words
# ---------------------------------------------------------

def merge_line(words: list[OCRLine]) -> list[TextLine]:

    words = sort_line(words)

    if not words:
        return []

    groups = []

    current = [words[0]]

    previous_right = bbox_right(words[0].bbox)

    avg_height = average_height(words)

    horizontal_gap = avg_height * 3.5

    for word in words[1:]:

        left = bbox_left(word.bbox)

        if left - previous_right > horizontal_gap:

            groups.append(current)

            current = [word]

        else:

            current.append(word)

        previous_right = bbox_right(word.bbox)

    groups.append(current)

    output = []

    for group in groups:

        text = " ".join(
            w.text.strip()
            for w in group
        )

        confidence = float(
            np.mean(
                [w.confidence for w in group]
            )
        )

        bbox = merge_boxes(
            [w.bbox for w in group]
        )

        output.append(

            TextLine(
                text=text,
                confidence=confidence,
                bbox=bbox,
                words=group,
            )

        )

    return output


# ---------------------------------------------------------
# Remove duplicate reconstructed lines
# ---------------------------------------------------------

def deduplicate(lines: list[TextLine]):

    seen = set()

    output = []

    for line in lines:

        key = line.text.lower().strip()

        if key in seen:
            continue

        seen.add(key)

        output.append(line)

    return output

# ---------------------------------------------------------
# Public API
# ---------------------------------------------------------
def reconstruct_lines(
    words: list[OCRLine],
) -> list[TextLine]:

    if not words:
        return []

    clusters = cluster_lines(words)

    reconstructed = []

    for cluster in clusters:

        reconstructed.extend(
            merge_line(cluster)
        )

    reconstructed = deduplicate(reconstructed)

    reconstructed.sort(
        key=lambda l: bbox_top(l.bbox)
    )
    print("\n===== Reconstructed Lines =====")

    for line in reconstructed:
      print(line.text)


    return reconstructed
    
