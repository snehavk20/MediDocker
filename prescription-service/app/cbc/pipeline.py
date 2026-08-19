import base64
import json
import re
from typing import Any

from ollama import chat

from app.cbc.schemas import CBCPipelineResult, CBCParameter
from app.cbc.interpreter import interpret_cbc


# Canonical CBC names accepted by the backend. The interpreter also normalises
# aliases, but keeping this list here makes extraction much more reliable.
CBC_NAMES = [
    "Hemoglobin", "RBC", "Hematocrit", "MCV", "MCH", "MCHC", "RDW",
    "Platelet Count", "Mean Platelet Volume", "WBC", "Neutrophils",
    "Lymphocytes", "Monocytes", "Eosinophils", "Basophils",
]

ALIASES = {
    "haemoglobin": "Hemoglobin", "hemoglobin": "Hemoglobin", "hgb": "Hemoglobin", "hb": "Hemoglobin",
    "rbc": "RBC", "red blood cell": "RBC", "red blood cells": "RBC", "rbc count": "RBC",
    "hematocrit": "Hematocrit", "haematocrit": "Hematocrit", "pcv": "Hematocrit", "packed cell volume": "Hematocrit",
    "mcv": "MCV", "mch": "MCH", "mchc": "MCHC", "rdw": "RDW", "rdw-cv": "RDW",
    "platelet": "Platelet Count", "platelets": "Platelet Count", "platelet count": "Platelet Count", "plt": "Platelet Count",
    "mpv": "Mean Platelet Volume", "mean platelet volume": "Mean Platelet Volume",
    "wbc": "WBC", "tlc": "WBC", "total leukocyte count": "WBC", "white blood cell count": "WBC", "white blood cells": "WBC",
    "neutrophils": "Neutrophils", "neutrophil": "Neutrophils", "neut": "Neutrophils",
    "lymphocytes": "Lymphocytes", "lymphocyte": "Lymphocytes", "lymph": "Lymphocytes",
    "monocytes": "Monocytes", "monocyte": "Monocytes", "mono": "Monocytes",
    "eosinophils": "Eosinophils", "eosinophil": "Eosinophils", "eos": "Eosinophils",
    "basophils": "Basophils", "basophil": "Basophils", "baso": "Basophils",
}


def _canonical_name(name: Any) -> str:
    raw = str(name or "").strip()
    key = raw.lower().replace("_", " ").replace("-", " ")
    key = re.sub(r"\s+", " ", key)
    if key in ALIASES:
        return ALIASES[key]
    compact = re.sub(r"[^a-z0-9]", "", key)
    for alias, canonical in ALIASES.items():
        if compact == re.sub(r"[^a-z0-9]", "", alias):
            return canonical
    return raw


def _clean_json_text(text: str) -> str:
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
    text = re.sub(r"\s*```$", "", text)
    # Keep only the outermost JSON object when the model adds commentary.
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        return text[start:end + 1]
    return text


def _number(value: Any):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    match = re.search(r"[-+]?\d+(?:\.\d+)?", str(value or "").replace(",", ""))
    return float(match.group()) if match else None


def _normalise_item(item: dict) -> dict | None:
    if not isinstance(item, dict):
        return None
    name = _canonical_name(
        item.get("name") or item.get("parameter") or item.get("test") or item.get("label")
    )
    value = _number(item.get("value", item.get("result", item.get("actualValue"))))
    if not name or value is None:
        return None
    unit = str(item.get("unit") or item.get("units") or "").strip()
    return {"name": name, "value": value, "unit": unit}


def _extract_items_from_json(data: Any) -> list[dict]:
    if isinstance(data, list):
        source = data
    elif isinstance(data, dict):
        source = data.get("parameters") or data.get("results") or data.get("tests") or data.get("cbc") or []
    else:
        source = []
    out = []
    for item in source:
        cleaned = _normalise_item(item)
        if cleaned:
            out.append(cleaned)
    return out


def _regex_fallback(text: str) -> list[dict]:
    """Parse common table-like vision-model output if JSON was not obeyed."""
    lines = [re.sub(r"\s+", " ", x).strip() for x in (text or "").splitlines() if x.strip()]
    found = []
    alias_pattern = "|".join(re.escape(x) for x in sorted(ALIASES, key=len, reverse=True))
    # Name + optional punctuation + numeric value + optional unit.
    pattern = re.compile(
        rf"(?i)(?P<name>{alias_pattern})\s*[:|\-]?\s*(?P<value>[-+]?\d+(?:\.\d+)?)\s*(?P<unit>%|g/dL|g/L|fL|pg|K/uL|k/uL|x10\^?3/uL|x10\^?9/L|x10\^?12/L|million/uL|mill/mm3|thou/mm3|/uL|/µL)?"
    )
    for line in lines:
        match = pattern.search(line)
        if not match:
            continue
        item = {
            "name": _canonical_name(match.group("name")),
            "value": float(match.group("value")),
            "unit": (match.group("unit") or "").strip(),
        }
        found.append(item)
    return found


