#!/usr/bin/env python3
"""Build garage/data/survival-uk.js: how many of each car model are still registered (licensed or SORN).

Source: DfT / DVLA vehicle licensing statistics data files, df_VEH0124_AM.csv and df_VEH0124_NZ.csv,
https://www.gov.uk/government/statistical-data-sets/vehicle-licensing-statistics-data-files
Contains public sector information licensed under the Open Government Licence v3.0.

For each make + generic model + year first used: survival = vehicles at end of the latest year / the most
there ever were in the file (2014 on). Index = that survival / survival of all cars first used the same year
(100 = average; 110 = 10% more still about). Cars only; cohorts with fewer than MIN at their peak are dropped.
Usage: python3 build-survival.py df_VEH0124_AM.csv df_VEH0124_NZ.csv ../data/survival-uk.js
"""
import sys, csv, json, re
from collections import defaultdict

MIN = 300
def num(s):
    try: return int(s)
    except: return 0

def main(a, b, out):
    cnt = defaultdict(lambda: defaultdict(int))  # (make, gen, yfu) -> {year: n}
    years = None
    for f in (a, b):
        r = csv.reader(open(f, encoding="latin-1"))
        h = [x.lstrip("\ufeff").lstrip("ï»¿") for x in next(r)]
        ycols = [(i, int(c)) for i, c in enumerate(h) if re.fullmatch(r"\d{4}", c)]
        years = sorted(y for _, y in ycols)
        for row in r:
            if row[0] != "Cars": continue
            try: yfu = int(row[4])
            except: continue
            if yfu < 1995: continue
            mk = row[1].strip().upper(); gen = row[2].strip().upper()
            if not gen or "MISSING" in gen or "MODEL" == gen: continue
            md = gen[len(mk):].strip() if gen.startswith(mk + " ") else gen
            d = cnt[(mk, md, yfu)]
            for i, y in ycols: d[y] += num(row[i])
    last = years[-1]
    allc = defaultdict(lambda: defaultdict(int))
    for (mk, md, yfu), d in cnt.items():
        for y, n in d.items(): allc[yfu][y] += n
    base = {}
    for yfu, d in allc.items():
        peak = max(d.values()) if d else 0
        if peak: base[yfu] = d.get(last, 0) / peak
    out_d = defaultdict(dict)
    for (mk, md, yfu), d in cnt.items():
        peak = max(d.values()) if d else 0
        if peak < MIN or yfu not in base or yfu > last - 3: continue
        s = d.get(last, 0) / peak
        out_d[mk + "|" + md][yfu] = [round(100 * s / base[yfu]) if base[yfu] else 100, round(100 * s), peak]
    data = {"v": 1, "latest": last, "base": {str(k): round(100 * v) for k, v in sorted(base.items()) if k <= last - 3}, "model": {}}
    for k, v in out_d.items():
        ys = sorted(v)
        data["model"][k] = [ys[0], [v[y][0] if y in v else 0 for y in range(ys[0], ys[-1] + 1)],
                            [v[y][1] if y in v else 0 for y in range(ys[0], ys[-1] + 1)],
                            [min(999, v[y][2] // 100) if y in v else 0 for y in range(ys[0], ys[-1] + 1)]]
    js = ("/* DfT/DVLA vehicle licensing statistics (df_VEH0124), aggregated by tools/build-survival.py.\n"
          "   Contains public sector information licensed under the Open Government Licence v3.0.\n"
          "   model: 'MAKE|MODEL' -> [first year, index vs all cars (100 = average), % still registered, peak count in hundreds]. */\n"
          "window.T3_SURVIVAL=" + json.dumps(data, separators=(",", ":")) + ";\n")
    open(out, "w").write(js)
    print("wrote", out, len(js), "bytes", len(data["model"]), "models; base", data["base"])

if __name__ == "__main__": main(*sys.argv[1:4])
