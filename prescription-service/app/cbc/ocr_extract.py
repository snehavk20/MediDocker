"""CBC extraction: PaddleOCR + table parser (no LLM).

Produces RAW parameters only - validation, unit normalization, reference-range
selection and LOW/NORMAL/HIGH classification happen in app.blood.structured.

Per parameter we return:
    name, value, unit, rawValue (exact OCR text, e.g. "03"), referenceText
    (e.g. "♂: 13.0-17.0 ♀: 11.5-15.5"), extractionConfidence (OCR confidence),
    flags (ocr_chars_fixed, ocr_disagreement, ...), suggestedValue (second reading)

Accuracy measures:
  * small images are upscaled before OCR (decimal points / leading zeros survive)
  * table lines and decorative borders are erased (no morphology on text)
  * boxes with OCR confidence < 0.5 are dropped (logos, stamps, watermarks)
  * columns (Result / Unit / Reference) are located from the header row, so a
    reference-range number is never taken as the result
  * every value cell is read a second time from a 3x enlarged crop; if the two
    readings disagree the value is flagged for the user to verify
"""

from __future__ import annotations

import logging
import re
import threading
import time
from typing import Callable

import cv2
import numpy as np

from app.blood.normalize import DIFFERENTIALS, canonical_key
from app.blood.structured import DISPLAY_NAMES

logger = logging.getLogger(__name__)

MIN_CONFIDENCE = 0.5
TARGET_LONG_SIDE = 2000      # px; small images are upscaled towards this
MAX_UPSCALE = 3.5

_UNIT_RE = re.compile(
    r"(g/dl|gm/dl|g/l|mg/dl|%|fl|pg|/cumm|cumm|/cmm|/mm3|/ul|/µl|/μl|cells/|"
    r"10\s*[\^°º'e]?\s*\d+\s*/\s*[uµμ]?l|[x×]\s*10|thou|mill|lakh|lac|mil/|million|k/ul)",
    re.I,
)
_WORD_RE = re.compile(r"[A-Za-z]{2,}")
_RANGE_RE = re.compile(r"\d+(?:[.,]\d+)?\s*[-–—]\s*\d+(?:[.,]\d+)?|[<>≤≥]\s*=?\s*\d|up\s*to\s*\d", re.I)
_FLAG_WORDS = re.compile(r"^(h|l|high|low|borderline|critical|abnormal|\*+|↑|↓)$", re.I)
# a numeric token, allowing OCR letter-for-digit confusions (O/o->0, I/l/|->1, S->5, B->8)
_NUMTOKEN_RE = re.compile(r"(?<![A-Za-z0-9])[<>]?([0-9OoIlSB|][0-9OoIlSB|.,]*[0-9OoIlSB|]|[0-9])(?![A-Za-z0-9])")

_HEADER_RESULT = ("result", "observed", "your value", "reading", "value(s)")
_HEADER_REF = ("reference", "ref.", "ref ", "interval", "range", "normal", "biological")
_HEADER_UNIT = ("unit",)
_HEADER_NAME = ("test", "investigation", "parameter", "description")

_SEX_RE = [
    re.compile(r"(?:sex|gender)\s*[:\-/]?\s*(male|female|m|f)\b", re.I),
    re.compile(r"\b\d{1,3}\s*(?:y|yr|yrs|years?)\s*[/,|]\s*(male|female|m|f)\b", re.I),
    re.compile(r"age\s*/\s*(?:sex|gender)\s*[:\-]?\s*\d{1,3}\s*\w*\s*/\s*(male|female|m|f)\b", re.I),
]
_AGE_RE = [
    re.compile(r"\bage\b[^0-9\n]{0,12}(\d{1,3})\s*(?:y|yr|yrs|years?)\b", re.I),
    re.compile(r"\b(\d{1,3})\s*(?:y|yr|yrs|years?)\s*[/,|]\s*(?:male|female|m|f)\b", re.I),
]

_engine = None
_engine_lock = threading.Lock()


def _get_engine():
    """PaddleOCR tuned for printed documents (loaded once, ~5-10 s)."""
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                from paddleocr import PaddleOCR

                _engine = PaddleOCR(use_angle_cls=True, lang="en", use_gpu=False, show_log=False)
    return _engine


