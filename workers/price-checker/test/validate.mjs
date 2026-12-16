// Checks that a feed (JSON object or the JS module) matches the shape documented in garage/data/shop-example.js.
// usage: node test/validate.mjs <feed.json | feed.js> [shop-example.js]
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const PARTS = ["tyres","oil","oilfilter","airfilter","cabin","fuelfilter","plugs","fpads","fdiscs","rpads","wipers","bulb","batt","belt","damp"];
const file = process.argv[2];
const d = file.endsWith(".js") ? require(fs.realpathSync(file)) : JSON.parse(fs.readFileSync(file, "utf8"));
const errs = [];
const isNum = (v) => typeof v === "number" && isFinite(v);

if (typeof d.example !== "boolean") errs.push("example must be boolean");
if (!/^\d{4}-\d{2}-\d{2}$/.test(d.updated || "")) errs.push("updated must be YYYY-MM-DD");
if (!d.sellers || typeof d.sellers !== "object") errs.push("sellers missing");
for (const [id, s] of Object.entries(d.sellers || {})) {
  if (typeof s.name !== "string") errs.push("seller " + id + ": name");
  if (!["tyre", "parts", "ebay"].includes(s.kind)) errs.push("seller " + id + ": kind " + s.kind);
}
if (!Array.isArray(d.offers)) errs.push("offers must be an array");
const ids = new Set();
for (const o of d.offers || []) {
  const w = (m) => errs.push("offer " + o.id + ": " + m);
  for (const k of ["id", "seller", "src", "part", "brand", "title", "cond", "url"]) if (typeof o[k] !== "string") w(k + " must be string");
  if (ids.has(o.id)) w("duplicate id"); ids.add(o.id);
  if (!d.sellers[o.seller]) w("unknown seller " + o.seller);
  if (!["retailer", "ebay"].includes(o.src)) w("src " + o.src);
  if (o.src === "ebay" && o.seller !== "ebay") w("ebay src must use seller ebay");
  if (!PARTS.includes(o.part)) w("unknown part " + o.part);
  if (!["new", "used"].includes(o.cond)) w("cond " + o.cond);
  if (!isNum(o.price) || o.price <= 0) w("price");
  if (!/^https?:\/\//.test(o.url)) w("url");
  if (o.post !== undefined && (!isNum(o.post) || o.post < 0)) w("post");
  if (o.partNo !== undefined && typeof o.partNo !== "string") w("partNo");
  if (o.rimPrice !== undefined) {
    if (o.part !== "tyres") w("rimPrice on non-tyre");
    for (const [r, p] of Object.entries(o.rimPrice)) if (!/^\d{2}$/.test(r) || !isNum(p)) w("rimPrice " + r);
  }
  if (o.part === "oil") {
    if (!/^\d{1,2}W-\d{2}$/.test(o.visc || "")) w("oil visc " + o.visc);
    if (!Array.isArray(o.specs) || o.specs.some((s) => typeof s !== "string")) w("oil specs");
  }
  if (o.multi !== undefined && (!isNum(o.multi.qty) || !(isNum(o.multi.pct) || isNum(o.multi.off)))) w("multi");
  if (o.code !== undefined && typeof o.code !== "string") w("code");
  if (o.codePct !== undefined && !isNum(o.codePct)) w("codePct");
  if (o.codeOff !== undefined && !isNum(o.codeOff)) w("codeOff");
}
if (file.endsWith(".js") && typeof d.variants !== "function") errs.push("JS feed must provide variants(car)");

// Compare field names with the example data (its offers plus the optional fields named in its header comment).
if (process.argv[3]) {
  const ex = require(fs.realpathSync(process.argv[3]));
  const doc = fs.readFileSync(process.argv[3], "utf8").split("*/")[0];
  const exKeys = new Set([...ex.offers.flatMap((o) => Object.keys(o)), ...[...doc.matchAll(/(\w+)\??:/g)].map((m) => m[1]), "id", "seller"]);
  const extra = [...new Set((d.offers || []).flatMap((o) => Object.keys(o)))].filter((k) => !exKeys.has(k));
  if (extra.length) errs.push("fields not in the documented shape: " + extra.join(", "));
}

if (errs.length) { console.log("FAIL\n" + errs.join("\n")); process.exit(1); }
console.log("OK: " + d.offers.length + " offers, " + Object.keys(d.sellers).length + " sellers, example=" + d.example + ", updated=" + d.updated);
