"""Test-only adapter: run tesseract and emit PaddleOCR-style (box, text, confidence)
phrase boxes, so the production row parser can be exercised on real images in
environments without PaddleOCR. Not used by the service itself."""
import cv2
import numpy as np
import pytesseract


def tesseract_items(img: np.ndarray, gap_factor: float = 1.2):
    data = pytesseract.image_to_data(img, output_type=pytesseract.Output.DICT, config="--psm 11")
    words = []
    for i, t in enumerate(data["text"]):
        t = t.strip()
        conf = float(data["conf"][i])
        if not t or conf < 0:
            continue
        x, y, w, h = data["left"][i], data["top"][i], data["width"][i], data["height"][i]
        words.append({"x1": x, "y1": y, "x2": x + w, "y2": y + h, "t": t, "c": conf / 100})
    words.sort(key=lambda w: ((w["y1"] + w["y2"]) / 2, w["x1"]))
    # merge words into phrases (same line, small gap) like PaddleOCR boxes
    phrases = []
    for w in words:
        h = w["y2"] - w["y1"]
        for p in phrases:
            ph = p["y2"] - p["y1"]
            same_line = abs((p["y1"] + p["y2"]) / 2 - (w["y1"] + w["y2"]) / 2) < 0.5 * max(h, ph)
            if same_line and 0 <= w["x1"] - p["x2"] < gap_factor * max(h, ph):
                p["x2"], p["y1"], p["y2"] = w["x2"], min(p["y1"], w["y1"]), max(p["y2"], w["y2"])
                p["t"] += " " + w["t"]
                p["c"] = min(p["c"], w["c"])
                break
        else:
            phrases.append(dict(w))
    return [([[p["x1"], p["y1"]], [p["x2"], p["y1"]], [p["x2"], p["y2"]], [p["x1"], p["y2"]]], p["t"], p["c"])
            for p in phrases]


def tesseract_recognize(crop):
    """Second-reading recognizer for a single value cell (psm 7 = one text line)."""
    d = pytesseract.image_to_data(crop, output_type=pytesseract.Output.DICT,
                                  config="--psm 7 -c tessedit_char_whitelist=0123456789.,<>")
    words = [(t, float(c)) for t, c in zip(d["text"], d["conf"]) if t.strip() and float(c) >= 0]
    if not words:
        return "", 0.0
    return " ".join(t for t, _ in words), min(c for _, c in words) / 100


def run_image(path):
    """Full production OCR pipeline, with tesseract standing in for PaddleOCR."""
    from app.cbc.ocr_extract import extract_from_items, normalize_size, remove_lines
    img = cv2.imread(path)
    img = normalize_size(img)
    cleaned = remove_lines(img)
    return extract_from_items(cleaned, tesseract_items(cleaned), tesseract_recognize)
