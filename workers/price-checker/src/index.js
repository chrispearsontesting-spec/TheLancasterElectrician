// Trac3 daily price checker (Cloudflare Worker + D1). NOT DEPLOYED.
// - Cron (daily): fetch affiliate product feeds + voucher feeds, normalise, store current prices and history in D1.
// - GET /feed.json  -> T3ShopData fields as JSON
// - GET /feed.js    -> drop-in replacement for garage/data/shop-example.js (sets window.T3ShopData)
// - GET /history?offer=<id> -> price history for one offer
// - GET /status     -> last run log per source
import { SELLERS } from "./sellers.js";
import { feedList, fetchFeed } from "./feeds.js";
import { fetchVouchers } from "./vouchers.js";
import { fetchEbayOffers } from "./ebay-stub.js";
import { saveSeller, saveVouchers, logRuns, readAll } from "./store.js";
import { buildFeed, feedJs } from "./output.js";

// Same allow-list idea as the MOT proxy: the app site, its www, trac3.co.uk, and trac3.pages.dev + previews.
const ALLOWED = ["https://thelancasterelectrician.com", "https://www.thelancasterelectrician.com", "https://trac3.co.uk", "https://www.trac3.co.uk", "https://localhost", "capacitor://localhost"];
const PAGES = /^https:\/\/([a-z0-9-]+\.)?trac3\.pages\.dev$/;

export function corsOrigin(origin) {
  if (!origin) return null;
  return ALLOWED.includes(origin) || PAGES.test(origin) ? origin : null;
}

function cors(req, extra = {}) {
  const o = corsOrigin(req.headers.get("Origin"));
  const h = { Vary: "Origin", ...extra };
  if (o) { h["Access-Control-Allow-Origin"] = o; h["Access-Control-Allow-Methods"] = "GET, OPTIONS"; h["Access-Control-Allow-Headers"] = "Content-Type"; }
  return h;
}

export async function runDaily(env, now = new Date()) {
  const runAt = now.toISOString();
  const log = [];
  const feeds = feedList(env);
  if (!feeds.length) log.push({ source: "feeds", ok: null, skipped: "FEEDS_JSON is empty" });
  for (const f of feeds) {
    try {
      const r = await fetchFeed(f, env);
      const kept = await saveSeller(env.DB, f.seller, r.items, runAt);
      log.push({ source: f.seller, ok: true, seen: r.seen, kept });
    } catch (e) {
      // A failed feed keeps yesterday's prices for that seller.
      log.push({ source: f.seller, ok: false, error: String(e.message || e) });
    }
  }
  const v = await fetchVouchers(env, now.getTime());
  log.push(...v.log);
  const okSources = v.log.filter((l) => l.ok === true).map((l) => l.source);
  const clear = [];
  if (okSources.includes("awin-vouchers")) clear.push(...Object.keys(SELLERS).filter((s) => SELLERS[s].network === "awin"));
  if (okSources.includes("webgains-vouchers")) clear.push(...Object.keys(SELLERS).filter((s) => SELLERS[s].network === "webgains"));
  if (okSources.length) await saveVouchers(env.DB, v.vouchers, runAt, clear);

  await fetchEbayOffers(env); // stub, returns [] while eBay is not approved
  await logRuns(env.DB, runAt, log);
  return { runAt, log };
}

let cache = { at: 0, feed: null };

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDaily(env));
  },

  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors(req) });
    const origin = req.headers.get("Origin");
    if (origin && !corsOrigin(origin)) return new Response("Forbidden", { status: 403, headers: { Vary: "Origin" } });

    if (url.pathname === "/feed.json" || url.pathname === "/feed.js") {
      if (!cache.feed || Date.now() - cache.at > 60e3) { cache = { at: Date.now(), feed: buildFeed(await readAll(env.DB)) }; }
      const js = url.pathname === "/feed.js";
      const body = js ? feedJs(cache.feed) : JSON.stringify(cache.feed);
      return new Response(body, { headers: cors(req, { "Content-Type": js ? "application/javascript; charset=utf-8" : "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600" }) });
    }
    if (url.pathname === "/history") {
      const id = url.searchParams.get("offer") || "";
      if (!id) return new Response(JSON.stringify({ error: "offer required" }), { status: 400, headers: cors(req, { "Content-Type": "application/json" }) });
      const r = await env.DB.prepare("SELECT day, price, post FROM price_history WHERE offer_id = ?1 ORDER BY day").bind(id).all();
      return new Response(JSON.stringify({ offer: id, history: r.results || [] }), { headers: cors(req, { "Content-Type": "application/json" }) });
    }
    if (url.pathname === "/status") {
      const r = await env.DB.prepare("SELECT * FROM feed_runs ORDER BY run_at DESC, source LIMIT 40").all();
      return new Response(JSON.stringify({ runs: r.results || [] }), { headers: cors(req, { "Content-Type": "application/json" }) });
    }
    return new Response("Not found", { status: 404, headers: cors(req) });
  },
};
