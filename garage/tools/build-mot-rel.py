#!/usr/bin/env python3
"""Build garage/data/mot-rel.js: reliability tables from DVSA anonymised MOT data, 2018-2025.

Source: DVSA / DfT anonymised MOT test data (results + failure items + lookups),
https://www.data.gov.uk/dataset/e3939ef8-30c7-4ca8-9c7c-ad9475cc9b2f/anonymised-mot-test and
https://open.data.dvsa.gov.uk/mot-anonymised/index.html
Contains public sector information licensed under the Open Government Licence v3.0.

Two stages (needs duckdb in a venv):
  year <YYYY> <results csv glob> <items csv glob> <lookup dir> <out dir>
      one year -> <out dir>/<YYYY>.parquet (counts per make|model|fuel|age|mileage band|first-use year)
  ship <agg dir> <out js>
      all years -> compact on-device table (lazy-loaded by buy-compare.js)

Rules: class 4, normal tests (NT), result P / F / PRS, tests from 20 May 2018 (new defect rules) on.
First-time pass = P (PRS and F both count as a miss, as DVSA reports it).
Component fail = at least one F or PRS item in that MOT section. Rust / smoke-emissions / oil-leak tags
come from the standard defect wording (tester free text is not in the bulk data).
"""
import sys, os, json, duckdb

FUEL = "CASE fuel_type WHEN 'PE' THEN 'P' WHEN 'DI' THEN 'D' WHEN 'HY' THEN 'H' WHEN 'EL' THEN 'E' ELSE 'O' END"
GROUPS = {"B": "Brakes", "U": "Suspension", "S": "Steering", "L": "Lamps and electrics", "T": "Tyres and wheels",
          "C": "Body, structure and corrosion", "E": "Exhaust, emissions and leaks", "V": "Visibility, wipers and mirrors", "R": "Seat belts and airbags"}
SECTION = {20003: "B", 5430: "B", 20218: "U", 5190: "U", 20106: "S", 5100: "S", 20158: "L", 5000: "L",
           20449: "T", 20448: "T", 5650: "T", 5670: "T", 20310: "C", 5690: "C", 20385: "E", 5730: "E",
           20147: "V", 5750: "V", 20366: "R", 5680: "R"}
RUST = r"corro"
EMIS = r"(smoke|particulate|dpf|emission|lambda|malfunction indicator|catalyst|co content|hc content|nox|exhaust gas)"
OIL = r"(oil leak|leaking oil|oil.{0,30}leak|leak.{0,30}oil)"

def con_():
    c = duckdb.connect()
    c.execute("SET memory_limit='6GB'; SET threads=6; SET preserve_insertion_order=false; SET temp_directory='/workspace/trac3-data/duck-tmp'")
    return c

