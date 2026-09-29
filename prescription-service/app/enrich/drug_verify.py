"""Verify medicine names against RxNorm and look up purpose / warning.

Straightforward flow for one medicine:

    written name ──► RxNorm ──► verified ingredient (e.g. "Crocin" -> acetaminophen)
         │ not found
         ▼
    local brand dictionary (Indian brands) ──► generic ──► RxNorm
         │ not found
         ▼
    generic suggested by Qwen ──► RxNorm

Purpose and warning come from a hand-checked table of common medicines
(drug_facts.py) and fall back to the official FDA drug label (openFDA).
Nothing medical is invented by the AI model.
"""

from __future__ import annotations

import json
import logging
import re
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

import requests
from rapidfuzz import fuzz

from app.config import get_settings
from app.enrich.drug_facts import DRUG_FACTS, SYNONYMS
from app.normalize.fuzzy_match import get_medicine_dictionary

logger = logging.getLogger(__name__)

OPENFDA_URL = "https://api.fda.gov/drug/label.json"
CACHE_TTL = 30 * 24 * 3600  # medicine data rarely changes
MIN_NAME_SIMILARITY = 85     # how close an RxNorm hit must be to the query
DICTIONARY_THRESHOLD = 88    # local brand dictionary match threshold

_PREFIX_RE = re.compile(
    r"^(tab|tabs|tablet|cap|caps|capsule|syp|syr|syrup|inj|injection|susp|"
    r"oint|gel|cream|drops?|sachet|rx)\b\.?\s*",
    re.I,
)
_STRENGTH_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|gm|ml|iu|%)", re.I)
_UNIT_TO_MG = {"mg": 1.0, "mcg": 0.001, "µg": 0.001, "g": 1000.0, "gm": 1000.0}


@dataclass
class DrugMatch:
    verified: bool = False  # True only when RxNorm confirmed it
    rxcui: str | None = None
    ingredients: list[str] = field(default_factory=list)       # lower-case names
    ingredient_ids: list[str] = field(default_factory=list)
    similarity: float = 0.0
    source: str = "not verified"

    @property
    def status(self) -> str:
        """rxnorm | known | unverified"""
        if self.verified:
            return "rxnorm"
        return "known" if self.ingredients else "unverified"


# ─── small JSON disk cache for every HTTP lookup ───────────────────────────

class _Cache:
    def __init__(self, path: Path):
        self.path = path
        self.lock = threading.Lock()
        try:
            self.data = json.loads(path.read_text(encoding="utf8"))
        except Exception:  # noqa: BLE001 - missing or corrupt cache
            self.data = {}

    def get(self, key: str):
        entry = self.data.get(key)
        if entry and time.time() - entry["ts"] < CACHE_TTL:
            return entry["value"]
        return None

    def put(self, key: str, value) -> None:
        with self.lock:
            self.data[key] = {"ts": time.time(), "value": value}
            try:
                self.path.write_text(json.dumps(self.data), encoding="utf8")
            except OSError:
                pass


_settings = get_settings()
_cache = _Cache(_settings.data_dir / "drug_cache.json")
_session = requests.Session()


def _get_json(url: str, **params) -> dict | None:
    key = url + "?" + "&".join(f"{k}={v}" for k, v in sorted(params.items()))
    cached = _cache.get(key)
    if cached is not None:
        return cached or None  # {} is a cached "not found"
    try:
        r = _session.get(url, params=params, timeout=_settings.rxnorm_request_timeout)
        value = r.json() if r.status_code == 200 else {}
    except Exception as e:  # noqa: BLE001 - offline: just don't verify
        logger.warning("Lookup failed for %s: %s", url, e)
        return None  # not cached, retry next time
    _cache.put(key, value)
    return value or None


def _rx(endpoint: str, **params) -> dict | None:
    return _get_json(f"{_settings.rxnorm_base_url.rstrip('/')}/{endpoint}", **params)


# ─── name cleaning ─────────────────────────────────────────────────────────

