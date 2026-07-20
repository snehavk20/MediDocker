from app.ner.scispacy_ner import get_scispacy_ner
from app.ner.biobert_ner import get_biobert_ner


def validate_medicines(medicines):

    scispacy = get_scispacy_ner()
    biobert = get_biobert_ner()

    validated = []

    for med in medicines:

        name = med["name"]

        sources = []

        confidence = 50   # base 50%


        text = name


        # -----------------------
        # SciSpacy validation
        # -----------------------

        try:

            sci_entities = scispacy.extract_medicines(text)

            if sci_entities:

                confidence += 20
                sources.append(
                    "scispacy"
                )

        except Exception:
            pass



        # -----------------------
        # BioBERT validation
        # -----------------------

        try:

            bio_entities = biobert.extract_medicines(text)

            if bio_entities:

                confidence += 20
                sources.append(
                    "biobert"
                )

        except Exception:
            pass



        # -----------------------
        # Cap confidence
        # -----------------------

        confidence = min(
            confidence,
            100
        )


        validated.append({

            "medicine":
                name,

            "dosage":
                med.get(
                    "dosage",
                    ""
                ),
            
            "purpose":
                med.get(
                    "purpose",
                    ""
                ),

            "confidence":
                confidence,

            "validatedBy":
                sources,

        })


    return validated