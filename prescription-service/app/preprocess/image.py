"""
Advanced OpenCV preprocessing for handwritten prescription OCR.

Pipeline

Image
 ↓
Resize
 ↓
Brightness Normalization
 ↓
Denoise
 ↓
Deskew
 ↓
CLAHE
 ↓
Sharpen
 ↓
Adaptive Threshold
 ↓
Morphological Cleanup
 ↓
Return Multiple OCR Variants
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np


# ---------------------------------------------------------
# Data Model
# ---------------------------------------------------------

@dataclass
class PreprocessedImage:
    enhanced: np.ndarray
    sharpened: np.ndarray
    binary: np.ndarray
    original: np.ndarray
    blur_score: float
    quality_score: float


# ---------------------------------------------------------
# Resize
# ---------------------------------------------------------

def _resize(gray: np.ndarray) -> np.ndarray:
    h, w = gray.shape

    longest = max(h, w)

    if longest < 1800:
        scale = 3.0

        gray = cv2.resize(
            gray,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_CUBIC,
        )

    return gray


# ---------------------------------------------------------
# Brightness normalization
# ---------------------------------------------------------

def _normalize(gray: np.ndarray) -> np.ndarray:
    return cv2.normalize(
        gray,
        None,
        0,
        255,
        cv2.NORM_MINMAX,
    )


# ---------------------------------------------------------
# Denoise
# ---------------------------------------------------------

def _denoise(gray: np.ndarray) -> np.ndarray:
    return cv2.fastNlMeansDenoising(
        gray,
        None,
        h=7,
        templateWindowSize=7,
        searchWindowSize=21,
    )


# ---------------------------------------------------------
# Deskew
# ---------------------------------------------------------

def _deskew(gray: np.ndarray) -> np.ndarray:

    inverted = cv2.bitwise_not(gray)

    coords = np.column_stack(np.where(inverted > 0))

    if len(coords) == 0:
        return gray

    angle = cv2.minAreaRect(coords)[-1]

    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle

    if abs(angle) < 0.4:
        return gray

    h, w = gray.shape

    matrix = cv2.getRotationMatrix2D(
        (w // 2, h // 2),
        angle,
        1.0,
    )

    return cv2.warpAffine(
        gray,
        matrix,
        (w, h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )


# ---------------------------------------------------------
# Contrast Enhancement
# ---------------------------------------------------------

def _clahe(gray: np.ndarray) -> np.ndarray:

    clahe = cv2.createCLAHE(
        clipLimit=4.0,
        tileGridSize=(8, 8),
    )

    return clahe.apply(gray)


# ---------------------------------------------------------
# Sharpen
# ---------------------------------------------------------

def _sharpen(gray: np.ndarray) -> np.ndarray:

    kernel = np.array(
        [
            [0, -1, 0],
            [-1, 5, -1],
            [0, -1, 0],
        ],
        dtype=np.float32,
    )

    return cv2.filter2D(gray, -1, kernel)


# ---------------------------------------------------------
# Binary
# ---------------------------------------------------------

def _binary(gray: np.ndarray) -> np.ndarray:

    binary = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        10,
    )

    kernel = cv2.getStructuringElement(
        cv2.MORPH_RECT,
        (2, 2),
    )

    binary = cv2.morphologyEx(
        binary,
        cv2.MORPH_CLOSE,
        kernel,
    )

    return binary


# ---------------------------------------------------------
# Blur Score
# ---------------------------------------------------------

def _blur_score(gray: np.ndarray) -> float:

    return float(
        cv2.Laplacian(
            gray,
            cv2.CV_64F,
        ).var()
    )


# ---------------------------------------------------------
# Image Quality
# ---------------------------------------------------------

def _quality_score(gray: np.ndarray) -> float:

    blur = _blur_score(gray)

    score = min(
        blur / 250.0,
        1.0,
    )

    return round(score, 3)

# ---------------------------------------------------------
# Auto Crop Prescription
# ---------------------------------------------------------

def _auto_crop(image: np.ndarray) -> np.ndarray:

    gray = cv2.cvtColor(
        image,
        cv2.COLOR_BGR2GRAY,
    )

    _, thresh = cv2.threshold(
        gray,
        245,
        255,
        cv2.THRESH_BINARY_INV,
    )

    kernel = cv2.getStructuringElement(
        cv2.MORPH_RECT,
        (5, 5),
    )

    thresh = cv2.dilate(
        thresh,
        kernel,
        iterations=2,
    )

    contours, _ = cv2.findContours(
        thresh,
        cv2.RETR_EXTERNAL,
        cv2.CHAIN_APPROX_SIMPLE,
    )

    if not contours:
        return image

    contour = max(
        contours,
        key=cv2.contourArea,
    )

    x, y, w, h = cv2.boundingRect(contour)

    pad = 30

    x = max(0, x - pad)
    y = max(0, y - pad)

    w = min(image.shape[1] - x, w + 2 * pad)
    h = min(image.shape[0] - y, h + 2 * pad)

    return image[
        y:y + h,
        x:x + w,
    ]

# ---------------------------------------------------------
# Main API
# ---------------------------------------------------------

def preprocess_prescription_image(
    image_bytes: bytes,
) -> PreprocessedImage:

    arr = np.frombuffer(
        image_bytes,
        dtype=np.uint8,
    )

    image = cv2.imdecode(
        arr,
        cv2.IMREAD_COLOR,
    )
   
    if image is None:
        raise ValueError(
            "Unable to decode prescription image."
        )
    
    image = _auto_crop(image)

    gray = cv2.cvtColor(
        image,
        cv2.COLOR_BGR2GRAY,
    )

    gray = _resize(gray)

    gray = _normalize(gray)

    gray = _denoise(gray)

    gray = _deskew(gray)
    original = gray.copy()

    enhanced = _clahe(gray)

    sharpened = _sharpen(enhanced)

    binary = _binary(sharpened)

    blur = _blur_score(sharpened)

    quality = _quality_score(sharpened)

    original_bgr = cv2.cvtColor(
    original,
    cv2.COLOR_GRAY2BGR,
    )

    enhanced_bgr = cv2.cvtColor(
        enhanced,
        cv2.COLOR_GRAY2BGR,
    )

    sharpened_bgr = cv2.cvtColor(
        sharpened,
        cv2.COLOR_GRAY2BGR,
    )

    binary_bgr = cv2.cvtColor(
        binary,
        cv2.COLOR_GRAY2BGR,
    )

    return PreprocessedImage(
        original=original_bgr,
        enhanced=enhanced_bgr,
        sharpened=sharpened_bgr,
        binary=binary_bgr,
        blur_score=blur,
        quality_score=quality,
    )