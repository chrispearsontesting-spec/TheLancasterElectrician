#!/usr/bin/env python3
"""Build garage/data/nhtsa-notes.js: US complaints, recalls and service bulletins for UK models that share
a platform/engine with a US model. Shown as text notes only (Low confidence), never scored.

Sources (US federal government works, public domain, 17 U.S.C. 105):
  NHTSA complaints + recalls API https://api.nhtsa.gov (complaintsByVehicle, recallsByVehicle)
  NHTSA manufacturer communications flat files https://static.nhtsa.gov/odi/ffdd/tsbs/ (TSBS_RECEIVED_*.txt)
Usage: python3 build-nhtsa.py <dir with TSBS_RECEIVED_*.txt> <cache dir> ../data/nhtsa-notes.js
"""
import sys, os, json, time, glob, urllib.request, urllib.parse, collections

# UK make, UK model keys, fuels (P petrol, H hybrid, E electric, D diesel), first and last model year, US make, US model, why it matches
MAP = [
 ("MAZDA", ["CX-5"], "PH", 2012, 2024, "MAZDA", "CX-5", "Same car and SkyActiv-G petrol engines"),
 ("MAZDA", ["MAZDA3", "3"], "PH", 2014, 2024, "MAZDA", "MAZDA3", "Same car, petrol engines"),
 ("MAZDA", ["MAZDA6", "6"], "P", 2013, 2021, "MAZDA", "MAZDA6", "Same car, petrol engines"),
 ("MAZDA", ["MX-5"], "P", 2006, 2024, "MAZDA", "MX-5 MIATA", "Same car"),
 ("MAZDA", ["CX-30"], "PH", 2020, 2024, "MAZDA", "CX-30", "Same car"),
 ("HONDA", ["CIVIC"], "PH", 2016, 2024, "HONDA", "CIVIC", "Same generation, 1.0/1.5 turbo and 2.0 petrol"),
 ("HONDA", ["CR-V"], "PH", 2012, 2024, "HONDA", "CR-V", "Same car, petrol and hybrid"),
 ("HONDA", ["JAZZ"], "PH", 2008, 2020, "HONDA", "FIT", "Jazz is sold as the Fit in the US"),
 ("HONDA", ["HR-V"], "PH", 2016, 2022, "HONDA", "HR-V", "Same car (2016-2022)"),
 ("TOYOTA", ["RAV4"], "PH", 2013, 2024, "TOYOTA", "RAV4", "Same car, petrol and hybrid"),
 ("TOYOTA", ["PRIUS"], "H", 2010, 2024, "TOYOTA", "PRIUS", "Same car and hybrid system"),
 ("TOYOTA", ["COROLLA"], "PH", 2019, 2024, "TOYOTA", "COROLLA", "Same generation and hybrid system"),
 ("TOYOTA", ["C-HR"], "PH", 2018, 2022, "TOYOTA", "C-HR", "Same car"),
 ("TOYOTA", ["CAMRY"], "H", 2019, 2024, "TOYOTA", "CAMRY", "Same hybrid"),
 ("HYUNDAI", ["TUCSON"], "PH", 2016, 2024, "HYUNDAI", "TUCSON", "Same car, petrol engines"),
 ("HYUNDAI", ["KONA"], "PHE", 2018, 2024, "HYUNDAI", "KONA", "Same car"),
 ("HYUNDAI", ["SANTA"], "PH", 2013, 2024, "HYUNDAI", "SANTA FE", "Same car, petrol"),
 ("HYUNDAI", ["IONIQ"], "HE", 2017, 2022, "HYUNDAI", "IONIQ", "Same car"),
 ("HYUNDAI", ["I30"], "P", 2017, 2020, "HYUNDAI", "ELANTRA GT", "i30 is sold as the Elantra GT"),
 ("KIA", ["SPORTAGE"], "PH", 2011, 2024, "KIA", "SPORTAGE", "Same car, petrol engines"),
 ("KIA", ["NIRO"], "HE", 2017, 2024, "KIA", "NIRO", "Same car"),
 ("KIA", ["SORENTO"], "PH", 2011, 2024, "KIA", "SORENTO", "Same car, petrol"),
 ("KIA", ["SOUL"], "PE", 2010, 2022, "KIA", "SOUL", "Same car"),
 ("KIA", ["RIO"], "P", 2012, 2023, "KIA", "RIO", "Same car"),
 ("NISSAN", ["QASHQAI"], "P", 2017, 2022, "NISSAN", "ROGUE SPORT", "Qashqai is sold as the Rogue Sport (petrol, CVT)"),
 ("NISSAN", ["X-TRAIL"], "P", 2014, 2020, "NISSAN", "ROGUE", "X-Trail is sold as the Rogue (petrol, CVT)"),
 ("NISSAN", ["LEAF"], "E", 2011, 2024, "NISSAN", "LEAF", "Same car and battery"),
 ("NISSAN", ["JUKE"], "P", 2011, 2017, "NISSAN", "JUKE", "Same car, petrol"),
 ("VOLKSWAGEN", ["GOLF"], "PH", 2010, 2021, "VOLKSWAGEN", "GOLF", "Petrol TSI engines and DSG shared (US Golf/GTI)"),
 ("VOLKSWAGEN", ["TIGUAN"], "P", 2009, 2024, "VOLKSWAGEN", "TIGUAN", "Petrol TSI engines shared"),
 ("VOLKSWAGEN", ["ID.4", "ID4"], "E", 2021, 2024, "VOLKSWAGEN", "ID.4", "Same car"),
 ("AUDI", ["A3"], "PH", 2013, 2024, "AUDI", "A3", "Petrol engines shared"),
 ("AUDI", ["A4"], "P", 2009, 2024, "AUDI", "A4", "Petrol engines shared"),
 ("AUDI", ["Q5"], "PH", 2010, 2024, "AUDI", "Q5", "Petrol engines shared"),
 ("AUDI", ["Q3"], "P", 2015, 2024, "AUDI", "Q3", "Petrol engines shared"),
 ("BMW", ["3 SERIES"], "PH", 2012, 2024, "BMW", "3 SERIES", "Petrol engines shared (320i/330i/330e)"),
 ("BMW", ["5 SERIES"], "PH", 2011, 2024, "BMW", "5 SERIES", "Petrol engines shared"),
 ("BMW", ["X1"], "P", 2013, 2024, "BMW", "X1", "Petrol engines shared"),
 ("BMW", ["X3"], "PH", 2011, 2024, "BMW", "X3", "Petrol engines shared"),
 ("BMW", ["I3"], "EH", 2014, 2021, "BMW", "I3", "Same car"),
 ("MINI", ["MINI", "COOPER", "HATCH", "ONE"], "P", 2007, 2024, "MINI", "HARDTOP", "Mini hatch, petrol engines shared"),
 ("MINI", ["COUNTRYMAN"], "PH", 2011, 2024, "MINI", "COUNTRYMAN", "Same car, petrol"),
 ("MERCEDES-BENZ", ["C CLASS", "C"], "P", 2015, 2024, "MERCEDES-BENZ", "C-CLASS", "Petrol engines shared"),
 ("MERCEDES-BENZ", ["A CLASS", "A"], "P", 2019, 2024, "MERCEDES-BENZ", "A-CLASS", "Same generation, petrol"),
 ("MERCEDES-BENZ", ["GLC"], "P", 2016, 2024, "MERCEDES-BENZ", "GLC", "Petrol engines shared"),
 ("FORD", ["FOCUS"], "P", 2012, 2018, "FORD", "FOCUS", "Same generation; 1.6/2.0 petrol and PowerShift auto shared"),
 ("FORD", ["FIESTA"], "P", 2011, 2019, "FORD", "FIESTA", "Same generation; 1.0 EcoBoost and PowerShift auto shared"),
 ("FORD", ["KUGA"], "PH", 2013, 2024, "FORD", "ESCAPE", "Kuga is sold as the Escape (petrol and hybrid)"),
 ("FORD", ["MUSTANG"], "P", 2015, 2024, "FORD", "MUSTANG", "Same car"),
 ("FORD", ["RANGER"], "D", 2019, 2023, "FORD", "RANGER", "Same truck (US is petrol-only; chassis shared)"),
 ("VOLVO", ["XC90"], "PH", 2016, 2024, "VOLVO", "XC90", "Same car, petrol and plug-in"),
 ("VOLVO", ["XC60"], "PH", 2010, 2024, "VOLVO", "XC60", "Same car, petrol and plug-in"),
 ("VOLVO", ["XC40"], "PHE", 2019, 2024, "VOLVO", "XC40", "Same car"),
 ("LAND ROVER", ["DISCOVERY SPORT"], "P", 2015, 2024, "LAND ROVER", "DISCOVERY SPORT", "Same car, petrol Ingenium"),
 ("LAND ROVER", ["RANGE ROVER EVOQUE", "EVOQUE"], "P", 2012, 2024, "LAND ROVER", "RANGE ROVER EVOQUE", "Same car, petrol"),
 ("JAGUAR", ["F-PACE"], "P", 2017, 2024, "JAGUAR", "F-PACE", "Same car, petrol"),
 ("JAGUAR", ["XE"], "P", 2017, 2020, "JAGUAR", "XE", "Same car, petrol"),
 ("SUBARU", ["OUTBACK"], "P", 2010, 2024, "SUBARU", "OUTBACK", "Same car and boxer petrol"),
 ("SUBARU", ["FORESTER"], "P", 2009, 2024, "SUBARU", "FORESTER", "Same car and boxer petrol"),
 ("SUBARU", ["XV"], "P", 2013, 2023, "SUBARU", "CROSSTREK", "XV is sold as the Crosstrek"),
 ("TESLA", ["MODEL 3"], "E", 2019, 2024, "TESLA", "MODEL 3", "Same car"),
 ("TESLA", ["MODEL Y"], "E", 2021, 2024, "TESLA", "MODEL Y", "Same car"),
 ("TESLA", ["MODEL S"], "E", 2014, 2024, "TESLA", "MODEL S", "Same car"),
 ("MITSUBISHI", ["OUTLANDER"], "PH", 2014, 2021, "MITSUBISHI", "OUTLANDER", "Same car (PHEV in the US from 2018)"),
 ("JEEP", ["RENEGADE"], "P", 2015, 2023, "JEEP", "RENEGADE", "Same car, petrol"),
 ("FIAT", ["500"], "P", 2012, 2019, "FIAT", "500", "Same car, petrol"),
 ("PORSCHE", ["MACAN"], "P", 2015, 2024, "PORSCHE", "MACAN", "Same car"),
 ("LEXUS", ["NX"], "H", 2015, 2024, "LEXUS", "NX", "Same car and hybrid"),
 ("LEXUS", ["RX"], "H", 2010, 2024, "LEXUS", "RX", "Same car and hybrid"),
]

