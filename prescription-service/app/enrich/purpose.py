"""
Purpose resolution using
dictionary + RxNorm + generic fallback.
"""

from __future__ import annotations

from app.enrich.rxnorm import RxNormResult
from app.normalize.fuzzy_match import (
    MedicineDictionary,
    NormalizedMedicine,
)

# ---------------------------------------------------------
# Generic medicine purposes
# ---------------------------------------------------------

GENERIC_PURPOSES = {

    "paracetamol":"Fever and Pain",

    "acetaminophen":"Fever and Pain",

    "ibuprofen":"Pain and Inflammation",

    "diclofenac":"Pain and Inflammation",

    "aceclofenac":"Pain and Inflammation",

    "amoxicillin":"Bacterial Infection",

    "clavulanate":"Bacterial Infection",

    "azithromycin":"Bacterial Infection",

    "ciprofloxacin":"Bacterial Infection",

    "cefixime":"Bacterial Infection",

    "metformin":"Type 2 Diabetes",

    "glimepiride":"Type 2 Diabetes",

    "pantoprazole":"Acidity / GERD",

    "omeprazole":"Acidity / GERD",

    "rabeprazole":"Acidity / GERD",

    "esomeprazole":"Acidity / GERD",

    "cetirizine":"Allergy",

    "levocetirizine":"Allergy",

    "montelukast":"Allergy / Asthma",

    "salbutamol":"Asthma",

    "atorvastatin":"High Cholesterol",

    "rosuvastatin":"High Cholesterol",

    "amlodipine":"Hypertension",

    "telmisartan":"Hypertension",

    "losartan":"Hypertension",

    "metoprolol":"Hypertension",

    "ondansetron":"Nausea and Vomiting",

    "domperidone":"Nausea and Vomiting",

    "dicyclomine":"Abdominal Pain",

    "prednisolone":"Inflammation",

    "dexamethasone":"Inflammation",

}

# ---------------------------------------------------------
# Brand fallback
# ---------------------------------------------------------

BRAND_PURPOSES = {

    "crocin":"Fever and Pain",

    "dolo":"Fever and Pain",

    "calpol":"Fever and Pain",

    "augmentin":"Bacterial Infection",

    "pantocid":"Acidity / GERD",

    "pan":"Acidity / GERD",

    "enzoflam":"Pain and Inflammation",

    "zerodol":"Pain and Inflammation",

    "limcee":"Vitamin C Supplement",

    "hexigel":"Oral Ulcer",

    "becosules":"Vitamin Supplement",

}

# ---------------------------------------------------------

def _lookup_generic(
    generic: str | None,
) -> str | None:

    if not generic:

        return None

    return GENERIC_PURPOSES.get(

        generic.lower().strip()

    )

# ---------------------------------------------------------

def _lookup_brand(
    brand: str | None,
) -> str | None:

    if not brand:

        return None

    return BRAND_PURPOSES.get(

        brand.lower().strip()

    )

# ---------------------------------------------------------

def resolve_purpose(

    normalized: NormalizedMedicine | None,

    rxnorm: RxNormResult | None,

    dictionary: MedicineDictionary,

) -> str:

    # --------------------------------------------------
    # Dictionary purpose
    # --------------------------------------------------

    if normalized:

        if normalized.purpose:

            return normalized.purpose

    # --------------------------------------------------
    # Dictionary generic
    # --------------------------------------------------

    if normalized:

        purpose = dictionary.get_purpose_for_generic(

            normalized.generic

        )

        if purpose:

            return purpose

    # --------------------------------------------------
    # RxNorm generic
    # --------------------------------------------------

    if rxnorm is not None:
        purpose = _lookup_generic(

            rxnorm.generic_name

        )

        if purpose:

            return purpose

    # --------------------------------------------------
    # Brand fallback
    # --------------------------------------------------

    if normalized:

        purpose = _lookup_brand(

            normalized.brand

        )

        if purpose:

            return purpose

    if rxnorm is not None:
        purpose = _lookup_brand(

            rxnorm.brand_name

        )

        if purpose:

            return purpose

    # --------------------------------------------------
    # Default
    # --------------------------------------------------

    return "General Therapeutic Use"