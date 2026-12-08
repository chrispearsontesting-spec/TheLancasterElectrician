// Car specs for "Populate details" (Dec 2026). Three things live here:
//   1. a shared community cache in the existing KV namespace (GARAGE_CONTACTS, keys start "spec1:"), so the next
//      owner of the same car gets the numbers instantly. No new database is needed.
//   2. a read-only lookup of the Dutch RDW open data (official power and kerb weight for EU-sold cars).
//   3. the DVLA vehicle lookup for a plate (CO2, euro status, year) via ves-lib.js, when the key is set.
// No keys are stored in this file. The DVLA key is the Worker secret DVLA_VES_KEY.
import { vesLookup } from "./ves-lib.js";

export const FIELDS = {
  bhp:  { lo: 20,  hi: 2000, dp: 0 },  // power, bhp
  tq:   { lo: 20,  hi: 1800, dp: 0 },  // torque, lb-ft
  s060: { lo: 1.5, hi: 40,   dp: 1 },  // 0-60 mph, seconds
  mph:  { lo: 40,  hi: 260,  dp: 0 },  // top speed, mph
  kg:   { lo: 400, hi: 5000, dp: 0 },  // kerb weight, kg
  tank: { lo: 10,  hi: 200,  dp: 0 },  // fuel tank, litres
  mpg:  { lo: 5,   hi: 200,  dp: 1 }   // official combined UK mpg
};
const MAKE_FIX = { "MERCEDES": "MERCEDES-BENZ", "MERCEDES BENZ": "MERCEDES-BENZ", "VW": "VOLKSWAGEN", "LAND-ROVER": "LAND ROVER" };
const RDW_MAKE = { "VAUXHALL": "OPEL", "MERCEDES-BENZ": "MERCEDES-BENZ", "LAND ROVER": "LAND ROVER", "MINI": "MINI" };
const VOTES = 7;               // newest values kept per field
const RDW_TTL = 30 * 86400;    // RDW answers are cached 30 days
const mem = new Map();         // isolate-local fallback when KV is not bound

const up = s => String(s == null ? "" : s).toUpperCase().replace(/\s+/g, " ").trim();
export function cleanMake(s) { const m = up(s).replace(/[^A-Z0-9 \-]/g, ""); return MAKE_FIX[m] || m; }
export function cleanModel(s) { return up(s).replace(/[^A-Z0-9 \-\/]/g, "").slice(0, 40); }
export function cleanVariant(s) { return up(s).replace(/[^A-Z0-9 .\-\/()]/g, "").slice(0, 36); }
export function fuelCode(f) { f = String(f || "").toLowerCase(); if (/hybrid|phev/.test(f)) return "H"; if (/elec/.test(f)) return "E"; if (/diesel/.test(f)) return "D"; if (/petrol|gasoline|^p$/.test(f)) return "P"; return "O"; }
/** Normalise the car parts into a cache key. Returns "" when make/model/year are not usable. */
export function specKey(p, yearShift = 0, withVariant = true) {
  const make = cleanMake(p.make), model = cleanModel(p.model), year = (parseInt(p.year, 10) || 0) + yearShift, cc = parseInt(p.cc, 10) || 0;
  if (!make || !model || year < 1950 || year > 2100) return "";
  const variant = withVariant ? cleanVariant(p.variant) : "";
  return ["spec1", make, model, variant || "-", year, cc ? Math.round(cc / 10) * 10 : 0, fuelCode(p.fuel)].join("|");
}
/** Keep only fields we know, inside sane ranges. Returns {} when nothing is usable. */
export function cleanFields(src) {
  const out = {};
  for (const k of Object.keys(FIELDS)) {
    const raw = src && (typeof src.get === "function" ? src.get(k) : src[k]);
    if (raw == null || raw === "") continue;
    const n = Number(raw), f = FIELDS[k];
    if (!isFinite(n) || n < f.lo || n > f.hi) continue;
    out[k] = f.dp ? Math.round(n * 10 ** f.dp) / 10 ** f.dp : Math.round(n);
  }
  return out;
}
/** Value people agree on: the most common of the newest votes, newest wins a tie. */
export function consensus(list) {
  if (!list || !list.length) return null;
  const c = new Map();
  list.forEach((v, i) => { const e = c.get(v) || { n: 0, last: -1 }; e.n++; e.last = i; c.set(v, e); });
  let best = null;
  for (const [v, e] of c) if (!best || e.n > best.n || (e.n === best.n && e.last > best.last)) best = { v, n: e.n, last: e.last };
  return { v: best.v, n: best.n, of: list.length };
}
export function summarise(rec) {
  const out = {};
  if (rec && rec.f) for (const k of Object.keys(rec.f)) { const c = consensus(rec.f[k]); if (c) out[k] = c; }
  return out;
}
async function kvGet(env, k) {
  if (env && env.GARAGE_CONTACTS) { try { return await env.GARAGE_CONTACTS.get(k, "json"); } catch (e) { return null; } }
  return mem.has(k) ? JSON.parse(mem.get(k)) : null;
}
async function kvPut(env, k, v, ttl) {
  if (env && env.GARAGE_CONTACTS) { try { await env.GARAGE_CONTACTS.put(k, JSON.stringify(v), ttl ? { expirationTtl: ttl } : undefined); return true; } catch (e) { return false; } }
  if (mem.size > 800) mem.clear();
  mem.set(k, JSON.stringify(v)); return true;
}
export function _resetSpec() { mem.clear(); saves.clear(); }

