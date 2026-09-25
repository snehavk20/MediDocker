"""Reference ranges: parse the ranges printed on the report, pick the one that
applies to the patient, and fall back to typical adult ranges ONLY when the
report doesn't print one (always labelled source="default").

Priority:
  1. range printed on the report (source "report")
  2. sex-specific range printed on the report + known sex (source "report_male"/"report_female")
     - sex unknown -> both ranges kept, classification may be "UNCERTAIN" (source "report_sex_unknown")
  3. typical adult range (source "default" / "default_male" / "default_female" / "default_sex_unknown")
"""

from __future__ import annotations

import re

# Typical adult ranges in CANONICAL units (see units.py). Fallback only.
DEFAULT_RANGES: dict[str, dict] = {
    "HGB": {"male": (13.0, 17.0), "female": (12.0, 15.5)},
    "HCT": {"male": (40.0, 50.0), "female": (36.0, 46.0)},
    "RBC": {"male": (4.5, 5.9), "female": (4.0, 5.2)},
    "MCV": {"any": (80.0, 100.0)},
    "MCH": {"any": (27.0, 33.0)},
    "MCHC": {"any": (32.0, 36.0)},
    "RDW": {"any": (11.5, 14.5)},
    "WBC": {"any": (4.0, 11.0)},
    "PLT": {"any": (150.0, 450.0)},
    "MPV": {"any": (7.5, 11.5)},
    "NEUTp": {"any": (40.0, 75.0)},
    "LYMp": {"any": (20.0, 45.0)},
    "MONOp": {"any": (2.0, 10.0)},
    "EOSp": {"any": (1.0, 6.0)},
    "BASOp": {"any": (0.0, 2.0)},
    "NEUT_abs": {"any": (2.0, 7.0)},
    "LYM_abs": {"any": (1.0, 3.0)},
    "MONO_abs": {"any": (0.2, 1.0)},
    "EOS_abs": {"any": (0.02, 0.5)},
    "BASO_abs": {"any": (0.0, 0.1)},
}
# Children < 12 y: single range (sex differences are small before puberty)
CHILD_RANGES = {"HGB": (11.5, 15.5), "HCT": (35.0, 45.0)}

_NUM = r"\d+(?:\.\d+)?"
_RANGE_RE = re.compile(rf"({_NUM})\s*-\s*({_NUM})")
_LT_RE = re.compile(rf"(?:<|≤|<=|upto|up to|less than|below)\s*({_NUM})", re.I)
_GT_RE = re.compile(rf"(?:>|≥|>=|more than|above)\s*({_NUM})", re.I)
_MALE_RE = re.compile(r"♂|\b(?:m|male|males|men|man)\b\s*[:\-]?", re.I)
_FEMALE_RE = re.compile(r"♀|\b(?:f|female|females|women|woman)\b\s*[:\-]?", re.I)


def normalize_sex(sex: str | None) -> str | None:
    s = (sex or "").strip().lower()
    if s in ("m", "male", "man", "boy", "men"):
        return "male"
    if s in ("f", "female", "woman", "girl", "women"):
        return "female"
    return None


def _clean(text: str) -> str:
    t = text or ""
    t = t.replace("–", "-").replace("—", "-").replace("−", "-")
    t = re.sub(r"(\d),(\d{1,2})(?!\d)", r"\1.\2", t)          # 4,0 -> 4.0 (decimal comma)
    t = re.sub(r"(\d),(\d{3})", r"\1\2", t)                   # 4,000 -> 4000
    t = re.sub(rf"({_NUM})\s+to\s+({_NUM})", r"\1-\2", t, flags=re.I)
    t = re.sub(r"(\d)\s*\.\s+(\d)", r"\1.\2", t)              # "20. 40" OCR spacing
    t = t.replace("«", "<").replace("≪", "<")
    # a range split into boxes with its dash misplaced/lost: "- 31.50 34.50", "2.00 7.00 -"
    lines = []
    for line in t.split("\n"):
        m = re.fullmatch(rf"\s*[-]?\s*({_NUM})\s*[-]?\s+[-]?\s*({_NUM})\s*[-]?\s*", line)
        lines.append(f"{m.group(1)}-{m.group(2)}" if m else line)
    return "\n".join(lines)


