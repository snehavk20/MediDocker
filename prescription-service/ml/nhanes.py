"""NHANES (US CDC national survey) -> ml/data/processed/nhanes.csv

Public, free, no sign-up. Each cycle has a full CBC plus confirmatory tests from the
SAME blood draw, on a nationally representative (community, not hospital) sample:
  ferritin + CRP  (2005-10, 2015-23) - mainly children 1-5 y and females 12-49 y
  vitamin B12 + serum folate (2011-14) - adults 20+ (B12), everyone 1+ (folate)
Each model is only used for the age/sex groups it had enough data for
(risk_models.py enforces this).

    python -m ml.nhanes download     # ~100 MB into ml/data/raw/nhanes/
    python -m ml.nhanes build        # -> ml/data/processed/nhanes.csv

Run these on a normal internet connection (the CDC site blocks some cloud networks).
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

from ml.schema import to_schema

RAW = Path(__file__).resolve().parent / "data" / "raw" / "nhanes"
OUT = Path(__file__).resolve().parent / "data" / "processed" / "nhanes.csv"

# letter: (years, files). Missing files are skipped (not every test was done in every cycle).
CYCLES = {
    "D": ("2005-2006", ["DEMO_D", "CBC_D", "FERTIN_D", "CRP_D"]),
    "E": ("2007-2008", ["DEMO_E", "CBC_E", "FERTIN_E", "CRP_E"]),
    "F": ("2009-2010", ["DEMO_F", "CBC_F", "FERTIN_F", "CRP_F"]),
    "G": ("2011-2012", ["DEMO_G", "CBC_G", "VITB12_G", "FOLATE_G"]),
    "H": ("2013-2014", ["DEMO_H", "CBC_H", "VITB12_H", "FOLATE_H"]),
    "I": ("2015-2016", ["DEMO_I", "CBC_I", "FERTIN_I", "HSCRP_I"]),
    "J": ("2017-2018", ["DEMO_J", "CBC_J", "FERTIN_J", "HSCRP_J"]),
    "L": ("2021-2023", ["DEMO_L", "CBC_L", "FERTIN_L", "HSCRP_L"]),
}

CBC_VARS = {
    "LBXHGB": "HGB", "LBXHCT": "HCT", "LBXRBCSI": "RBC", "LBXMCVSI": "MCV", "LBXMCHSI": "MCH",
    "LBXMC": "MCHC", "LBXRDW": "RDW", "LBXWBCSI": "WBC", "LBXPLTSI": "PLT", "LBXMPSI": "MPV",
    "LBXNEPCT": "NEUTp", "LBXLYPCT": "LYMp", "LBXMOPCT": "MONOp", "LBXEOPCT": "EOSp", "LBXBAPCT": "BASOp",
    "LBDNENO": "NEUT_abs", "LBDLYMNO": "LYM_abs",
}


def _urls(years: str, name: str) -> list[str]:
    start = years[:4]
    return [f"https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{start}/DataFiles/{name}.xpt",
            f"https://wwwn.cdc.gov/Nchs/Nhanes/{years}/{name}.XPT"]


def download() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    for letter, (years, files) in CYCLES.items():
        for name in files:
            dest = RAW / f"{name}.xpt"
            if dest.exists() and dest.stat().st_size > 1000:
                print(f"  have   {name}")
                continue
            last: Exception | None = None
            for url in _urls(years, name):
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "MediDocker-research/1.0"})
                    with urllib.request.urlopen(req, timeout=120) as r:
                        data = r.read()
                    if data[:6] == b"HEADER":           # SAS transport files start with HEADER
                        dest.write_bytes(data)
                        print(f"  got    {name}  ({len(data) // 1024} KB)")
                        break
                except Exception as exc:  # noqa: BLE001
                    last = exc
            else:
                print(f"  MISSING {name} ({years}) - {last or 'not a SAS transport file'}")


def _read(name: str) -> pd.DataFrame | None:
    p = RAW / f"{name}.xpt"
    if not p.exists():
        return None
    df = pd.read_sas(p, format="xport", encoding="latin-1")
    df["SEQN"] = df["SEQN"].astype(int)
    return df


def build_cycle(letter: str) -> pd.DataFrame | None:
    years, files = CYCLES[letter]
    t = {f.rsplit("_", 1)[0]: _read(f) for f in files}
    demo, cbc = t.get("DEMO"), t.get("CBC")
    if demo is None or cbc is None:
        return None
    df = cbc.merge(demo[["SEQN", "RIAGENDR", "RIDAGEYR"] + (["RIDEXPRG"] if "RIDEXPRG" in demo else [])],
                   on="SEQN", how="inner")
    extra = {"FERTIN": ("LBXFER", 1.0, "ferritin"),          # ng/mL
             "HSCRP": ("LBXHSCRP", 1.0, "crp"),              # mg/L
             "CRP": ("LBXCRP", 10.0, "crp"),                 # mg/dL -> mg/L
             "VITB12": ("LBXB12", 1.0, "b12"),               # pg/mL
             "FOLATE": ("LBDFOTSI", 1 / 2.266, "folate")}    # serum folate nmol/L -> ng/mL
    for prefix, (var, factor, name) in extra.items():
        d = t.get(prefix)
        if d is not None and var in d:
            df = df.merge(d[["SEQN", var]].rename(columns={var: name}), on="SEQN", how="left")
            df[name] = df[name] * factor
    out = pd.DataFrame({
        "source": "nhanes",
        "patient_id": [f"nhanes_{letter}_{s}" for s in df["SEQN"]],
        "sample_id": [f"nhanes_{letter}_{s}" for s in df["SEQN"]],
        "period": int(years[:4]),
        "sex": df["RIAGENDR"].map({1: "male", 2: "female"}),
        "age": df["RIDAGEYR"],
        "pregnant": df["RIDEXPRG"].map({1: 1.0, 2: 0.0}) if "RIDEXPRG" in df else np.nan,
    })
    for name, col in (("ferritin", "ferritin"), ("crp_mg_l", "crp"), ("b12", "b12"), ("folate", "folate")):
        out[name] = df[col] if col in df else np.nan
    for var, key in CBC_VARS.items():
        out[key] = df[var] if var in df else np.nan
    return to_schema(out)


def build() -> pd.DataFrame:
    parts = []
    for letter in CYCLES:
        d = build_cycle(letter)
        if d is None:
            print(f"  skip cycle {letter} (files missing)")
            continue
        print(f"  cycle {letter} {CYCLES[letter][0]}: {len(d):6d} CBCs | with ferritin {d['ferritin'].notna().sum():5d}"
              f" | B12 {d['b12'].notna().sum():5d} | folate {d['folate'].notna().sum():5d}")
        parts.append(d)
    if not parts:
        raise SystemExit("No NHANES files found - run `python -m ml.nhanes download` first.")
    df = pd.concat(parts, ignore_index=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT, index=False)
    print(f"Wrote {OUT} ({len(df)} rows)")
    return df


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("download", "all"):
        download()
    if cmd in ("build", "all"):
        build()