def get(url, cache):
    fn = os.path.join(cache, urllib.parse.quote(url, safe="")[-180:] + ".json")
    if os.path.exists(fn): return json.load(open(fn))
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
                d = json.load(r); json.dump(d, open(fn, "w")); time.sleep(0.15); return d
        except Exception as e:
            time.sleep(2)
    return {}

def comp(s):
    s = (s or "").split(":")[0].strip().upper()
    return s.split(",")[0].strip() if s else "UNKNOWN"

NICE = {"ELECTRICAL SYSTEM": "Electrics", "ENGINE": "Engine", "POWER TRAIN": "Gearbox / drivetrain", "FUEL/PROPULSION SYSTEM": "Fuel / propulsion",
        "AIR BAGS": "Airbags", "SERVICE BRAKES": "Brakes", "STEERING": "Steering", "SUSPENSION": "Suspension", "STRUCTURE": "Body / structure",
        "VEHICLE SPEED CONTROL": "Speed control", "ENGINE AND ENGINE COOLING": "Engine / cooling", "EXTERIOR LIGHTING": "Lights",
        "VISIBILITY": "Visibility", "FORWARD COLLISION AVOIDANCE": "Collision avoidance", "BACK OVER PREVENTION": "Reversing camera",
        "SEAT BELTS": "Seat belts", "SEATS": "Seats", "WHEELS": "Wheels", "TIRES": "Tyres", "LATCHES/LOCKS/LINKAGES": "Locks / latches",
        "UNKNOWN OR OTHER": "Other", "HYBRID PROPULSION SYSTEM": "Hybrid system", "ELECTRONIC STABILITY CONTROL (ESC)": "Stability control",
        "LANE DEPARTURE": "Lane assist", "EQUIPMENT": "Equipment", "COMMUNICATION": "Infotainment / comms", "PARKING BRAKE": "Parking brake",
        "SERVICE BRAKES, HYDRAULIC": "Brakes", "SERVICE BRAKES, ELECTRIC": "Brakes", "ENGINE AND ENGINE COOLING": "Engine / cooling"}
