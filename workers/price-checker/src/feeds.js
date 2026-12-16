// Product feed download + parse. One feed at a time, streamed, so memory stays low.
import { csvObjects } from "./csv.js";
import { normaliseRow } from "./normalise.js";
import { SELLERS } from "./sellers.js";

// FEEDS_JSON (a plain var, not a secret) lists which feeds to fetch, e.g.
// [{"seller":"ecp","feedId":"12345"},{"seller":"asdatyres","url":"https://..."}]
// Awin feeds default to the Create-a-Feed download URL built from AWIN_DATAFEED_API_KEY + feedId.
export function feedList(env) {
  try { const l = JSON.parse(env.FEEDS_JSON || "[]"); return Array.isArray(l) ? l : []; } catch { return []; }
}

export function feedUrl(f, env) {
  if (env.FIXTURE_BASE) return env.FIXTURE_BASE.replace(/\/$/, "") + "/" + f.seller + ".csv";
  if (f.url) return f.url;
  const s = SELLERS[f.seller];
  if (s && s.network === "awin" && f.feedId && env.AWIN_DATAFEED_API_KEY) {
    const cols = "aw_deep_link,merchant_deep_link,product_name,aw_product_id,merchant_product_id,merchant_category,category_name,search_price,currency,brand_name,mpn,ean,delivery_cost,condition,in_stock,description";
    return "https://productdata.awin.com/datafeed/download/apikey/" + encodeURIComponent(env.AWIN_DATAFEED_API_KEY) +
      "/language/en/fid/" + encodeURIComponent(f.feedId) + "/columns/" + cols + "/format/csv/delimiter/%2C/compression/gzip/";
  }
  return null;
}

async function bodyStream(resp) {
  const buf = await resp.arrayBuffer(); // header check only needs the first bytes; feeds are gzip CSV
  const bytes = new Uint8Array(buf);
  const gz = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  const s = new Blob([bytes]).stream();
  return gz ? s.pipeThrough(new DecompressionStream("gzip")) : s;
}

// Downloads one feed and returns normalised items. Throws on HTTP errors.
export async function fetchFeed(f, env, maxRows = 200000) {
  const s = SELLERS[f.seller];
  if (!s) throw new Error("unknown seller " + f.seller);
  const url = feedUrl(f, env);
  if (!url) throw new Error("no feed URL/credentials for " + f.seller);
  const headers = {};
  if (!env.FIXTURE_BASE && s.network === "webgains" && env.WEBGAINS_TOKEN) headers.Authorization = "Bearer " + env.WEBGAINS_TOKEN;
  const resp = await fetch(url, { headers });
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  const items = [];
  let seen = 0, skipped = 0;
  for await (const row of csvObjects(await bodyStream(resp), f.delimiter || ",")) {
    if (++seen > maxRows) break;
    const n = normaliseRow(row, f.seller, s.kind);
    if (n) items.push(n); else skipped++;
  }
  return { items, seen, skipped };
}