def _dedupe(items: list[dict]) -> list[dict]:
    out = []
    seen = set()
    for item in items:
        key = (item["name"], item["value"], item.get("unit", "").lower())
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out


def _call_extractor(image_b64: str, strict: bool = False):
    prompt = """
You are the extraction engine for a CBC (Complete Blood Count) report.
Read the uploaded report image carefully, including every table row and every page/section visible in the image.

TASK:
1. Extract every CBC result that has a numeric patient/result value.
2. Ignore headings, reference ranges, flags such as H/L, dates, accession numbers and descriptive text.
3. Do NOT invent, estimate, calculate or correct a value that is not visibly present.
4. Preserve the numeric result exactly as printed.
5. Preserve the printed unit when visible.
6. Use these canonical names whenever applicable:
   Hemoglobin, RBC, Hematocrit, MCV, MCH, MCHC, RDW, Platelet Count,
   Mean Platelet Volume, WBC, Neutrophils, Lymphocytes, Monocytes,
   Eosinophils, Basophils.
7. Common aliases are allowed in the source but MUST be converted to the canonical names above.
8. Differential counts may be percentages or absolute counts; keep the printed unit so the backend can choose the correct reference range.

Return ONLY this JSON object and nothing else:
{
  "parameters": [
    {"name":"Hemoglobin","value":15.2,"unit":"g/dL"}
  ]
}

If a CBC result is visibly present but its unit is not printed, return unit as an empty string. If no numeric CBC result is visible, return an empty parameters array.
"""
    if strict:
        prompt += "\nIMPORTANT: Do not stop after the first few rows. Scan the entire image/table before returning JSON."

    response = chat(
        model="qwen2.5vl",
        messages=[
            {"role": "user", "content": prompt, "images": [image_b64]}
        ],
    )
    return response["message"]["content"]


def run_cbc_pipeline(image_bytes: bytes) -> CBCPipelineResult:
    try:
        image_b64 = base64.b64encode(image_bytes).decode()

        # First pass: normal extraction.
        text = _call_extractor(image_b64, strict=False)
        parameters = []
        try:
            parameters = _extract_items_from_json(json.loads(_clean_json_text(text)))
        except Exception:
            parameters = _regex_fallback(text)

        # Second pass: only when the first pass failed/returned too little data.
        # This avoids unnecessary extra Ollama work for normal reports.
        if len(parameters) == 0:
            retry_text = _call_extractor(image_b64, strict=True)
            text = retry_text
            try:
                parameters = _extract_items_from_json(json.loads(_clean_json_text(retry_text)))
            except Exception:
                parameters = _regex_fallback(retry_text)
        else:
            # If the model returned only one result, it is often a partial scan.
            # A second pass is useful for short CBC tables and remains deterministic.
            if len(parameters) == 1:
                retry_text = _call_extractor(image_b64, strict=True)
                retry_items = _regex_fallback(retry_text)
                try:
                    retry_items = _extract_items_from_json(json.loads(_clean_json_text(retry_text))) or retry_items
                except Exception:
                    pass
                if len(retry_items) > len(parameters):
                    text = retry_text
                    parameters = retry_items

        parameters = _dedupe(parameters)

        print("\n========== CBC EXTRACTED TEXT ==========")
        print(text)
        print("========================================\n")
        print("CBC extracted parameters:", parameters)

        if not parameters:
            return CBCPipelineResult(
                success=False,
                parameters=[],
                ocrText=text or "",
                error=(
                    "The report image could not be read as a CBC with enough numeric results. "
                    "No values were invented and no health score was generated. "
                    "Try a clear, well-lit image showing the full CBC table."
                ),
            )

        raw_parameters = [CBCParameter(**item) for item in parameters]
        enriched, health_score, breakdown, summary, risk_flags = interpret_cbc(raw_parameters)

        scoreable_count = sum(1 for p in enriched if p.paramScore is not None)
        if scoreable_count == 0:
            return CBCPipelineResult(
                success=False,
                parameters=enriched,
                ocrText=text or "",
                error=(
                    "CBC values were extracted, but none could be safely compared with a configured "
                    "reference range. The values were returned without a fabricated score."
                ),
                healthScore=None,
                scoreBreakdown=[],
                summary=summary,
                riskFlags=risk_flags,
            )

        return CBCPipelineResult(
            success=True,
            parameters=enriched,
            ocrText=text or "",
            error=None,
            healthScore=health_score,
            scoreBreakdown=breakdown,
            summary=summary,
            riskFlags=risk_flags,
        )

    except Exception as exc:
        print("CBC PIPELINE ERROR:", repr(exc))
        return CBCPipelineResult(
            success=False,
            parameters=[],
            ocrText="",
            error=str(exc),
        )