def nice(c):
    c = c.upper().strip()
    if c in NICE: return NICE[c]
    for k, v in NICE.items():
        if c.startswith(k): return v
    return c.title()[:24]

def main(tsb_dir, cache, out):
    os.makedirs(cache, exist_ok=True)
    want = {(m[5], m[6]) for m in MAP}
    tsb = collections.defaultdict(lambda: collections.defaultdict(lambda: [set(), set(), collections.Counter()]))  # (make,model)->year->[ids, warranty ids, comps]
    for f in sorted(glob.glob(os.path.join(tsb_dir, "TSBS_RECEIVED_*.txt"))):
        for line in open(f, encoding="latin-1"):
            p = line.rstrip("\n").split("\t")
            if len(p) < 14: continue
            k = (p[7].strip().upper(), p[8].strip().upper())
            if k not in want: continue
            try: y = int(p[9])
            except: continue
            t = tsb[k][y]; t[0].add(p[0])
            if "WARRANTY" in p[6].upper(): t[1].add(p[0])
            t[2][nice(comp(p[10]))] += 1
    data = {"v": 1, "built": time.strftime("%Y-%m-%d"), "models": []}
    for ukmk, keys, fuels, y0, y1, usmk, usmd, why in MAP:
        years = {}
        for y in range(y0, y1 + 1):
            cq = get(f"https://api.nhtsa.gov/complaints/complaintsByVehicle?make={urllib.parse.quote(usmk)}&model={urllib.parse.quote(usmd)}&modelYear={y}", cache)
            rq = get(f"https://api.nhtsa.gov/recalls/recallsByVehicle?make={urllib.parse.quote(usmk)}&model={urllib.parse.quote(usmd)}&modelYear={y}", cache)
            cc = collections.Counter()
            res = cq.get("results") or []
            for r in res:
                for c in (r.get("components") or "").split(","):
                    if c.strip(): cc[nice(c)] += 1
            rec = rq.get("results") or []
            rc = collections.Counter(nice(comp(r.get("Component"))) for r in rec)
            t = tsb.get((usmk, usmd), {}).get(y)
            years[y] = {"c": len(res), "cTop": cc.most_common(3), "r": len(rec), "rTop": rc.most_common(2),
                        "t": len(t[0]) if t else 0, "w": len(t[1]) if t else 0, "tTop": t[2].most_common(2) if t else []}
        data["models"].append({"mk": ukmk, "keys": keys, "fu": fuels, "us": usmk.title() + " " + usmd.title(), "why": why, "y": years})
        print(ukmk, keys[0], sum(v["c"] for v in years.values()), "complaints", flush=True)
    js = ("/* NHTSA (US) complaints, recalls and manufacturer service bulletins for UK models with a US twin. Public domain (US government work).\n"
          "   Built by tools/build-nhtsa.py. Text notes only, Low confidence, never scored. */\n"
          "window.T3_NHTSA=" + json.dumps(data, separators=(",", ":")) + ";\n")
    open(out, "w").write(js); print("wrote", out, len(js))

if __name__ == "__main__": main(*sys.argv[1:4])