/** Community values for a car: tries the exact variant, then no variant, for this year then the years either side. */
export async function communityGet(p, env) {
  const tries = [];
  for (const withV of cleanVariant(p.variant) ? [true, false] : [false]) for (const sh of [0, -1, 1]) { const k = specKey(p, sh, withV); if (k && !tries.includes(k)) tries.push(k); }
  const recs = await Promise.all(tries.map(k => kvGet(env, k)));
  for (let i = 0; i < tries.length; i++) if (recs[i] && recs[i].f) return { key: tries[i], fields: summarise(recs[i]), updated: recs[i].u || "" };
  return { key: tries[0] || "", fields: {}, updated: "" };
}
/** Add one person's confirmed or edited values. Writes only when the stored record would change. */
export async function communitySave(p, fields, env, today = new Date().toISOString().slice(0, 10)) {
  const key = specKey(p, 0, true);
  const clean = cleanFields(fields);
  if (!key || !Object.keys(clean).length) return { saved: false, error: "Nothing to save" };
  const rec = (await kvGet(env, key)) || { f: {} };
  let changed = false;
  for (const k of Object.keys(clean)) {
    const list = (rec.f[k] || []).slice();
    list.push(clean[k]);
    while (list.length > VOTES) list.shift();
    if (JSON.stringify(list) !== JSON.stringify(rec.f[k] || [])) changed = true;
    rec.f[k] = list;
  }
  if (!changed) return { saved: false, unchanged: true };
  rec.u = today;
  return { saved: await kvPut(env, key, rec), key };
}