def clean_name(name: str) -> str:
    """'Tab. Pantocid 40mg' -> 'pantocid'"""
    text = _PREFIX_RE.sub("", name.strip())
    text = _STRENGTH_RE.sub(" ", text)
    text = re.sub(r"\b\d+(\.\d+)?\b", " ", text)          # bare numbers (Dolo 650)
    text = re.sub(r"[^a-zA-Z+/\- ]", " ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


# ─── RxNorm ────────────────────────────────────────────────────────────────

def _properties(rxcui: str) -> dict | None:
    data = _rx(f"rxcui/{rxcui}/properties.json")
    return (data or {}).get("properties")


def _ingredients(rxcui: str, props: dict) -> tuple[list[str], list[str]]:
    """Active ingredient names + ids for any RxNorm concept."""
    if props.get("tty") == "IN":
        return [props["name"].lower()], [rxcui]
    data = _rx(f"rxcui/{rxcui}/related.json", tty="IN")
    names, ids = [], []
    for group in (data or {}).get("relatedGroup", {}).get("conceptGroup", []) or []:
        for c in group.get("conceptProperties", []) or []:
            names.append(c["name"].lower())
            ids.append(c["rxcui"])
    return names, ids


def _similarity(query: str, props: dict, ingredients: list[str]) -> float:
    candidates = [props.get("name", "").lower(), *ingredients]
    return max((fuzz.ratio(query, c) for c in candidates if c), default=0.0)


def rxnorm_lookup(query: str) -> DrugMatch | None:
    """Exact (normalized) RxNorm match first, then closest spelling match."""
    query = SYNONYMS.get(query, query)
    if len(query) < 3:
        return None

    # 1) exact / normalized name match
    data = _rx("rxcui.json", name=query, search=2)
    ids = (data or {}).get("idGroup", {}).get("rxnormId") or []
    if ids:
        props = _properties(ids[0])
        if props:
            names, ing_ids = _ingredients(ids[0], props)
            if names:
                return DrugMatch(True, ids[0], names, ing_ids, 100.0, "RxNorm")

    # 2) approximate match (handles small misreadings) - only accept close hits
    data = _rx("approximateTerm.json", term=query, maxEntries=5)
    seen: set[str] = set()
    best: DrugMatch | None = None
    for cand in (data or {}).get("approximateGroup", {}).get("candidate", []) or []:
        rxcui = cand.get("rxcui")
        if not rxcui or rxcui in seen:
            continue
        seen.add(rxcui)
        props = _properties(rxcui)
        if not props:
            continue
        names, ing_ids = _ingredients(rxcui, props)
        sim = _similarity(query, props, names)
        if names and sim >= MIN_NAME_SIMILARITY and (best is None or sim > best.similarity):
            best = DrugMatch(True, rxcui, names, ing_ids, sim, "RxNorm (closest spelling)")
    return best


def known_lookup(query: str) -> DrugMatch | None:
    """Medicines missing from RxNorm (common in India) from our checked list."""
    query = SYNONYMS.get(query, query)
    if query in DRUG_FACTS:
        return DrugMatch(False, None, [query], [], 100.0, "MediDocker drug list")
    best = max(DRUG_FACTS, key=lambda k: fuzz.ratio(query, k))
    score = fuzz.ratio(query, best)
    if score >= 90:
        return DrugMatch(False, None, [best], [], score, "MediDocker drug list")
    return None


def lookup(query: str) -> DrugMatch | None:
    return rxnorm_lookup(query) or known_lookup(query)


def verify_medicine(written_name: str, qwen_generic: str = "") -> DrugMatch:
    name = clean_name(written_name)
    ai_match = _verify_generic(qwen_generic) if qwen_generic else None

    # 1) Indian brand -> generic from the local brand list, verified in RxNorm.
    #    Checked first because some Indian brands share a name with an
    #    unrelated RxNorm entry (e.g. "Crocin" is also a saffron compound).
    try:
        entry = get_medicine_dictionary().normalize(written_name, threshold=DICTIONARY_THRESHOLD)
    except Exception:  # noqa: BLE001
        entry = None
    brand_match = _verify_generic(entry.generic) if entry and entry.generic else None
    if brand_match:
        brand_match.similarity = min(brand_match.similarity, entry.match_score)
        # Combination brands (Pan D, Montair LC): the brand list may know only
        # one ingredient - prefer Qwen's verified fuller list when it agrees.
        if ai_match and set(brand_match.ingredients) < set(ai_match.ingredients):
            ai_match.source = f"MediDocker brand list + AI-identified combination + {ai_match.source}"
            return ai_match
        brand_match.source = f"MediDocker brand list + {brand_match.source}"
        return brand_match

    # 2) the name as written (generic names and international brands)
    match = lookup(name) if name else None
    if match:
        if ai_match and not set(match.ingredients) & set(ai_match.ingredients):
            # Name and Qwen's generic point to different medicines: trust the
            # generic, but it is only AI-identified so confidence drops.
            ai_match.source = f"AI-identified generic (name matched a different entry) + {ai_match.source}"
            return ai_match
        return match

    # 3) generic suggested by Qwen, verified in RxNorm (lowest trust)
    if ai_match:
        ai_match.source = f"AI-identified generic + {ai_match.source}"
        return ai_match

    return DrugMatch()


def _verify_generic(generic: str) -> DrugMatch | None:
    """Verify a generic that may be a combination ('amoxicillin + clavulanate')."""
    parts = [p for p in re.split(r"\s*(?:\+|/|,|&|\band\b)\s*", clean_name(generic)) if p]
    if not parts:
        return None
    if len(parts) == 1:
        return lookup(parts[0])
    matches = [lookup(p) for p in parts]
    if not all(matches):
        return None
    return DrugMatch(
        verified=all(m.verified for m in matches),
        rxcui=None,
        ingredients=[i for m in matches for i in m.ingredients],
        ingredient_ids=[i for m in matches for i in m.ingredient_ids],
        similarity=min(m.similarity for m in matches),
        source="RxNorm" if all(m.verified for m in matches) else "RxNorm + MediDocker drug list",
    )


# ─── dosage check ──────────────────────────────────────────────────────────

def normalize_dosage(dosage: str) -> str:
    """'650MG' -> '650 mg'"""
    return _STRENGTH_RE.sub(lambda m: f"{m.group(1)} {m.group(2).lower()}", dosage.strip())


def _to_mg(value: str, unit: str) -> float | None:
    factor = _UNIT_TO_MG.get(unit.lower())
    return float(value) * factor if factor else None


def dosage_is_standard(dosage: str, match: DrugMatch) -> bool:
    """True when the written strength exists as a real product in RxNorm."""
    m = _STRENGTH_RE.search(dosage)
    if not m or not match.ingredient_ids:
        return False
    written = _to_mg(m.group(1), m.group(2))
    if written is None:
        return False

    for ing_id in match.ingredient_ids:
        data = _rx(f"rxcui/{ing_id}/related.json", tty="SCD")
        for group in (data or {}).get("relatedGroup", {}).get("conceptGroup", []) or []:
            for c in group.get("conceptProperties", []) or []:
                strengths = [_to_mg(v, u) for v, u in _STRENGTH_RE.findall(c["name"])]
                strengths = [s for s in strengths if s is not None]
                # single strength, or the total of a combination (Augmentin 625 = 500 + 125)
                if any(abs(s - written) < 1e-6 for s in strengths) or (
                    len(strengths) > 1 and abs(sum(strengths) - written) < 1e-6
                ):
                    return True
    return False


# ─── purpose & warning ─────────────────────────────────────────────────────

_HEADER_RE = re.compile(
    r"^\s*[\d.]*\s*(?:INDICATIONS\s*(?:AND|&)\s*USAGE|WARNINGS\s*(?:AND|&)\s*PRECAUTIONS|"
    r"BOXED WARNING|WARNINGS?|PURPOSES?|USES?)\s*:?\s*",
    re.I,
)
_REF_RE = re.compile(r"\(\s*\d+(?:\.\d+)*\s*(?:,\s*\d+(?:\.\d+)*\s*)*\)")  # "( 5.1 )", "(1.2, 1.3)"


def _clean(text: str) -> str:
    text = _HEADER_RE.sub("", text or "")
    text = _REF_RE.sub("", text)
    text = re.sub(r"\[\s*see[^\]]*\]", "", text, flags=re.I)     # "[see Warnings ...]"
    text = re.sub(r"\s*•\s*", ", ", text)
    text = re.sub(r":\s*,", ":", text)
    return re.sub(r"\s+", " ", text).strip(" ,")


def _shorten(text: str, limit: int = 150) -> str:
    text = text.strip(" .,:;")
    if len(text) <= limit:
        return text
    return text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def _first_sentence(text: str) -> str:
    return re.split(r"(?<=[a-z)][.!?])\s", text, maxsplit=1)[0]


def _label_purpose(label: dict) -> str:
    """Short 'what it is for' from an FDA label."""
    uses = _clean((label.get("indications_and_usage") or [""])[0])

    # Prescription labels: "X is indicated for the treatment of: ..."
    m = re.search(r"\bindicated\s+(?:for|in|as)\b\s*(?:the\s*)?:?\s*(?:\d+\.\s*)?(.*)", uses, re.I)
    if m:
        text = m.group(1).replace(":", "")
        text = re.split(r"\s[A-Z]\w+ (?:is|are) indicated", text, maxsplit=1)[0]
        text = re.split(r"\.\s|;|\s\(|\.$", text, maxsplit=1)[0]
        return _shorten(text[:1].upper() + text[1:])

    # OTC labels: "temporarily relieves ...", plus the short "Purpose" field
    if uses:
        return _shorten(uses[:1].upper() + _first_sentence(uses)[1:])
    return _shorten(_clean((label.get("purpose") or [""])[0]))


def _label_warning(label: dict) -> str:
    """Most important warning from an FDA label, in as few words as possible."""
    boxed = _clean((label.get("boxed_warning") or [""])[0])
    if boxed:
        # boxed warnings start with an ALL-CAPS title, e.g. "BLEEDING RISK"
        title = re.match(r"^([A-Z][A-Z ,\-/;]{6,}?)\s+(?=[A-Z][a-z])", boxed)
        text = title.group(1).strip().capitalize() if title else _first_sentence(boxed)
        return _shorten("Serious warning: " + text, 180)

    otc = _clean((label.get("warnings") or [""])[0])
    if otc:
        # OTC labels have no full stops between sections
        otc = re.split(r"\s(?=Ask a doctor|Stop use|When using|Keep out|If pregnant|Do not use)", otc)
        return _shorten(". ".join(_first_sentence(x).rstrip(".") for x in otc[:2]) + ".", 180)

    # Prescription labels open with a list of warning headings ("Title ( 5.1 )" or "Title :")
    raw = re.sub(r"^\s*[\d.]*\s*WARNINGS\s*(?:AND|&)\s*PRECAUTIONS\s*", "",
                 (label.get("warnings_and_cautions") or [""])[0], flags=re.I)
    titles = re.findall(
        r"(?:^|\)\s*)([A-Z][A-Za-z\-' ,/]{3,50}?)\s*(?:\(\s*5\.\d+\s*\)|:\s)", raw
    )
    titles = [t.strip() for t in titles if len(t.split()) <= 6][:3]
    if titles:
        return "Doctor should monitor for: " + "; ".join(t[:1].upper() + t[1:].lower() for t in titles) + "."
    return ""


def _fda_label(ingredient: str) -> tuple[str, str]:
    data = _get_json(OPENFDA_URL, search=f'openfda.generic_name:"{ingredient}"', limit=1)
    results = (data or {}).get("results") or []
    if not results:
        return "", ""
    return _label_purpose(results[0]), _label_warning(results[0])


def drug_info(match: DrugMatch) -> tuple[str, str, str]:
    """(purpose, warning, source) for the verified ingredients."""
    purposes, warnings, sources = [], [], set()
    for ing in match.ingredients:
        facts = DRUG_FACTS.get(ing)
        if facts:
            purpose, warning = facts
            sources.add("MediDocker drug facts")
        else:
            purpose, warning = _fda_label(ing)
            if purpose or warning:
                sources.add("FDA drug label")
        if purpose and purpose not in purposes:
            purposes.append(purpose)
        if warning and warning not in warnings:
            warnings.append(warning)
    return " / ".join(purposes), " ".join(warnings), ", ".join(sorted(sources))