def year(y, res_glob, item_glob, lk, out_dir):
    c = con_()
    c.execute(f"""CREATE TABLE grp AS WITH RECURSIVE g AS (
        SELECT test_item_id::INT id, parent_id::INT parent FROM read_csv('{lk}/dft_item_group_extract.csv', header=true, all_varchar=true) WHERE test_class_id='4'),
      up(id, top) AS (SELECT id, id FROM g WHERE parent=0 AND id<>0 UNION ALL SELECT g.id, up.top FROM g JOIN up ON g.parent=up.id)
      SELECT id, top FROM up""")
    sec = " ".join(f"WHEN {k} THEN '{v}'" for k, v in SECTION.items())
    c.execute(f"""CREATE TABLE rfr AS SELECT d.rfr_id::INT rfr, CASE grp.top {sec} ELSE 'X' END g,
        lower(coalesce(d.rfr_desc,'')||' '||coalesce(d.rfr_insp_manual_desc,'')||' '||coalesce(d.rfr_advisory_text,'')) tx
        FROM read_csv('{lk}/dft_item_detail_extract.csv', header=true, all_varchar=true) d LEFT JOIN grp ON grp.id=d.test_item_id::INT
        WHERE d.test_class_id='4'""")
    c.execute(f"""ALTER TABLE rfr ADD COLUMN rust BOOLEAN; UPDATE rfr SET rust = regexp_matches(tx,'{RUST}');
                  ALTER TABLE rfr ADD COLUMN emis BOOLEAN; UPDATE rfr SET emis = regexp_matches(tx,'{EMIS}') AND NOT regexp_matches(tx,'{RUST}') AND NOT regexp_matches(tx,'^(not tested|obviously modified)');
                  ALTER TABLE rfr ADD COLUMN oil BOOLEAN; UPDATE rfr SET oil = regexp_matches(tx,'{OIL}')""")
    c.execute(f"""CREATE TABLE t AS SELECT TRY_CAST(test_id AS BIGINT) test_id, upper(trim(make)) mk, upper(trim(model)) md, {FUEL} fu,
        date_diff('year', TRY_CAST(first_use_date AS DATE), TRY_CAST(left(test_date,10) AS DATE)) age,
        year(TRY_CAST(first_use_date AS DATE)) my, TRY_CAST(test_mileage AS INT) mi, test_result r
      FROM read_csv('{res_glob}', header=true, all_varchar=true, ignore_errors=true, union_by_name=true)
      WHERE test_class_id='4' AND test_type='NT' AND test_result IN ('P','F','PRS') AND TRY_CAST(left(test_date,10) AS DATE) >= DATE '2018-05-20'""")
    c.execute("DELETE FROM t WHERE age IS NULL OR age<3 OR age>40 OR mk IS NULL OR mk='' OR md IS NULL OR md='' OR md='UNCLASSIFIED'")
    flags = ", ".join([f"bool_or(r.g='{k}' AND i.rfr_type_code IN ('F','P')) g{k}" for k in GROUPS] +
        ["bool_or(r.rust) ra", "bool_or(r.rust AND i.rfr_type_code IN ('F','P')) rf", "bool_or(r.emis) ea", "bool_or(r.oil) oa",
         "bool_or(coalesce(i.dangerous_mark,'') IN ('D','Y','1','true')) dg"])
    c.execute(f"""CREATE TABLE fl AS SELECT TRY_CAST(i.test_id AS BIGINT) test_id, {flags}
        FROM read_csv('{item_glob}', header=true, all_varchar=true, ignore_errors=true, union_by_name=true) i
        JOIN rfr r ON r.rfr=TRY_CAST(i.rfr_id AS INT) GROUP BY 1""")
    sums = ", ".join([f"sum(coalesce(g{k},false)::INT) g{k}" for k in GROUPS] + [f"sum(coalesce({k},false)::INT) {k}" for k in ("ra", "rf", "ea", "oa", "dg")])
    c.execute(f"""COPY (SELECT mk, md, fu, age, my,
          CASE WHEN mi IS NULL OR mi<=0 THEN -1 WHEN mi<30000 THEN 0 WHEN mi<60000 THEN 1 WHEN mi<90000 THEN 2 WHEN mi<120000 THEN 3 WHEN mi<150000 THEN 4 ELSE 5 END mb,
          count(*) n, sum((r='P')::INT) p, sum((r='PRS')::INT) prs, sum(CASE WHEN mi>0 AND mi<500000 THEN mi ELSE 0 END)::BIGINT msum,
          sum((mi>0 AND mi<500000)::INT) mn, {sums}
        FROM t LEFT JOIN fl USING(test_id) GROUP BY ALL) TO '{out_dir}/{y}.parquet' (FORMAT parquet)""")
    print(y, c.execute(f"SELECT sum(n), sum(p)*1.0/sum(n) FROM '{out_dir}/{y}.parquet'").fetchone(), flush=True)

BANDS = [(3, 5, "a"), (6, 8, "b"), (9, 11, "c"), (12, 14, "d"), (15, 19, "e"), (20, 99, "f")]
MIN = 300

