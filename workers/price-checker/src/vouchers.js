// Voucher / promotion feeds -> one best current code per seller.
// Awin promotions API: POST https://api.awin.com/publisher/{publisherId}/promotions (Bearer AWIN_API_TOKEN).
// Webgains voucher feed: URL configured in VOUCHERS_JSON (token WEBGAINS_TOKEN sent as Bearer).
import { SELLERS } from "./sellers.js";

const AWIN_BY_ID = {};
for (const [id, s] of Object.entries(SELLERS)) if (s.awinId) AWIN_BY_ID[s.awinId] = id;
const NAME_HINTS = [
  ["blackcircles", /black\s*circles/i], ["tyreshopper", /tyre\s*shopper/i], ["tirendo", /tirendo/i],
  ["asdatyres", /asda\s*tyres/i], ["ecp", /euro\s*car\s*parts/i], ["gsf", /\bgsf\b/i],
  ["autodoc", /autodoc/i], ["carparts4less", /car\s*parts\s*4\s*less/i],
];

export function sellerFromAdvertiser(advId, name) {
  if (advId && AWIN_BY_ID[String(advId)]) return AWIN_BY_ID[String(advId)];
  for (const [id, re] of NAME_HINTS) if (re.test(String(name || ""))) return id;
  return null;
}

// "20% off" -> {codePct:20}; "£5 off" -> {codeOff:5}. Null if neither is clear.
export function discountFromText(text) {
  const t = String(text || "");
  let m = t.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
  if (m) { const p = parseFloat(m[1]); if (p > 0 && p < 90) return { codePct: p }; }
  m = t.match(/£\s*(\d+(?:\.\d{1,2})?)\s*(off|discount)/i) || t.match(/save\s*£\s*(\d+(?:\.\d{1,2})?)/i);
  if (m) return { codeOff: parseFloat(m[1]) };
  return null;
}

const ts = (v) => { const n = Date.parse(v || ""); return isNaN(n) ? null : n; };

// Normalises one promotion (Awin or Webgains field names) -> {seller, code, codePct|codeOff, start, end} or null.
export function normalisePromo(p, now = Date.now()) {
  const adv = p.advertiser || {};
  const seller = sellerFromAdvertiser(adv.id || p.advertiserId || p.programmeId || p.merchantId, adv.name || p.advertiserName || p.programmeName || p.merchant);
  const code = String((p.voucher && p.voucher.code) || p.voucherCode || p.code || "").trim();
  if (!seller || !code) return null;
  if (p.type && !/voucher/i.test(p.type)) return null; // promotions without a code are skipped
  const start = ts(p.startDate || p.start || p.validFrom), end = ts(p.endDate || p.end || p.validTo || p.expiryDate);
  if (start && start > now) return null;
  if (end && end < now) return null;
  const d = discountFromText([p.title, p.description, p.terms].filter(Boolean).join(" "));
  if (!d) return null;
  return { seller, code, ...d, start, end };
}

// Best code per seller: biggest percentage, then biggest £ off. (The app applies one code per offer.)
export function bestPerSeller(promos) {
  const best = {};
  const score = (v) => v.codePct ? v.codePct : (v.codeOff || 0) / 2; // rough: £ off counts half
  for (const v of promos) if (!best[v.seller] || score(v) > score(best[v.seller])) best[v.seller] = v;
  return best;
}

async function fetchJson(url, token, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: "Bearer " + token, Accept: "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// Returns { vouchers: {seller: promo}, log: [] }. Missing credentials -> skipped, not an error.
export async function fetchVouchers(env, now = Date.now()) {
  const log = [], all = [];
  const fixture = env.FIXTURE_BASE;
  // Awin
  if (fixture || (env.AWIN_API_TOKEN && env.AWIN_PUBLISHER_ID)) {
    try {
      const data = fixture
        ? await fetchJson(fixture.replace(/\/$/, "") + "/awin-promotions.json", "fixture")
        : await fetchJson("https://api.awin.com/publisher/" + encodeURIComponent(env.AWIN_PUBLISHER_ID) + "/promotions", env.AWIN_API_TOKEN,
            { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filters: { status: "active", type: "voucher", regionCodes: ["GB"] }, pagination: { page: 1, pageSize: 200 } }) });
      const list = Array.isArray(data) ? data : (data.data || data.promotions || []);
      let n = 0; for (const p of list) { const v = normalisePromo(p, now); if (v) { all.push(v); n++; } }
      log.push({ source: "awin-vouchers", ok: true, kept: n, seen: list.length });
    } catch (e) { log.push({ source: "awin-vouchers", ok: false, error: String(e.message || e) }); }
  } else log.push({ source: "awin-vouchers", ok: null, skipped: "no AWIN_API_TOKEN / AWIN_PUBLISHER_ID" });
  // Webgains
  let cfg = {};
  try { cfg = JSON.parse(env.VOUCHERS_JSON || "{}"); } catch { log.push({ source: "webgains-vouchers", ok: false, error: "VOUCHERS_JSON is not valid JSON" }); }
  if (fixture || (cfg.webgains && env.WEBGAINS_TOKEN)) {
    try {
      const data = await fetchJson(fixture ? fixture.replace(/\/$/, "") + "/webgains-vouchers.json" : cfg.webgains, fixture ? "fixture" : env.WEBGAINS_TOKEN);
      const list = Array.isArray(data) ? data : (data.data || data.vouchers || []);
      let n = 0; for (const p of list) { const v = normalisePromo(p, now); if (v) { all.push(v); n++; } }
      log.push({ source: "webgains-vouchers", ok: true, kept: n, seen: list.length });
    } catch (e) { log.push({ source: "webgains-vouchers", ok: false, error: String(e.message || e) }); }
  } else log.push({ source: "webgains-vouchers", ok: null, skipped: "no WEBGAINS_TOKEN / VOUCHERS_JSON.webgains" });
  return { vouchers: bestPerSeller(all), log };
}
