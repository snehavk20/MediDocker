import re

CBC_ALIASES = {
    "Hemoglobin": [
        "hemoglobin",
        "haemoglobin",
        "moglobin",
        "oglobin",
    ],

    "RBC": [
        "rbc",
        "rbc count",
        "c count",
        "red blood cell",
        "mill/mm3",
    ],

    "WBC": [
        "wbc",
        "tlc",
        "total leukocyte",
        "tal leukocyte",
        "total leucocyte",
        "absolute leucocyte",
        "solute leucocyte",
        "absolute leukocyte",
    ],

    "Platelet Count": [
        "platelet count",
        "atelet count",
        "platelets",
        "PCV",
        "pcv",
    ],

    "Mean Platelet Volume": [
        "mean platelet volume",
        "ean platelet volume",
        "mpv",
        "MPV",
    ],

    "Hematocrit": [
        "hematocrit",
        "packed cell volume",
        "cked cell volume",
        "pcv",
    ],

    "MCV": [
        "mcv",
    ],

    "MCH": [
        "mch",
    ],

    "MCHC": [
        "mchc",
    ],

    "RDW": [
        "rdw",
        "red cell distribution width",
        "d cell distribution width",
    ],

    "Neutrophils": [
        "neutrophils",
        "eutrophils",
        "segmented neutrophils",
        "egmented neutrophils",
    ],

    "Lymphocytes": [
        "lymphocytes",
        "mphocytes",
    ],

    "Monocytes": [
        "monocytes",
        "onocytes",
    ],

    "Eosinophils": [
        "eosinophils",
        "osinophils",
    ],

    "Basophils": [
        "basophils",
        "asophils",
    ],
}


UNITS = [
    "g/dL",
    "%",
    "fL",
    "pg",
    "thou/mm3",
    "mill/mm3",
]


def extract_number(text):

    nums = re.findall(r"\d+\.\d+|\d+", text)

    if nums:
        return float(nums[0])

    return None


def extract_unit(text):

    lower = text.lower()

    for u in UNITS:
        if u.lower() in lower:
            return u

    return ""


def parse_cbc_text(text):

    parameters = []

    seen = set()

    lines = [l.strip() for l in text.splitlines() if l.strip()]

    for line in lines:

        lower = line.lower()

        for canonical, aliases in CBC_ALIASES.items():

            if canonical in seen:
                continue

            matched = False

            for alias in aliases:

                if alias in lower:
                    matched = True
                    break

            if not matched:
                continue

            value = extract_number(line)

            if value is None:
                continue

            parameters.append(
                {
                    "name": canonical,
                    "value": value,
                    "unit": extract_unit(line),
                }
            )

            seen.add(canonical)

    return {
        "parameters": parameters
    }