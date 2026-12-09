// Car profile card on Add car (home.html): plate lookup shows the card, Populate fills the tiles, Edit reveals the fields, Save keeps the same fields.
// Mocked Worker responses only; no network. Run: node car-profile.test.mjs
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const garage = path.dirname(fileURLToPath(import.meta.url));
async function loadPlaywright() { try { return await import("playwright"); } catch {} return await import(pathToFileURL("/tmp/pw-install/node_modules/playwright/index.mjs").href); }
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, "http://x").pathname); if (rel === "/") rel = "/home.html";
  const f = path.normalize(path.join(garage, rel)); if (!f.startsWith(garage)) { res.writeHead(403); res.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); res.end(d); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port, W = "https://dipstick-mot.chris-pearson-testing.workers.dev";
const J = (o, s = 200) => ({ status: s, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
const { chromium } = await loadPlaywright();
const exe = fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
let ok = 0; const errs = [];
try {
  const c = await browser.newContext({ viewport: { width: 412, height: 1500 }, isMobile: true, hasTouch: true, locale: "en-GB", permissions: ["geolocation"], geolocation: { latitude: 54.047, longitude: -2.801 } });
  await c.addInitScript(() => { try { if (!sessionStorage.getItem("__s")) { sessionStorage.setItem("__s", "1"); localStorage.setItem("d3.splashSeen", "1"); localStorage.setItem("gt.locAsked", "1"); } } catch (e) {} });
  await c.route("**/*", (r) => {
    const u = new URL(r.request().url()); if (u.origin === origin) return r.continue(); if (u.origin !== W) return r.abort();
    if (u.pathname === "/spec") return r.fulfill(J({ community: {}, rdw: null, dvla: { co2: 137, year: 2019, cc: 1499, fuel: "PETROL" } }));
    if (u.pathname === "/ves") return r.fulfill(J({ make: "FORD", colour: "BLUE", fuelType: "PETROL", engineCapacity: 1499, co2Emissions: 137, yearOfManufacture: 2019, euroStatus: "EURO 6", taxStatus: "Taxed", taxDueDate: "2027-03-01", motStatus: "Valid", motExpiryDate: "2027-03-13" }));
    if (u.searchParams.get("tax")) return r.fulfill(J({ tax: "Taxed", source: "DVLA", dvla: { taxDueDate: "2027-03-01", taxStatus: "Taxed" } }));
    if (u.searchParams.get("plate") === "ZZ99ZZZ") return r.fulfill(J({}));
    return r.fulfill(J({ make: "FORD", model: "FOCUS", firstUsedDate: "2019-03-14", fuelType: "Petrol", primaryColour: "Blue", engineSize: "1499", motTests: [{ completedDate: "2026-03-12T10:00:00.000Z", expiryDate: "2027-03-13", odometerValue: "41820", odometerUnit: "MI", testResult: "PASSED", defects: [] }] }));
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const step = (n) => { ok++; console.log("ok -", n); };
  await p.goto(origin + "/home.html"); await p.waitForTimeout(1200);
  await p.fill("#emptyPlate", "AB19 CDE"); await p.click("#emptyGo"); await p.waitForTimeout(2500);
  assert.ok(await p.isVisible("#carProfile"), "card shows after the plate is searched");
  assert.ok(!(await p.isVisible("#fName")), "plain boxes are behind Edit");
  const t = await p.innerText("#carProfile");
  for (const w of ["Ford Focus", "Blue", "2019", "1,499 cc", "Petrol", "137 g/km", "Taxed", "MOT valid"]) assert.ok(t.includes(w), "card has " + w);
  step("plate lookup shows the profile card (DVLA + MOT details)");
  assert.ok((await p.innerText(".cpStats")).includes("\u2014"), "figures empty before Populate");
  await p.click("#btnPopulate"); await p.waitForTimeout(3000);
  const t2 = await p.innerText("#carProfile");
  for (const w of ["148", "bhp", "177", "8.5", "130", "1334", "46", "47.8"]) assert.ok(t2.includes(w), "tile has " + w);
  assert.equal(await p.inputValue("#fBhp"), "148");
  step("Populate details fills the tiles and the underlying fields");
  await p.click("#cpEdit"); await p.waitForTimeout(300);
  assert.ok(await p.isVisible("#fName") && await p.isVisible("#fBhp") && await p.isVisible("#fTank"), "Edit reveals the fields");
  await p.fill("#fBhp", "170"); assert.ok((await p.innerText("#carProfile")).includes("170"), "card follows edits");
  await p.click("#cpEdit"); assert.ok(!(await p.isVisible("#fName")), "Done hides them again");
  step("Edit reveals the fields, edits show on the card");
  await p.click("#btnSave"); await p.waitForTimeout(600);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("gt.garage")).cars[0]);
  assert.equal(saved.plate, "AB19CDE"); assert.equal(saved.bhp, "170"); assert.equal(saved.tank, "46"); assert.equal(saved.mpg, "47.8"); assert.equal(saved.fuel, "petrol"); assert.equal(saved.mot, "2027-03-13");
  step("Save writes the same gt.garage fields");
  await p.click("#btnEdit"); await p.waitForTimeout(1500);
  assert.ok(await p.isVisible("#carProfile") && !(await p.isVisible("#fName")) && (await p.innerText("#carProfile")).includes("170"), "saved car opens on the card");
  assert.ok(await p.isVisible("#btnDelete"), "Delete car is shown when editing a saved car");
  await p.click("#btnClose");
  await p.click("#btnAdd"); await p.waitForTimeout(500);
  assert.ok(!(await p.isVisible("#carProfile")) && await p.isVisible("#fName"), "a new Add car starts as the plain form");
  assert.ok(!(await p.isVisible("#btnDelete")), "Delete car is not shown in Add mode");
  await p.fill("#fPlate", "ZZ99ZZZ"); await p.click("#btnLookup"); await p.waitForTimeout(1500);
  assert.ok(!(await p.isVisible("#carProfile")) && await p.isVisible("#fName"), "unknown plate: no card, boxes stay");
  step("saved car opens on the card; unknown plate falls back to the plain form");
  assert.deepEqual(errs, [], "no console errors: " + errs.join(" | "));
  step("no console or page errors");
} finally { await browser.close(); server.close(); }
console.log("car-profile tests ok (" + ok + " steps)");
