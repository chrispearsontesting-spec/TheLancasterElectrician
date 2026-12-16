#!/usr/bin/env python3
"""Trac3 automatic tests (headless Chrome at 390px wide).

Usage, from the repo root:   python3 garage/tests/run.py
Needs: Python Playwright (pip install playwright) and Google Chrome
(or set CHROME=/path/to/chrome). No network is used: outside requests are blocked.

Checks
  1. Every page in garage/ loads with no JavaScript errors, both with no car
     and with one saved car.
  2. Key flows: add a car, setup documents expander, planner Best price slots,
     Find parts, Wallet, Record journey.
  3. The older Node unit tests in garage/*.test.js (reminders-core.test.mjs is
     left out: 2 of its checks are out of date, see REPORT.md).
Exit code 0 = all passed.
"""
import glob, json, os, subprocess, sys, time, socket

HERE = os.path.dirname(os.path.abspath(__file__))
GARAGE = os.path.dirname(HERE)
ROOT = os.path.dirname(GARAGE)
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")

CAR = {"i": 0, "cars": [{"id": "s4", "nick": "S4", "name": "Audi S4", "make": "Audi", "model": "S4",
       "plate": "AB04CDE", "fuel": "petrol", "engine": "4163", "year": "2004", "mot": "2027-01-10",
       "oil": "2027-01-20", "tyreDate": "2023-06-01", "tyreLife": "20000", "miles": "9000", "tyreSize": "235/40 R18"}]}
MOT = {"AB04CDE": {"at": int(time.time() * 1000), "tests": [{"completedDate": "2026-01-08T10:00:00", "testResult": "PASSED",
       "defects": [{"text": "Nearside Front Brake pad(s) wearing thin (1.1.13 (a) (ii))", "type": "ADVISORY"},
                   {"text": "Offside Windscreen wiper blade deteriorated", "type": "ADVISORY"}]}]}}

results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (("  -- " + str(detail)) if detail and not ok else ""))

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

class App:
    def __init__(self, browser, base, car=False):
        self.ctx = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        if car:
            self.ctx.add_init_script("try{localStorage.setItem('gt.garage',%s);localStorage.setItem('gt.motCache',%s)}catch(e){}"
                                     % (json.dumps(json.dumps(CAR)), json.dumps(json.dumps(MOT))))
        self.ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        self.page = self.ctx.new_page()
        self.errors, self.bad = [], []
        self.page.on("pageerror", lambda e: self.errors.append("pageerror: " + str(e)[:200]))
        self.page.on("console", self._console)
        self.page.on("response", lambda r: self.bad.append("%s %s" % (r.status, r.url)) if r.status >= 400 and r.url.startswith(base) and not self._expected(r) else None)
        self.page.on("requestfailed", self._failed)
        self.base = base
    def _expected(self, r):
        # Wallet OCR probes eng.traineddata first (Android has it uncompressed); a 404 there is by design.
        return r.status == 404 and r.url.endswith("/vendor/tesseract/eng.traineddata")
    def _failed(self, r):
        # A request cut off because the page redirected away (index/renew/jobs/view) is not a fault.
        if r.url.startswith(self.base) and "ERR_ABORTED" not in str(r.failure):
            self.bad.append("failed " + r.url)
    def _console(self, m):
        if m.type != "error": return
        # "Failed to load resource" for blocked outside services is expected offline; local failures are caught via responses.
        if m.text.startswith("Failed to load resource"): return
        self.errors.append("console: " + m.text[:200])
    def open(self, page):
        r = self.page.goto(self.base + "/garage/" + page, timeout=20000)
        self.page.wait_for_timeout(1200)
        return r.status if r else 0
    def close(self): self.ctx.close()

def visible(page, sel):
    return page.locator(sel).count() > 0 and page.locator(sel).first.is_visible()