def ship(agg, out):
    c = con_()
    G = list(GROUPS)
    band = "CASE " + " ".join(f"WHEN age BETWEEN {a} AND {b} THEN '{k}'" for a, b, k in BANDS) + " END"
    c.execute(f"CREATE TABLE a AS SELECT *, {band} bd FROM read_parquet('{agg}/*.parquet')")
    c.execute("""ALTER TABLE a ADD COLUMN mkey VARCHAR; UPDATE a SET mkey = CASE WHEN regexp_matches(md,'^[0-9]+ [A-Z]') THEN regexp_extract(md,'^([0-9]+ [A-Z0-9-]+)',1) ELSE split_part(md,' ',1) END""")
    meas = "sum(n) n, sum(p) p, sum(prs) prs, sum(msum) msum, sum(mn) mn, " + ", ".join(f"sum(g{k}) g{k}" for k in G) + ", sum(ra) ra, sum(rf) rf, sum(ea) ea, sum(oa) oa, sum(dg) dg"
    def pm(x, n): return int(round(1000.0 * x / n)) if n else 0
    def cellrow(r, off):
        n, p, prs, msum, mn = r[off:off + 5]
        rest = r[off + 5:]
        gs = [pm(v, n) for v in rest[:len(G)]]
        ra, rf, ea, oa, dg = rest[len(G):]
        return [int(n), pm(p, n), pm(prs, n), int(msum / mn) if mn else 0] + gs + [pm(ra, n), pm(rf, n), pm(ea, n), pm(oa, n), pm(dg, n)]
    def table(keys):
        rows = c.execute(f"SELECT {keys}, bd, {meas} FROM a WHERE bd IS NOT NULL GROUP BY ALL HAVING sum(n)>={MIN}").fetchall()
        k = len(keys.split(","))
        d = {}
        for r in rows:
            d.setdefault("|".join(str(x) for x in r[:k]), {})[r[k]] = cellrow(r, k + 1)
        return d
    uk = table("'UK'")["UK"]
    make = table("mk, fu")
    model = table("mk, md, fu")
    mkey = table("mk, mkey, fu")
    for key, v in mkey.items():
        if key not in model: model[key] = v
    rows = c.execute(f"SELECT bd, mb, {meas} FROM a WHERE bd IS NOT NULL AND mb>=0 GROUP BY ALL").fetchall()
    ukm = {}
    for r in rows: ukm.setdefault(r[0], {})[str(r[1])] = cellrow(r, 2)
    c.execute("CREATE TABLE ukage AS SELECT age, sum(p)*1.0/sum(n) ukp FROM a GROUP BY age")
    trend = {}
    for keys in ("mk, md, fu", "mk, mkey, fu"):
        rows = c.execute(f"""SELECT {keys}, my, sum(n) n, sum(p) p, sum(n*ukp) e FROM a JOIN ukage USING(age)
            WHERE my BETWEEN 1995 AND 2023 GROUP BY ALL HAVING sum(n)>=500""").fetchall()
        for r in rows:
            key = "|".join(r[:3])
            if keys.endswith("mkey, fu") and key in trend and str(r[3]) in trend[key]: continue
            trend.setdefault(key, {})[str(r[3])] = int(round(100 * r[5] / r[6])) if r[6] else 100
    trend = {k: v for k, v in trend.items() if k in model and len(v) >= 2}
    files = [r[0] for r in c.execute(f"SELECT DISTINCT filename FROM read_parquet('{agg}/*.parquet', filename=true)").fetchall()]
    yrs = sorted(int(os.path.basename(f)[:4]) for f in files)
    total = c.execute("SELECT sum(n) FROM a WHERE bd IS NOT NULL").fetchone()[0]
    data = {"v": 1, "years": [yrs[0], yrs[-1]], "tests": int(total),
            "cols": ["n", "pass", "prs", "miles"] + ["g" + k for k in G] + ["rust", "rustFail", "emis", "oil", "danger"],
            "groups": GROUPS, "bands": {k: f"{a}-{b}" if b < 99 else f"{a}+" for a, b, k in BANDS},
            "mbands": ["under 30k", "30-60k", "60-90k", "90-120k", "120-150k", "150k+"],
            "uk": uk, "ukMiles": ukm, "make": make, "model": model, "trend": trend}
    js = ("/* DVSA anonymised MOT data " + f"{yrs[0]}-{yrs[-1]}" + " (tests from 20 May 2018), aggregated by tools/build-mot-rel.py.\n"
          "   Contains public sector information licensed under the Open Government Licence v3.0.\n"
          "   Cell = [tests, first-time pass, PRS, avg miles, fail per mille by group..., rust any, rust fail, smoke/emissions, oil leak, dangerous] per mille. */\n"
          "window.T3_MOTREL=" + json.dumps(data, separators=(",", ":")) + ";\n")
    open(out, "w").write(js)
    print("wrote", out, len(js), "bytes;", len(model), "models;", len(make), "makes;", len(trend), "trends; tests", total)

if __name__ == "__main__":
    if sys.argv[1] == "year": year(*sys.argv[2:7])
    else: ship(*sys.argv[2:4])
