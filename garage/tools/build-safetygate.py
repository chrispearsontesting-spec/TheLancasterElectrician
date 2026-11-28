#!/usr/bin/env python3
"""Build garage/data/safetygate-cars.js: EU Safety Gate alerts in the "Motor vehicles" category (passenger cars).

Source: Safety Gate - the EU rapid alert system for dangerous non-food products, European Commission,
weekly reports (XML distribution, CC0 1.0 per data.europa.eu record rapex-rapid-alert-system-non-food),
https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en
Usage: python3 build-safetygate.py <urls.txt> <cache dir> ../data/safetygate-cars.js
"""
import sys, os, re, json, time, hashlib, urllib.request
import xml.etree.ElementTree as ET

def fetch(u, cache):
    fn = os.path.join(cache, hashlib.md5(u.encode()).hexdigest() + ".xml")
    if os.path.exists(fn) and os.path.getsize(fn) > 200: return open(fn, "rb").read()
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
                b = r.read(); open(fn, "wb").write(b); time.sleep(0.6); return b
        except Exception:
            time.sleep(3)
    return b""

def short(s, n=110):
    s = re.sub(r"\s+", " ", s or "").strip()
    s = re.split(r"(?<=\.)\s", s)[0]
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "…"

def main(urls, cache, out):
    os.makedirs(cache, exist_ok=True)
    rows, seen = [], set()
    for u in open(urls).read().split():
        b = fetch(u, cache)
        if not b: continue
        try: root = ET.fromstring(b)
        except ET.ParseError: continue
        for n in root.iter("notifications"):
            cat = (n.findtext("category") or "")
            if "motor vehicle" not in cat.lower(): continue
            prod = (n.findtext("product") or "").strip()
            if prod and not re.search(r"car|vehicle|suv|automobile", prod, re.I): continue
            case = n.findtext("caseNumber") or ""
            if case in seen: continue
            seen.add(case)
            brand = (n.findtext("brand") or "").strip().upper()
            name = (n.findtext("name") or "").strip().upper()
            typ = (n.findtext("type_numberOfModel") or "").strip()
            prodd = (n.findtext("productionDates") or "").strip()
            yrs = [int(y) for y in re.findall(r"\b(19[89]\d|20[0-3]\d)\b", prodd + " " + typ)]
            rows.append([brand, name, min(yrs) if yrs else 0, max(yrs) if yrs else 0, (n.findtext("riskType") or "").strip(),
                         short(n.findtext("danger")), (n.findtext("publicationDate") or "")[-4:], case, (n.findtext("level") or "").strip()])
    # slim for the phone: only rows we can match (a model name and production years), danger text dropped (the app shows risk, year and case number), level as S (serious) or blank
    rows = [r[:5] + ["", r[6], r[7], "S" if "serious" in r[8].lower() else ""]
            for r in rows if r[2] and (r[0] or r[1])]
    rows.sort(key=lambda r: (r[0], r[1], -int(r[6] or 0)))
    js = ("/* EU Safety Gate alerts, category Motor vehicles (cars). Source: Safety Gate - the EU rapid alert system for dangerous\n"
          "   non-food products (ec.europa.eu/safety-gate-alerts), European Commission, weekly reports, CC0 1.0. (c) European Union.\n"
          "   Row: [brand, model, production from, to, risk, danger, year published, case number, S = serious risk]. Built by tools/build-safetygate.py. */\n"
          "window.T3_SAFETYGATE=" + json.dumps(rows, separators=(",", ":"), ensure_ascii=False) + ";\n")
    open(out, "w").write(js); print("wrote", out, len(js), len(rows), "alerts")

if __name__ == "__main__": main(*sys.argv[1:4])
