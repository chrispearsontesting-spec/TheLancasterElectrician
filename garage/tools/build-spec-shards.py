#!/usr/bin/env python3
"""Build garage/data/spec/<make>.json (one small file per make) for the Populate details button.
Input: the free CSV downloads from cardata.wiki, one per make (https://cardata.wiki/api/download/make/<make>).
Data sourced from cardata.wiki, available under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Rows are reshaped and
0-100 km/h is turned into 0-60 mph (x 0.95, the same rule data/specs-uk.js already uses). No other change.
Usage: python3 build-spec-shards.py <folder-of-csvs> ../data/spec
Row: [model, variant, yearFrom, yearTo(0=on sale), fuel(P,D,E,H), cc, bhp, nm, s060, mph, tankL, kerbKg, ukMpg, co2]
"""
import csv, glob, json, os, re, sys, datetime
BODY = r"\b(\d DOORS?|\d-DOOR|DOORS|HATCHBACK|HATCH|ESTATE|SALOON|COUPE|CABRIOLET|CABRIO|CONVERTIBLE|TOURER|SPORTBREAK|SPORTS TOURER|AVANT|SPORTBACK|ROADSTER|LIMOUSINE|LWB|SWB|FASTBACK|LIFTBACK|SW|ST|KOMBI|VAN|MPV|SUV|CROSSOVER|GRAN COUPE|GRAN TURISMO|TOURING|SHOOTING BRAKE|SPORTSWAGON|\(\w+\))\b"
FUEL = {"PETROL": "P", "DIESEL": "D", "ELECTRIC": "E", "HYBRID_PETROL": "H", "HYBRID_DIESEL": "H", "PLUG_IN_HYBRID": "H", "LPG": "P"}
MAKE = {"MERCEDES BENZ": "MERCEDES-BENZ", "MERCEDES-AMG": "MERCEDES-BENZ", "KGM": "SSANGYONG", "KGM UK MOTORS LTD": "SSANGYONG",
        "ASTON MARTIN LAGONDA": "ASTON MARTIN", "BENTLEY MOTORS": "BENTLEY", "CHERY UK LTD": "CHERY", "DS AUTOMOBILES": "DS",
        "INEOS AUTOMOTIVE LTD": "INEOS", "MG MOTORS UK": "MG", "MORGAN MOTOR COMPANY": "MORGAN", "SMART UK AUTOMOTIVE LTD": "SMART",
        "CHRYSLER JEEP": "JEEP", "JAGUARDAIMLER": "JAGUAR", "OPEL": "VAUXHALL"}
def num(s, f=float):
    try: return f(float(s))
    except Exception: return 0
def slug(make): return re.sub(r"[^a-z0-9]+", "-", make.lower()).strip("-")
def main(src, out):
    os.makedirs(out, exist_ok=True)
    by, seen = {}, set()
    for f in sorted(glob.glob(os.path.join(src, "*.csv"))):
        for r in csv.DictReader(open(f, encoding="utf-8")):
            mk = r["make"].strip().upper(); mk = MAKE.get(mk, mk)
            md = r["model"].strip().upper()
            if md.startswith(mk + " "): md = md[len(mk) + 1:]
            md = re.sub(r"\([^)]*\)|\bLCI\b|[^\x00-\x7f]", " ", md)
            md = re.sub(r"\s+", " ", re.sub(BODY, " ", md)).strip(" -/")
            if not md: continue
            y0 = num(r["yearFrom"], int); y1 = num(r["yearTo"], int)
            if y1 and y1 < 1995: continue
            bhp = num(r["enginePowerBhp"], lambda x: int(round(x)))
            a100 = num(r["acceleration0100"])
            kg = num(r["weightKg"], int); tank = num(r["fuelTankLitres"], int)
            co2 = num(r["co2Gkm"], int)
            if not co2 and FUEL.get(r["engineFuelType"], "") in ("P", "D"):
                # cardata.wiki lists CO2 for only ~11% of rows, but combined L/100km for ~87%. CO2 g/km = L/100km x g/L
                # (petrol 23.2, diesel 26.5: the NEDC factors, Dir. 93/116/EC). Checked where both exist: median gap 1.4 g/km.
                l100 = num(r["fuelEconomyCombinedL100"])
                if 1.5 <= l100 <= 30: co2 = int(round(l100 * (26.5 if FUEL.get(r["engineFuelType"]) == "D" else 23.2)))
            row = [md, (r["variant"] or "").strip()[:40], y0, y1, FUEL.get(r["engineFuelType"], ""), num(r["engineDisplacement"], int), bhp,
                   num(r["engineTorqueNm"], lambda x: int(round(x))), round(a100 * 0.95, 1) if a100 else 0, num(r["topSpeedMph"], int),
                   tank if 10 <= tank <= 200 else 0, kg if 400 <= kg <= 5000 else 0, round(num(r["fuelEconomyCombinedMpg"]), 1), co2]
            if not (row[6] or row[10] or row[11]): continue
            k = (mk, row[0], row[1], y0, y1, row[4], row[5])
            if k in seen: continue
            seen.add(k); by.setdefault(mk, []).append(row)
    idx, total = {}, 0
    for mk, rows in sorted(by.items()):
        rows.sort(key=lambda x: (x[0], x[2], x[6]))
        open(os.path.join(out, slug(mk) + ".json"), "w").write(json.dumps({"make": mk, "rows": rows}, separators=(",", ":"), ensure_ascii=False))
        idx[slug(mk)] = len(rows); total += len(rows)
    meta = {"built": datetime.date.today().isoformat(), "source": "cardata.wiki, CC BY 4.0", "rows": total, "makes": idx,
            "fields": "model,variant,yearFrom,yearTo,fuel,cc,bhp,nm,s060,mph,tankL,kerbKg,ukMpg,co2"}
    open(os.path.join(out, "index.json"), "w").write(json.dumps(meta, separators=(",", ":")))
    print(total, "rows,", len(idx), "makes")
if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