def _first_range(text: str) -> tuple[float | None, float | None] | None:
    m = _RANGE_RE.search(text)
    if m:
        lo, hi = float(m.group(1)), float(m.group(2))
        return (lo, hi) if lo <= hi else (hi, lo)
    m = _LT_RE.search(text)
    if m:
        return (0.0, float(m.group(1)))
    m = _GT_RE.search(text)
    if m:
        return (float(m.group(1)), None)
    return None


def parse_reference_text(text: str | None) -> dict | None:
    """'13.0 - 17.0' / '<2.00' / 'M: 13-17 F: 11.5-15.5' / '♂: 13-17\\n♀: 11.5-15.5'.

    Returns {"low","high"} or {"male":(lo,hi),"female":(lo,hi)} plus "text" and
    "sexOrderAssumed" (two unlabeled ranges -> assumed male first, female second).
    """
    if not text or not str(text).strip():
        return None
    t = _clean(str(text))

    # Split into segments at sex markers
    markers = [(m.start(), m.end(), "male") for m in _MALE_RE.finditer(t)] + \
              [(m.start(), m.end(), "female") for m in _FEMALE_RE.finditer(t)]
    markers.sort()
    out: dict = {"text": str(text).strip()}
    if markers:
        for i, (s, e, sex) in enumerate(markers):
            end = markers[i + 1][0] if i + 1 < len(markers) else len(t)
            r = _first_range(t[e:end])
            if r and sex not in out:
                out[sex] = r
        if "male" in out or "female" in out:
            return out

    ranges = [(float(a), float(b)) for a, b in _RANGE_RE.findall(t)]
    if len(ranges) >= 2:
        out["male"], out["female"] = ranges[0], ranges[1]
        out["sexOrderAssumed"] = True
        return out
    r = _first_range(t)
    if r:
        out["low"], out["high"] = r
        return out
    return None


def select_reference(parsed: dict | None, sex: str | None) -> dict:
    """Pick the applicable range from a parsed report range (report units).

    Returns {"low","high","source", "alt": (lo,hi) | None}. `alt` is the other
    sex's range when sex is unknown (used for UNCERTAIN classification).
    """
    sex = normalize_sex(sex)
    if not parsed:
        return {"low": None, "high": None, "source": None, "alt": None}
    if "male" in parsed or "female" in parsed:
        suffix = "_order_assumed" if parsed.get("sexOrderAssumed") else ""
        if sex and sex in parsed:
            lo, hi = parsed[sex]
            return {"low": lo, "high": hi, "source": f"report_{sex}{suffix}", "alt": None}
        ranges = [parsed[s] for s in ("male", "female") if s in parsed]
        if len(ranges) == 2:
            return {"low": ranges[0][0], "high": ranges[0][1], "source": "report_sex_unknown",
                    "alt": ranges[1]}
        lo, hi = ranges[0]
        return {"low": lo, "high": hi, "source": "report", "alt": None}
    return {"low": parsed.get("low"), "high": parsed.get("high"), "source": "report", "alt": None}


def default_reference(key: str, sex: str | None, age: float | None) -> dict:
    """Typical adult range in canonical units (fallback only)."""
    sex = normalize_sex(sex)
    if age is not None and age < 12 and key in CHILD_RANGES:
        lo, hi = CHILD_RANGES[key]
        return {"low": lo, "high": hi, "source": "default_child", "alt": None}
    d = DEFAULT_RANGES.get(key)
    if not d:
        return {"low": None, "high": None, "source": None, "alt": None}
    if "any" in d:
        lo, hi = d["any"]
        return {"low": lo, "high": hi, "source": "default", "alt": None}
    if sex:
        lo, hi = d[sex]
        return {"low": lo, "high": hi, "source": f"default_{sex}", "alt": None}
    return {"low": d["male"][0], "high": d["male"][1], "source": "default_sex_unknown",
            "alt": d["female"]}


def classify(value: float, low: float | None, high: float | None,
             alt: tuple | None = None) -> str:
    """Deterministic LOW / NORMAL / HIGH (bounds inclusive).

    With `alt` (the other sex's range, sex unknown): if the two ranges disagree
    about this value the result is "UNCERTAIN".
    """
    def one(lo, hi):
        if lo is not None and value < lo:
            return "LOW"
        if hi is not None and value > hi:
            return "HIGH"
        return "NORMAL"

    if low is None and high is None:
        return "UNKNOWN"
    a = one(low, high)
    if alt is None:
        return a
    b = one(alt[0], alt[1])
    return a if a == b else "UNCERTAIN"