// ---------- RDW (Dutch vehicle register, open data, no key) ----------
const RDW = "https://opendata.rdw.nl/resource/";
const KW_TO_BHP = 1.34102;
function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
const sq = s => String(s).replace(/'/g, "''");
export async function rdwLookup(p, env, fetchFn = fetch) {
  const make = cleanMake(p.make), model = cleanModel(p.model), year = parseInt(p.year, 10) || 0, cc = parseInt(p.cc, 10) || 0, fu = fuelCode(p.fuel);
  if (!make || !model || !year || !cc || fu === "E") return null;
  const ck = ["spec1r", make, model, year, Math.round(cc / 10) * 10, fu].join("|");
  const hit = await kvGet(env, ck);
  if (hit) return hit.none ? null : hit;
  const brand = RDW_MAKE[make] || make, mtoks = model.replace(/[^A-Z0-9]/g, "");
  const where = "voertuigsoort='Personenauto' AND merk='" + sq(brand) + "' AND cilinderinhoud between '" + (cc - 25) + "' and '" + (cc + 25) + "'" +
    " AND datum_eerste_toelating_dt between '" + (year - 1) + "-01-01T00:00:00' and '" + (year + 1) + "-12-31T00:00:00'";
  let rows;
  try {
    const r = await fetchFn(RDW + "m9d7-ebf2.json?$select=kenteken,handelsbenaming,massa_rijklaar&$limit=200&$where=" + encodeURIComponent(where));
    if (!r.ok) return null;
    rows = await r.json();
  } catch (e) { return null; }
  rows = (rows || []).filter(x => String(x.handelsbenaming || "").toUpperCase().replace(/[^A-Z0-9]/g, "").startsWith(mtoks));
  if (rows.length < 3) { await kvPut(env, ck, { none: 1 }, 7 * 86400); return null; }
  rows = rows.slice(0, 60);
  let fuels = [];
  try {
    const list = rows.map(x => "'" + sq(x.kenteken) + "'").join(",");
    const r = await fetchFn(RDW + "8ys7-d773.json?$select=kenteken,brandstof_omschrijving,nettomaximumvermogen&$limit=200&$where=" + encodeURIComponent("kenteken in(" + list + ")"));
    if (r.ok) fuels = await r.json();
  } catch (e) { /* weights alone are still useful */ }
  const want = fu === "D" ? /diesel/i : (fu === "P" || fu === "H") ? /benzine/i : null;
  const kw = [], kg = [];
  const okPlate = new Set();
  for (const f of fuels || []) { if (want && !want.test(f.brandstof_omschrijving || "")) continue; const v = parseFloat(f.nettomaximumvermogen); if (v > 0) { kw.push(v); okPlate.add(f.kenteken); } }
  for (const x of rows) { if (okPlate.size && !okPlate.has(x.kenteken)) continue; const v = parseInt(x.massa_rijklaar, 10); if (v > 0) kg.push(v); }
  const tight = a => a.length >= 3 && (Math.max(...a) - Math.min(...a)) / median(a) <= 0.12;
  const out = { n: rows.length, source: "RDW open data" };
  if (tight(kw)) out.bhp = Math.round(median(kw) * KW_TO_BHP);
  if (tight(kg)) out.kg = Math.round(median(kg));
  if (out.bhp == null && out.kg == null) { await kvPut(env, ck, { none: 1 }, 7 * 86400); return null; }
  await kvPut(env, ck, out, RDW_TTL);
  return out;
}

// ---------- the /spec route ----------
const saves = new Map(); // ip -> [times], isolate-local save limiter: 20 an hour
function saveOk(ip, now) {
  const a = (saves.get(ip) || []).filter(t => now - t < 3600e3);
  if (a.length >= 20) { saves.set(ip, a); return false; }
  a.push(now); saves.set(ip, a); if (saves.size > 500) saves.clear(); return true;
}
function json(o, status, h) { return new Response(JSON.stringify(o), { status, headers: Object.assign({}, h, { "Cache-Control": "no-store" }) }); }
export async function specHandle(sp, headers, env, ip = "unknown", fetchFn = fetch, now = Date.now()) {
  const p = { make: sp.get("make"), model: sp.get("model"), variant: sp.get("variant"), year: sp.get("year"), cc: sp.get("cc"), fuel: sp.get("fuel") };
  if (sp.get("save") === "1") {
    if (!saveOk(ip, now)) return json({ error: "Too many saves" }, 429, headers);
    const r = await communitySave(p, sp, env);
    return json(r, r.error ? 400 : 200, headers);
  }
  if (!cleanMake(p.make) || !cleanModel(p.model)) return json({ error: "Need make and model" }, 400, headers);
  const out = { key: "", community: {}, rdw: null, dvla: null };
  const plate = String(sp.get("plate") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const ves = plate && env && env.DVLA_VES_KEY ? vesLookup(plate, env, fetchFn, now) : Promise.resolve(null);
  const [comm, rdw, v] = await Promise.all([communityGet(p, env), rdwLookup(p, env, fetchFn).catch(() => null), ves.catch(() => null)]);
  out.key = comm.key; out.community = comm.fields; out.updated = comm.updated; out.rdw = rdw;
  if (v && v.status === 200) out.dvla = { co2: v.data.co2Emissions == null ? null : v.data.co2Emissions, euro: v.data.euroStatus || "", year: v.data.yearOfManufacture || null, cc: v.data.engineCapacity || null, fuel: v.data.fuelType || "" };
  return json(out, 200, headers);
}