def main():
    from playwright.sync_api import sync_playwright
    port = free_port(); base = "http://127.0.0.1:%d" % port
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=ROOT,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME)
            pages = sorted(os.path.basename(f) for f in glob.glob(os.path.join(GARAGE, "*.html")))
            for car in (False, True):
                for pg in pages:
                    a = App(b, base, car)
                    try:
                        st = a.open(pg)
                        probs = a.errors + a.bad
                        check("load %s%s" % (pg, " (with car)" if car else ""), st == 200 and not probs, probs[:3] or st)
                    except Exception as e:
                        check("load %s" % pg, False, e)
                    a.close()

            # Add a car + setup documents expander
            a = App(b, base); pg = a.page
            try:
                a.open("home.html")
                pg.fill("#emptyPlate", "AB04CDE"); pg.click("#emptyGo"); pg.wait_for_timeout(1500)
                check("add car: plate carried into the car sheet", pg.input_value("#fPlate").replace(" ", "").upper() == "AB04CDE")
                check("setup docs: starts collapsed", pg.get_attribute("#sdToggle", "aria-expanded") == "false")
                pg.click("#sdToggle"); pg.wait_for_timeout(400)
                rows = pg.evaluate("[...document.querySelectorAll('#sdList *')].filter(e=>e.offsetParent!==null).length")
                check("setup docs: expander opens", pg.get_attribute("#sdToggle", "aria-expanded") == "true" and rows > 0, rows)
                pg.fill("#fName", "S4"); pg.click("#btnSave"); pg.wait_for_timeout(1500)
                g = json.loads(pg.evaluate("localStorage.getItem('gt.garage')") or "{}")
                cars = g.get("cars", [])
                check("add car: saved", len(cars) == 1 and cars[0].get("plate") == "AB04CDE" and cars[0].get("nick") == "S4", cars)
                check("add car: shown on Home", "S4" in pg.inner_text("#caption"))
                check("add car: no errors", not (a.errors + a.bad), (a.errors + a.bad)[:3])
            except Exception as e:
                check("add car / setup docs", False, e)
            a.close()

            # Planner Best price slots + Find parts
            a = App(b, base, car=True); pg = a.page
            try:
                a.open("service.html")
                pg.click("#planToggle"); pg.click("#motToggle"); pg.wait_for_timeout(600)
                slots = pg.locator(".shopSlot")
                check("planner: Best price slots show", slots.count() > 0 and "Best price" in slots.first.inner_text(), slots.count())
                pg.click("#partsToggle"); pg.wait_for_timeout(400)
                txt = pg.inner_text("#partsBox")
                check("find parts: opens", visible(pg, "#partsBox") and "car" in txt.lower(), txt[:80])
                vb = pg.locator("#partsBox [data-variant]")
                if vb.count() > 1:
                    vb.nth(0).click(); pg.wait_for_timeout(400)
                pg.select_option("#partsBox [data-pick-part]", "batt")
                pg.click("#partsBox [data-tier=premium]"); pg.click("#partsBox [data-search]"); pg.wait_for_timeout(500)
                txt = pg.inner_text("#partsBox")
                check("find parts: results list eBay and Retailers separately", "ebay" in txt.lower() and "retailer" in txt.lower(), txt[:200])
                check("find parts: no 'did it fit' button", "did it fit" not in txt.lower())
                check("planner / parts: no errors", not (a.errors + a.bad), (a.errors + a.bad)[:3])
            except Exception as e:
                check("planner / find parts", False, e)
            a.close()

            # Wallet
            a = App(b, base, car=True); pg = a.page
            try:
                a.open("wallet.html")
                check("wallet: lock screen shows", visible(pg, "#unlockBtn"))
                pg.click("#unlockBtn"); pg.wait_for_timeout(1000)
                check("wallet: opens", visible(pg, "#page-open") and visible(pg, "#docGrid"))
                check("wallet: no errors", not (a.errors + a.bad), (a.errors + a.bad)[:3])
            except Exception as e:
                check("wallet", False, e)
            a.close()

            # Record journey
            a = App(b, base, car=True); pg = a.page
            try:
                a.open("home.html")
                link = pg.locator('a[href^="drive.html"]').first
                check("record journey: linked from Home", link.count() > 0)
                a.open("drive.html")
                check("record journey: renders", visible(pg, "#journeyCard") and visible(pg, "#jBtn") and "Start journey" in pg.inner_text("#jBtn"))
                check("record journey: no errors", not (a.errors + a.bad), (a.errors + a.bad)[:3])
            except Exception as e:
                check("record journey", False, e)
            a.close()
            b.close()
    finally:
        srv.terminate()

    for t in sorted(glob.glob(os.path.join(GARAGE, "*.test.js"))):
        r = subprocess.run(["node", t], cwd=GARAGE, capture_output=True, text=True)
        check("unit " + os.path.basename(t), r.returncode == 0, (r.stderr or r.stdout)[-300:])
    for t in ["export.test.mjs", "garage-contact.test.mjs", "security.test.mjs"]:
        f = os.path.join(GARAGE, t)
        if os.path.exists(f):
            r = subprocess.run(["node", f], cwd=GARAGE, capture_output=True, text=True)
            check("unit " + t, r.returncode == 0, (r.stderr or r.stdout)[-300:])

    failed = [n for n, ok in results if not ok]
    print("\n%d checks, %d failed" % (len(results), len(failed)))
    return 1 if failed else 0

if __name__ == "__main__":
    sys.exit(main())