# ─── Image preparation ────────────────────────────────────────────────────

def normalize_size(img: np.ndarray) -> np.ndarray:
    """Bring the long side to ~2000 px. Small images are UPSCALED (cubic) - at
    low resolution OCR drops decimal points and misreads 0/8, 3/8."""
    h, w = img.shape[:2]
    scale = min(TARGET_LONG_SIDE / max(h, w), MAX_UPSCALE)
    if abs(scale - 1) < 0.05:
        return img
    interp = cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA
    return cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=interp)


def remove_lines(img: np.ndarray) -> np.ndarray:
    """Erase long horizontal/vertical lines (table grid, borders, frames).
    Only long straight runs are removed, so decimal points and digits survive."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) if img.ndim == 3 else img
    binary = cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)
    h, w = gray.shape
    horiz = cv2.morphologyEx(binary, cv2.MORPH_OPEN,
                             cv2.getStructuringElement(cv2.MORPH_RECT, (max(40, w // 25), 1)))
    vert = cv2.morphologyEx(binary, cv2.MORPH_OPEN,
                            cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(40, h // 25))))
    mask = cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((3, 3), np.uint8), iterations=1)
    cleaned = img.copy()
    cleaned[mask > 0] = 255
    return cleaned


# ─── Row reconstruction ───────────────────────────────────────────────────

def cluster_rows(items: list[tuple[list, str, float]]) -> list[list[dict]]:
    """items = [(box, text, confidence)] -> rows of cells left-to-right."""
    boxes = []
    for box, text, conf in items:
        if conf < MIN_CONFIDENCE or not text.strip():
            continue
        ys = [p[1] for p in box]
        xs = [p[0] for p in box]
        boxes.append({"y": (min(ys) + max(ys)) / 2, "h": max(ys) - min(ys),
                      "y1": min(ys), "y2": max(ys),
                      "x1": min(xs), "x2": max(xs), "x": (min(xs) + max(xs)) / 2,
                      "text": text.strip(), "conf": float(conf)})
    boxes.sort(key=lambda b: b["y"])

    rows: list[list[dict]] = []
    for b in boxes:
        if rows:
            last = rows[-1]
            ref_y = sum(c["y"] for c in last) / len(last)
            ref_h = max(c["h"] for c in last)
            if abs(b["y"] - ref_y) <= max(8, 0.6 * max(ref_h, b["h"])):
                last.append(b)
                continue
        rows.append([b])
    return [sorted(r, key=lambda c: c["x"]) for r in rows]


def find_columns(rows: list[list[dict]]) -> dict | None:
    """Locate Result / Unit / Reference column centres from the header row."""
    for cells in rows:
        low = [c["text"].lower() for c in cells]
        res = [c for c, t in zip(cells, low) if any(k in t for k in _HEADER_RESULT) and "ref" not in t]
        if not res or len(cells) < 2:
            continue
        col = {"result": res[0]["x"], "unit": None, "ref": None}
        for c, t in zip(cells, low):
            has_ref = any(k in t for k in _HEADER_REF)
            has_unit = any(k in t for k in _HEADER_UNIT)
            if has_ref and has_unit:          # "Reference Value Unit" merged into one box
                w = c["x2"] - c["x1"]
                col["ref"], col["unit"] = c["x1"] + 0.35 * w, c["x2"] - 0.1 * w
            elif has_ref:
                col["ref"] = c["x"]
            elif has_unit:
                col["unit"] = c["x"]
        xs = sorted(x for x in (col["result"], col["unit"], col["ref"]) if x is not None)
        gaps = [b - a for a, b in zip(xs, xs[1:])]
        col["tol"] = max(40.0, 0.5 * min(gaps)) if gaps else 150.0
        return col
    return None


# ─── Numbers ──────────────────────────────────────────────────────────────

def parse_number(text: str) -> tuple[float, str, list[str]] | None:
    """First numeric token -> (value, raw_token, flags). Keeps '03' as raw text,
    fixes OCR letter/digit confusions, decimal commas and thousands separators."""
    t = (text or "").strip()
    t = re.sub(r"^(?:h|l|high|low|\*+|↑|↓)\s+", "", t, flags=re.I)
    for m in _NUMTOKEN_RE.finditer(t):
        raw = m.group(1).strip(".,")
        if not re.search(r"\d", raw):
            continue
        # skip both ends of a range "13.0 - 17.0"
        if re.match(r"\s*[-–—]\s*\d", t[m.end():]) or re.search(r"\d\s*[-–—]\s*$", t[:m.start()]):
            continue
        flags = []
        fixed = raw.translate(str.maketrans({"O": "0", "o": "0", "I": "1", "l": "1", "|": "1",
                                             "S": "5", "B": "8"}))
        if fixed != raw:
            flags.append("ocr_chars_fixed")
        if re.fullmatch(r"\d{1,3}(?:,\d{2})*,\d{3}", fixed) or re.fullmatch(r"\d{1,3}(?:,\d{3})+", fixed):
            fixed = fixed.replace(",", "")                     # 2,50,000 / 250,000
        elif re.fullmatch(r"\d+,\d{1,2}", fixed):
            fixed = fixed.replace(",", ".")                    # decimal comma 4,5
        if fixed.count(".") > 1:
            continue
        try:
            return float(fixed), raw, flags
        except ValueError:
            continue
    return None


def _is_range(text: str) -> bool:
    return bool(_RANGE_RE.search(text or ""))


def _unit_in(text: str) -> str:
    for tok in (text or "").split():
        if _UNIT_RE.search(tok):
            return tok.strip("()[],")
    return ""


def _is_unit_cell(text: str) -> bool:
    t = (text or "").strip()
    return bool(_UNIT_RE.search(t)) and not re.search(r"\d+\s*[-–]\s*\d", t) and len(t) <= 16


# ─── Row parsing ──────────────────────────────────────────────────────────

def _nearest(col: dict, x: float) -> str:
    best, bd = None, float("inf")
    for name in ("result", "unit", "ref"):
        cx = col.get(name)
        if cx is not None and abs(cx - x) < bd:
            best, bd = name, abs(cx - x)
    return best


def _parse_row(cells: list[dict], col: dict | None) -> dict | None:
    """-> {label, value, rawValue, unit, referenceText, conf, flags, box} or None."""
    if col:
        label_cells, value_cell, unit, ref_parts = [], None, "", []
        first_col = min(x for x in (col["result"], col.get("unit"), col.get("ref")) if x is not None)
        for c in cells:
            text = c["text"]
            if c["x2"] < first_col - col["tol"] * 0.6 or (not value_cell and _WORD_RE.search(text)
                                                          and c["x"] < col["result"] - col["tol"]):
                label_cells.append(c)
                continue
            if _FLAG_WORDS.match(text.strip()):
                continue
            where = _nearest(col, c["x"])
            if _is_range(text) or where == "ref" or re.fullmatch(r"[-–—]+", text.strip()):
                # ranges are often split into several boxes: "50 | - | 62"
                if _is_range(text) or parse_number(text) or re.fullmatch(r"[-–—<>«≤≥]+", text.strip()):
                    ref_parts.append(text)
                continue
            if where == "unit" or _is_unit_cell(text):
                unit = unit or _unit_in(text) or text.strip()
                continue
            if where == "result" and value_cell is None and parse_number(text):
                value_cell = c
        label = " ".join(c["text"] for c in label_cells)
        if value_cell is None:
            return {"label": label, "value": None, "referenceText": " ".join(ref_parts)} if label or ref_parts else None
        num = parse_number(value_cell["text"])
        rest = value_cell["text"][value_cell["text"].find(num[1]) + len(num[1]):]
        unit = unit or _unit_in(rest)
        return {"label": label, "value": num[0], "rawValue": num[1], "unit": unit,
                "referenceText": " ".join(ref_parts), "conf": value_cell["conf"], "flags": num[2],
                "box": (value_cell["x1"], value_cell["y1"], value_cell["x2"], value_cell["y2"])}

    # No header found: "Label 15.2 g/dL 13.0 - 17.0"
    row = " ".join(c["text"] for c in cells if not _FLAG_WORDS.match(c["text"].strip()))
    m = None
    for cand in re.finditer(r"(?:^|\s)[<>]?[0-9]", row):
        # first standalone number that is not the start of a range "13.0 - 17.0"
        if not re.match(r"\s*[<>]?\d+(?:[.,]\d+)?\s*[-–—]\s*\d", row[cand.start():]):
            m = cand
            break
    if not m:
        return {"label": row, "value": None, "referenceText": ""} if row else None
    label, rest = row[: m.start()].strip(" :|-"), row[m.start():]
    num = parse_number(rest)
    if not num or not _WORD_RE.search(label):
        return {"label": "", "value": None, "referenceText": rest if _is_range(rest) else ""}
    after = rest[rest.find(num[1]) + len(num[1]):]
    rng = _RANGE_RE.search(after)
    conf = min(c["conf"] for c in cells)
    return {"label": label, "value": num[0], "rawValue": num[1], "unit": _unit_in(after),
            "referenceText": after[rng.start():].strip() if rng else "", "conf": conf,
            "flags": num[2], "box": None}


_SEX_MARKER_ONLY = re.compile(r"^\s*(♂|♀|m|f|male|female|men|women)?\s*[:\-]?\s*\d", re.I)


def parse_rows(rows: list[list[dict]]) -> list[dict]:
    """Table rows -> raw parameters (report order)."""
    col = find_columns(rows)
    params: list[dict] = []
    seen: set[str] = set()
    section_absolute = False
    last: dict | None = None

    for cells in rows:
        joined = " ".join(c["text"] for c in cells)
        low = joined.lower()
        parsed = _parse_row(cells, col)

        if parsed and parsed.get("value") is None:
            if "absolute" in low:
                section_absolute = True
            elif "differential" in low:
                section_absolute = False
            # continuation line of the previous reference range ("♀: 11.5 - 15.5")
            if last is not None and parsed.get("referenceText") and not canonical_key(parsed.get("label", "")):
                last["referenceText"] = (last.get("referenceText", "") + "\n" + parsed["referenceText"]).strip()
            continue
        if not parsed:
            continue

        key = canonical_key(parsed["label"])
        if key is None or not _WORD_RE.search(parsed["label"]):
            last = None
            continue

        unit = parsed["unit"]
        lower = parsed["label"].lower()
        if key in DIFFERENTIALS:
            if unit.strip() in ("%", "percent") or re.search(r"\(\s*%\s*\)|percent", lower):
                absolute, unit = False, "%"
            else:
                absolute = bool(unit) or "abs" in lower or section_absolute
                if not absolute:
                    unit = "%"
            dkey = f"{key}_abs" if absolute else f"{key}p"
        else:
            dkey = key

        param = {"name": DISPLAY_NAMES.get(dkey, parsed["label"]), "key": dkey,
                 "value": parsed["value"], "rawValue": parsed["rawValue"], "unit": unit,
                 "referenceText": parsed["referenceText"],
                 "extractionConfidence": round(float(parsed["conf"]), 3),
                 "flags": list(parsed["flags"]), "_box": parsed.get("box")}
        if dkey in seen:
            # keep duplicates: structured.validate() flags conflicting values
            param["_duplicate"] = True
        seen.add(dkey)
        params.append(param)
        last = param

    return params


_MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct",
                                        "nov", "dec"], 1)}
_DATE_PATTERNS = [
    (re.compile(r"\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b"), ("y", "m", "d")),
    (re.compile(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b"), ("d", "m", "y")),          # Indian dd/mm/yyyy
    (re.compile(r"\b(\d{1,2})(?:st|nd|rd|th)?[\s,-]*([A-Za-z]{3,9})[\s,.-]*(\d{4})\b"), ("d", "mon", "y")),
    (re.compile(r"\b([A-Za-z]{3,9})[\s.-]*(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})\b"), ("mon", "d", "y")),
]
_DATE_LABELS = [("collect", 3), ("sample", 3), ("drawn", 3), ("report", 2), ("date", 1)]


def detect_report_date(text: str) -> str | None:
    """Collection / report date printed on the report -> 'YYYY-MM-DD' (None if not found)."""
    from datetime import date

    best = None
    for line in (text or "").split("\n"):
        low = line.lower()
        weight = max((w for k, w in _DATE_LABELS if k in low), default=0)
        if not weight or "birth" in low or "dob" in low:
            continue
        for rx, order in _DATE_PATTERNS:
            for m in rx.finditer(line.replace("|", " ")):
                parts = dict(zip(order, m.groups()))
                try:
                    month = _MONTHS[parts["mon"][:3].lower()] if "mon" in parts else int(parts["m"])
                    d = date(int(parts["y"]), month, int(parts["d"]))
                except (KeyError, ValueError):
                    continue
                if 2000 <= d.year <= date.today().year + 1 and (best is None or weight > best[0]):
                    best = (weight, d)
    return best[1].isoformat() if best else None


def detect_patient(text: str) -> dict:
    """Sex / age printed on the report header (used for sex-specific ranges)."""
    sex = age = None
    text = re.sub(r"\s*\|\s*", " ", text)
    for rx in _SEX_RE:
        m = rx.search(text)
        if m:
            sex = "male" if m.group(1).lower().startswith("m") else "female"
            break
    for rx in _AGE_RE:
        m = rx.search(text)
        if m and 0 < int(m.group(1)) < 120:
            age = int(m.group(1))
            break
    return {"patientSex": sex, "patientAge": age, "reportDate": detect_report_date(text)}


# ─── Second reading of each value ─────────────────────────────────────────

def reread_values(img: np.ndarray, params: list[dict],
                  recognize: Callable[[np.ndarray], tuple[str, float]] | None) -> None:
    """Re-read every value cell from a 3x crop; flag disagreements (never overwrite)."""
    if recognize is None:
        return
    h, w = img.shape[:2]
    for p in params:
        box = p.get("_box")
        if not box:
            continue
        x1, y1, x2, y2 = (int(v) for v in box)
        pad = max(3, int((y2 - y1) * 0.25))
        crop = img[max(0, y1 - pad):min(h, y2 + pad), max(0, x1 - pad):min(w, x2 + pad)]
        if crop.size == 0:
            continue
        crop = cv2.resize(crop, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
        try:
            text, conf = recognize(crop)
        except Exception:  # noqa: BLE001
            continue
        num = parse_number(text)
        if num is None:
            continue
        if abs(num[0] - p["value"]) > 1e-9:
            p["flags"].append("ocr_disagreement")
            p["suggestedValue"] = num[0]
            p["alternateReading"] = num[1]
            logger.info("OCR disagreement for %s: page=%s crop=%s", p["name"], p["rawValue"], num[1])


def _paddle_recognize(crop: np.ndarray) -> tuple[str, float]:
    res = _get_engine().ocr(crop, det=False, cls=False)
    text, conf = res[0][0]
    return text, float(conf)


# ─── Entry point ──────────────────────────────────────────────────────────

def extract_from_items(img: np.ndarray, items: list, recognize=None) -> tuple[list[dict], str, dict]:
    """OCR boxes -> (raw parameters, reconstructed text, patient info). Engine-agnostic."""
    rows = cluster_rows(items)
    text = "\n".join(" | ".join(c["text"] for c in r) for r in rows)
    params = parse_rows(rows)
    reread_values(img, params, recognize)
    for p in params:
        p.pop("_box", None)
    return params, text, detect_patient(text)


def ocr_extract_cbc(image_bytes: bytes) -> tuple[list[dict], str, dict]:
    """Returns (raw parameters, reconstructed_text, {patientSex, patientAge})."""
    started = time.time()
    img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image")

    img = normalize_size(img)
    cleaned = remove_lines(img)
    result = _get_engine().ocr(cleaned, cls=True)
    page = result[0] if result else []
    items = [(line[0], line[1][0], float(line[1][1])) for line in (page or [])]

    params, text, patient = extract_from_items(cleaned, items, _paddle_recognize)
    logger.info("PaddleOCR CBC extraction: %d params in %.1fs", len(params), time.time() - started)
    logger.info("OCR rows:\n%s", text)
    return params, text, patient
