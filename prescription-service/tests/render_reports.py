"""Render the two reference test reports as lab-style images (test fixtures)."""
from PIL import Image, ImageDraw, ImageFont
import io, os

F = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
FB = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"

CASE1_ROWS = [  # name, result, unit, reference (lines)
    ("Hemoglobin (Hb)", "11.8", "g/dL", ["M: 13.0 - 17.0", "F: 11.5 - 15.5"]),
    ("Red Blood Cells (RBCs)", "4.2", "10^12/L", ["4.5 - 6.1"]),
    ("Hematocrit (Hct)", "34", "%", ["M: 40 - 55", "F: 36 - 48"]),
    ("MCV", "82", "fL", ["80 - 100"]),
    ("MCH", "27", "pg", ["27 - 31"]),
    ("MCHC", "31", "g/dL", ["32 - 36"]),
    ("Platelet Count", "216", "10^9/L", ["150 - 400"]),
    ("WBC", "8.3", "10^9/L", ["4.0 - 10.0"]),
    ("Neutrophils", "58", "%", ["40 - 60"]),
    ("Lymphocytes", "37", "%", ["20 - 40"]),
    ("Monocytes", "03", "%", ["02 - 08"]),
    ("Eosinophils", "02", "%", ["01 - 04"]),
]
CASE2_ROWS = [
    ("WBC", "7.85", "10^3/uL", ["4.0 - 10.0"]),
    ("Neutrophils", "57", "%", ["40 - 75"]),
    ("Lymphocytes", "34", "%", ["20 - 45"]),
    ("Monocytes", "3.3", "%", ["2 - 10"]),
    ("Eosinophils", "4.7", "%", ["1 - 6"]),
    ("Basophils", "0.9", "%", ["0 - 2"]),
    ("Neutrophils Absolute", "4.47", "10^3/uL", ["2.0 - 7.0"]),
    ("Lymphocytes Absolute", "2.67", "10^3/uL", ["1.0 - 3.0"]),
    ("Monocytes Absolute", "0.26", "10^3/uL", ["0.2 - 1.0"]),
    ("Basophils Absolute", "0.07", "10^3/uL", ["0.02 - 0.10"]),
    ("Eosinophils Absolute", "0.37", "10^3/uL", ["0.02 - 0.50"]),
    ("RBC", "4.62", "10^6/uL", ["4.0 - 5.2"]),
    ("Hemoglobin", "12.9", "g/dL", ["12.0 - 15.5"]),
    ("Hematocrit", "39.4", "%", ["36 - 46"]),
    ("MCV", "85.3", "fL", ["80 - 100"]),
    ("MCH", "27.9", "pg", ["27 - 33"]),
    ("MCHC", "32.7", "g/dL", ["32 - 36"]),
    ("RDW", "13", "%", ["11.5 - 14.5"]),
    ("Platelets", "254", "10^3/uL", ["150 - 450"]),
]


def render(rows, sex_line, path, width=1240):
    f, fb = ImageFont.truetype(F, 22), ImageFont.truetype(FB, 24)
    xs = [40, 520, 720, 900]
    line_h = 34
    h = 260 + sum(line_h * max(1, len(r[3])) + 14 for r in rows) + 80
    img = Image.new("RGB", (width, h), "white")
    d = ImageDraw.Draw(img)
    d.rectangle([10, 10, width - 10, h - 10], outline=(30, 90, 140), width=6)       # border
    d.rectangle([10, 10, width - 10, 90], fill=(220, 235, 245))                      # banner
    d.text((40, 35), "CITY DIAGNOSTIC LAB  -  Haematology", font=fb, fill=(20, 60, 100))
    d.text((40, 110), sex_line, font=f, fill="black")
    y = 180
    for x, t in zip(xs, ["Test Name", "Result", "Unit", "Reference Range"]):
        d.text((x, y), t, font=fb, fill="black")
    y += 44
    d.line([30, y - 6, width - 30, y - 6], fill=(120, 120, 120), width=2)
    for name, val, unit, ref in rows:
        d.text((xs[0], y), name, font=f, fill="black")
        d.text((xs[1], y), val, font=f, fill="black")
        d.text((xs[2], y), unit, font=f, fill="black")
        for i, r in enumerate(ref):
            d.text((xs[3], y + i * line_h), r, font=f, fill="black")
        y += line_h * max(1, len(ref)) + 14
        d.line([30, y - 8, width - 30, y - 8], fill=(200, 200, 200), width=1)       # grid
    img.save(path)
    return img


def degrade(img, path, width=520, quality=55):
    """Phone-screenshot quality: small + JPEG artefacts."""
    s = width / img.width
    small = img.resize((width, int(img.height * s)), Image.BILINEAR)
    buf = io.BytesIO()
    small.save(buf, "JPEG", quality=quality)
    Image.open(io.BytesIO(buf.getvalue())).save(path)


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "fixtures")
    os.makedirs(out, exist_ok=True)
    a = render(CASE1_ROWS, "Patient: Test One     Age / Sex : 31 Years / Male", f"{out}/case1_clean.png")
    degrade(a, f"{out}/case1_small.jpg")
    b = render(CASE2_ROWS, "Patient: Test Two     Age : 40 Years     Sex : Female", f"{out}/case2_clean.png")
    degrade(b, f"{out}/case2_small.jpg")
    print("rendered")
