// node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { tyreSize, viscosity, oilSpecs, litres, normaliseRow, normMpn, partOf } from "../src/normalise.js";
import { csvObjects } from "../src/csv.js";
import { discountFromText, normalisePromo, bestPerSeller } from "../src/vouchers.js";
import { tyreModel, buildFeed } from "../src/output.js";
import { corsOrigin } from "../src/index.js";
import { fetchEbayOffers, EBAY_ENABLED } from "../src/ebay-stub.js";

test("tyre size parsing", () => {
  assert.deepEqual(tyreSize("Davanti DX640 205/55 R16 91V"), { size: "205/55R16", rim: "16" });
  assert.deepEqual(tyreSize("Hankook 225/45ZR17 94Y"), { size: "225/45R17", rim: "17" });
  assert.equal(tyreSize("Tyre valve caps"), null);
});
test("oil viscosity, specs, litres", () => {
  assert.equal(viscosity("Castrol EDGE 5w30 LL"), "5W-30");
  assert.deepEqual(oilSpecs("VW 504.00 VW 507 00? ACEA C3 BMW LL-04"), ["ACEA C3", "VW 504.00", "BMW LL-04"]);
  assert.deepEqual(oilSpecs("Ford WSS-M2C913-D ACEA A5/B5"), ["ACEA A5/B5", "Ford WSS-M2C913-D"]);
  assert.equal(litres("Oil 5 Litre"), 5);
});
test("csv with quotes, commas and CRLF", async () => {
  const s = new Blob(['a,b\r\n1,"x, ""y\""\r\nz"\r\n']).stream();
  const rows = []; for await (const r of csvObjects(s)) rows.push(r);
  assert.deepEqual(rows, [{ a: "1", b: 'x, "y"\r\nz' }]);
});
test("rows skipped: out of stock, non-GBP, 1L oil, accessories", () => {
  const base = { productname: "X 205/55 R16", searchprice: "50", currency: "GBP", awdeeplink: "https://x/1" };
  assert.equal(normaliseRow({ ...base, instock: "0" }, "blackcircles", "tyre"), null);
  assert.equal(normaliseRow({ ...base, currency: "USD" }, "blackcircles", "tyre"), null);
  assert.equal(normaliseRow({ ...base, productname: "Valve caps" }, "blackcircles", "tyre"), null);
  assert.equal(normaliseRow({ ...base, productname: "Oil 5W-30 1L", merchantcategory: "Engine Oil" }, "ecp", "parts"), null);
  assert.equal(partOf({ productname: "Battery Charger 12V" }, "parts"), null);
});
test("MPN normalising matches across retailers", () => {
  assert.equal(normMpn("HU 719/7 x"), normMpn("HU719/7X"));
});
test("vouchers", () => {
  assert.deepEqual(discountFromText("20% off orders over £50"), { codePct: 20 });
  assert.deepEqual(discountFromText("£5 off tyres"), { codeOff: 5 });
  const now = Date.parse("2026-12-16");
  assert.equal(normalisePromo({ type: "voucher", advertiser: { id: 12639 }, title: "15% off", voucher: { code: "OLD" }, endDate: "2026-10-31" }, now), null);
  const b = bestPerSeller([{ seller: "ecp", code: "A", codePct: 10 }, { seller: "ecp", code: "B", codePct: 20 }]);
  assert.equal(b.ecp.code, "B");
});
test("tyre grouping by model and rim", () => {
  assert.equal(tyreModel("Michelin Primacy 4+ 205/55R16 91V"), "Michelin Primacy 4+");
  const f = buildFeed({ offers: [
    { id: "b:1", seller: "blackcircles", src: "retailer", part: "tyres", brand: "Michelin", title: "Michelin Primacy 4+ 205/55R16 91V", cond: "new", price: 104, url: "https://a/1", rim_price: '{"16":104}' },
    { id: "b:2", seller: "blackcircles", src: "retailer", part: "tyres", brand: "Michelin", title: "Michelin Primacy 4+ 225/45 R17 91W", cond: "new", price: 121.5, url: "https://a/2", rim_price: '{"17":121.5}' },
  ], vouchers: [], updated: "2026-12-16T04:00:00Z" });
  assert.equal(f.offers.length, 1);
  assert.deepEqual(f.offers[0].rimPrice, { 16: 104, 17: 121.5 });
  assert.equal(f.offers[0].price, 104);
});
test("CORS allow-list", () => {
  for (const o of ["https://thelancasterelectrician.com", "https://trac3.pages.dev", "https://preview-chris-pass-2026-11-1.trac3.pages.dev"]) assert.equal(corsOrigin(o), o);
  for (const o of ["https://evil.example", "http://thelancasterelectrician.com", "https://trac3.pages.dev.evil.com", "https://x.trac3.pages.dev.evil.com"]) assert.equal(corsOrigin(o), null);
});
test("eBay stub is off", async () => {
  assert.equal(EBAY_ENABLED, false);
  assert.deepEqual(await fetchEbayOffers({}), []);
});
