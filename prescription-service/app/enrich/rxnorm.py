"""
Production-grade RxNorm verification client.

Pipeline:

Medicine
    │
    ▼
Exact RxNorm lookup
    │
    ▼
Approximate lookup
    │
    ▼
Brand / Generic resolution
    │
    ▼
Synonym lookup
    │
    ▼
Confidence scoring
    │
    ▼
Cache
"""

from __future__ import annotations

import json
import threading
import time
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from app.config import get_settings

@dataclass(slots=True)
class RxNormResult:
    """
    Final verified medicine.
    """

    rxcui: str | None

    generic_name: str | None

    brand_name: str | None

    verified: bool

    source: str

    confidence: float = 0.0

    synonyms: list[str] | None = None

@dataclass(slots=True)
class CacheEntry:

    ts: float

    data: dict[str, Any]

class RxNormClient:
    """
    Production RxNorm verifier.

    Features
    --------
    ✔ Exact search

    ✔ Approximate search

    ✔ Synonym lookup

    ✔ Generic lookup

    ✔ Brand lookup

    ✔ Retry

    ✔ Cache

    ✔ Confidence scoring
    """

    def __init__(self):

        self.settings = get_settings()

        self.base_url = (
            self.settings.rxnorm_base_url.rstrip("/")
        )

        self.cache_path = Path(
            self.settings.rxnorm_cache_path
        )

        self.timeout = (
            self.settings.rxnorm_request_timeout
        )

        self.ttl = (
            self.settings.rxnorm_cache_ttl_seconds
        )

        self.session = self._create_session()

        self._cache: dict[str, CacheEntry] = {}

        self._cache_lock = threading.Lock()

        self._load_cache()

    def _create_session(self) -> requests.Session:

        session = requests.Session()

        retry = Retry(

            total=3,

            connect=3,

            read=3,

            backoff_factor=1,

            status_forcelist=[
                500,
                502,
                503,
                504,
            ],

            allowed_methods=[
                "GET",
            ],

            raise_on_status=False,

        )

        adapter = HTTPAdapter(

            max_retries=retry,

            pool_connections=20,

            pool_maxsize=20,

        )

        session.mount(
            "https://",
            adapter,
        )

        session.mount(
            "http://",
            adapter,
        )

        return session
    
    def _get(
        self,
        endpoint: str,
        **params,
    ) -> dict | None:

        try:

            response = self.session.get(

                f"{self.base_url}/{endpoint}",

                params=params,

                timeout=self.timeout,

            )

            if response.status_code != 200:
                return None

            return response.json()

        except Exception:

            return None
    
    def _load_cache(self):

        if not self.cache_path.exists():
            return

        try:

            with open(
                self.cache_path,
                encoding="utf8",
            ) as f:

                raw = json.load(f)

        except Exception:

            return

        now = time.time()

        for key, value in raw.items():

            ts = value.get("ts", 0)

            if now - ts > self.ttl:
                continue

            self._cache[key] = CacheEntry(

                ts=ts,

                data=value["data"],
            )

    def _save_cache(self):

        with self._cache_lock:

            data = {

                key: {

                    "ts": value.ts,

                    "data": value.data,

                }

                for key, value in self._cache.items()

            }

            with open(

                self.cache_path,

                "w",

                encoding="utf8",

            ) as f:

                json.dump(

                    data,

                    f,

                    indent=2,

                    ensure_ascii=False,

                )

    def _cache_get(
        self,
        medicine: str,
    ) -> RxNormResult | None:

        key = medicine.lower().strip()

        entry = self._cache.get(key)

        if entry is None:
            return None

        if time.time() - entry.ts > self.ttl:

            self._cache.pop(
                key,
                None,
            )

            return None

        return RxNormResult(

            **entry.data

        )
    
    def _cache_put(
        self,
        medicine: str,
        result: RxNormResult,
    ):

        key = medicine.lower().strip()

        self._cache[key] = CacheEntry(

            ts=time.time(),

            data=asdict(result),

        )

        self._save_cache()

    def _find_rxcui_exact(
        self,
        medicine: str,
    ) -> str | None:
   
        data = self._get(
            "rxcui.json",
            name=medicine,
        )

        if not data:
            return None

        ids = (
            data.get("idGroup", {})
                .get("rxnormId")
        )

        if not ids:
            return None
        return str(ids[0])
    
    def _get_properties(
        self,
        rxcui: str,
    ) -> dict | None:
        """
        Retrieve RxNorm properties.

        Endpoint

        /REST/rxcui/{rxcui}/properties.json
        """

        data = self._get(
            f"rxcui/{rxcui}/properties.json"
        )

        if not data:
            return None

        return data.get("properties")
    
    def _build_result(
        self,
        properties: dict,
    ) -> RxNormResult:

        return RxNormResult(

            rxcui=str(
                properties.get(
                    "rxcui"
                )
            ),

            generic_name=properties.get(
                "synonym"
            ),

            brand_name=properties.get(
                "name"
            ),

            verified=True,

            source="rxnorm_exact",

            confidence=100.0,

            synonyms=None,
        )

    def _verify_exact(
        self,
        medicine: str,
    ) -> RxNormResult | None:

        rxcui = self._find_rxcui_exact(
            medicine
        )

        if rxcui is None:
            return None

        properties = self._get_properties(
            rxcui
        )

        if properties is None:
            return None

        result = self._build_result(
            properties
        )

        self._cache_put(
            medicine,
            result,
        )

        return result

    def exact_lookup(
        self,
        medicine: str,
    ) -> RxNormResult | None:

        medicine = medicine.strip()

        if not medicine:
            return None

        cached = self._cache_get(
            medicine
        )

        if cached:
            return cached

        return self._verify_exact(
            medicine
        )

    def _approximate_lookup(
        self,
        medicine: str,
    ) -> tuple[str | None, float]:

        """
        Uses RxNorm approximateTerm endpoint.

        Returns

            (RxCUI, score)
        """

        data = self._get(

            "approximateTerm.json",

            term=medicine,

            maxEntries=1,

        )

        if not data:

            return None, 0.0

        candidates = (

            data.get("approximateGroup", {})

            .get("candidate", [])

        )

        if not candidates:

            return None, 0.0

        candidate = candidates[0]

        return (

            candidate.get("rxcui"),

            float(candidate.get("score", 0)),

        )

    def _spelling_suggestions(
        self,
        medicine: str,
    ) -> list[str]:

        """
        RxNorm spelling correction.

        Example

        Doloo

            ↓

        Dolo
        """

        data = self._get(

            "spellingsuggestions.json",

            name=medicine,

        )

        if not data:

            return []

        group = data.get(

            "suggestionGroup",

            {},

        )

        suggestions = group.get(

            "suggestionList",

            {},

        )

        values = suggestions.get(

            "suggestion",

            [],

        )

        if isinstance(values, str):

            values = [values]

        return values

    def _related_concepts(
        self,
        rxcui: str,
    ) -> list[str]:

        """
        Retrieve generic / brand names.
        """

        data = self._get(

            f"rxcui/{rxcui}/related.json",

            tty="IN+PIN+BN",

        )

        if not data:

            return []

        result = []

        groups = data.get(

            "relatedGroup",

            {},

        ).get(

            "conceptGroup",

            [],

        )

        for group in groups:

            props = group.get(

                "conceptProperties",

                [],

            )

            for item in props:

                name = item.get("name")

                if name:

                    result.append(name)

        return sorted(set(result))

    def _verify_approximate(
        self,
        medicine: str,
    ) -> RxNormResult | None:

        rxcui, score = self._approximate_lookup(

            medicine,

        )

        if rxcui is None:

            return None

        properties = self._get_properties(

            rxcui,

        )

        if properties is None:

            return None

        synonyms = self._related_concepts(

            rxcui,

        )

        result = RxNormResult(

            rxcui=rxcui,

            generic_name=properties.get(

                "synonym",

            ),

            brand_name=properties.get(

                "name",

            ),

            verified=True,

            source="rxnorm_approximate",

            confidence=min(

                score,

                95,

            ),

            synonyms=synonyms,

        )

        self._cache_put(

            medicine,

            result,

        )

        return result
    
    def _verify_suggestion(
        self,
        medicine: str,
    ) -> RxNormResult | None:

        suggestions = self._spelling_suggestions(

            medicine,

        )

        for suggestion in suggestions:

            result = self._verify_exact(

                suggestion,

            )

            if result:

                result.source = "rxnorm_suggestion"

                result.confidence = 90

                return result

        return None
    
    def _local_fallback(
        self,
        medicine: str,
    ) -> RxNormResult | None:
        """
        Local fallback for medicines not present in RxNorm.

        Mainly useful for Indian brands.
        """

        try:
            from app.normalize.fuzzy_match import get_medicine_dictionary

            dictionary = get_medicine_dictionary()

            normalized = dictionary.normalize(
                medicine,
                threshold=88,
            )

            if normalized is None:
                return None

            return RxNormResult(
                rxcui=None,
                generic_name=normalized.generic,
                brand_name=normalized.brand,
                verified=False,
                source="local_dictionary",
                confidence=85,
                synonyms=[],
            )

        except Exception:

            return None
        
    def _score_result(
        self,
        result: RxNormResult,
    ) -> float:

        score = result.confidence

        if result.rxcui:
            score += 5

        if result.generic_name:
            score += 3

        if result.synonyms:
            score += 2

        if score > 100:
            score = 100

        return round(score, 2)
    
    def verify(
        self,
        medicine: str,
    ) -> RxNormResult:

        medicine = medicine.strip()

        if not medicine:

            return RxNormResult(

                rxcui=None,

                generic_name=None,

                brand_name=None,

                verified=False,

                source="empty",

                confidence=0,

                synonyms=[],
            )

        cached = self._cache_get(medicine)

        if cached:
            return cached

        # -------------------------------------------------
        # Exact Lookup
        # -------------------------------------------------

        result = self._verify_exact(medicine)

        if result:

            result.confidence = self._score_result(result)

            self._cache_put(medicine, result)

            return result

        # -------------------------------------------------
        # Approximate Lookup
        # -------------------------------------------------

        result = self._verify_approximate(medicine)

        if result:

            result.confidence = self._score_result(result)

            self._cache_put(medicine, result)

            return result

        # -------------------------------------------------
        # Spelling Suggestions
        # -------------------------------------------------

        result = self._verify_suggestion(medicine)

        if result:

            result.confidence = self._score_result(result)

            self._cache_put(medicine, result)

            return result

        # -------------------------------------------------
        # Local Dictionary
        # -------------------------------------------------

        result = self._local_fallback(medicine)

        if result:

            result.confidence = self._score_result(result)

            self._cache_put(medicine, result)

            return result

        return RxNormResult(

            rxcui=None,

            generic_name=None,

            brand_name=medicine,

            verified=False,

            source="unknown",

            confidence=0,

            synonyms=[],
        )
    
    def verify_many(
        self,
        medicines: list[str],
    ) -> list[RxNormResult]:

        results = []

        seen = set()

        for medicine in medicines:

            key = medicine.lower().strip()

            if key in seen:
                continue

            seen.add(key)

            results.append(

                self.verify(medicine)

            )

        return results
    
    def cache_size(self) -> int:

      return len(self._cache)

@lru_cache(maxsize=1)
def get_rxnorm_client() -> RxNormClient:
    """
    Returns a singleton RxNorm client.

    Models and cache are loaded only once.
    """
    return RxNormClient()