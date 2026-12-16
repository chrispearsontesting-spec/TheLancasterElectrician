# Trac3 daily price checker (Cloudflare Worker + D1)

**Status: written and tested locally only. NOT deployed.** Deploying, creating the D1 database, and switching the app from example prices all need Chris's approval, and the affiliate feeds need Awin / Webgains approval first.

The Worker fetches the affiliate product feeds and voucher feeds once a day, normalises them, and stores current prices plus price history in D1. Its read endpoint returns the feed shape documented at the top of `garage/data/shop-example.js`, so the app can later swap the example file for live data.

## What it does
- **Daily cron** `15 4 * * *` (04:15 UTC): for each feed in `FEEDS_JSON` it downloads the CSV (plain or gzip), streams and parses it, and keeps only rows the app can use:
  - **tyres**: tyre size read from the title (e.g. `225/45 R17`), stored as size key `225/45R17` and rim `17`
  - **oil**: 5 litre packs only, with viscosity (`5W-30`) and specs (`VW 504.00`, `ACEA C3`, `BMW LL-04`, `MB 229.51`, `Ford WSS-M2C913-D`, `PSA B71 2312`, `dexos2`)
  - **parts**: oil filter, air filter, cabin filter, fuel filter, spark plugs, front/rear pads, front discs, wiper blades, bulbs, battery, timing belt kit, shock absorbers, keyed by **MPN** (normalised, so `HU 719/7 x` = `HU719/7X`) and **EAN**
  - Skipped: out of stock, not GBP, no price, no link, accessories.
- Vouchers: Awin promotions API and the Webgains voucher feed. Keeps the best current code per seller (expired and codeless promotions are dropped) and adds `code` + `codePct`/`codeOff` to that seller's offers.
- A feed that fails keeps that seller's previous prices. Products missing from a successful feed are marked inactive, not deleted.
- **eBay is left out.** `src/ebay-stub.js` is a separate stub that is switched off (`EBAY_ENABLED = false`) until eBay Partner Network approval. eBay offers would use `src:"ebay"` so the app keeps them in their own section.

## Endpoints
| Path | Returns |
|---|---|
| `GET /feed.js` | Drop-in replacement for `data/shop-example.js`: sets `window.T3ShopData` with `example:false` and the same `variants(car)` list |
| `GET /feed.json` | The same data as JSON (no `variants`, which is a function) |
| `GET /history?offer=<id>` | Daily price history for one stored product |
| `GET /status` | Result of each source in recent runs |

CORS: `https://thelancasterelectrician.com` (and www), `https://trac3.co.uk` (and www), `https://trac3.pages.dev` and its previews (`*.trac3.pages.dev`), plus `https://localhost` / `capacitor://localhost` for the installed Android app. Other origins get 403.

Tyres: the app prices a tyre by rim from `rimPrice[rim]`, and scales `price` as a 16 inch price if that rim is missing. So each tyre model from a seller is returned as one offer with `rimPrice` for each rim it comes in. One limit: the app only looks at the rim, not the full width/profile, so different sizes with the same rim show the cheapest one.

## D1 schema (`schema/schema.sql`)
- `offers`: current price per product, with match keys `size_key`, `rim`, `mpn_key`, `ean_key`, `visc`
- `price_history`: one row per product per day, written only when the price or postage changes (and on first sight)
- `vouchers`: best current code per seller
- `feed_runs`: per-source log of each run (kept 30 days)

## Test locally (no account needed)
```bash
cd workers/price-checker
npx wrangler d1 execute trac3-prices --local --file schema/schema.sql
python3 -m http.server 8799 --bind 127.0.0.1 -d fixtures &
npx wrangler dev --local --port 8788 --test-scheduled \
  --var FIXTURE_BASE:http://127.0.0.1:8799 \
  --var 'FEEDS_JSON:[{"seller":"blackcircles"},{"seller":"tirendo"},{"seller":"asdatyres"},{"seller":"ecp"},{"seller":"autodoc"}]'
# in another shell:
curl "http://127.0.0.1:8788/__scheduled?cron=15+4+*+*+*"     # runs the daily job
curl http://127.0.0.1:8788/feed.json
curl http://127.0.0.1:8788/feed.js -o /tmp/feed.js
node test/validate.mjs /tmp/feed.js ../../garage/data/shop-example.js
node --test test/*.test.mjs
```
`FIXTURE_BASE` is only for local tests: it makes every feed and voucher source read from the fixture server, so no tokens are needed. Never set it on a deployed Worker.

## Going live later (only after Chris says yes)
1. Affiliate approvals: Awin publisher account approved, then each programme (Blackcircles, Tirendo, Tyre Shopper, Euro Car Parts 3997, GSF 12707, Autodoc 12639, Car Parts 4 Less) approved with feed access. Webgains approved, then Asda Tyres, with its feed.
2. Create the database (account change, needs approval):
   `npx wrangler d1 create trac3-prices`, put the returned id in `wrangler.toml`, then
   `npx wrangler d1 execute trac3-prices --remote --file schema/schema.sql`.
3. Set `FEEDS_JSON` in `wrangler.toml` with each seller's Awin feed id, e.g.
   `[{"seller":"blackcircles","feedId":"..."},{"seller":"ecp","feedId":"..."},{"seller":"asdatyres","url":"https://<webgains feed download url>"}]`,
   and `VOUCHERS_JSON` if a Webgains voucher feed URL is used.
4. Secrets (values never go in the repo or chat):
   ```bash
   npx wrangler secret put AWIN_API_TOKEN          # Awin publisher API token (voucher/promotions API)
   npx wrangler secret put AWIN_PUBLISHER_ID       # Awin publisher id
   npx wrangler secret put AWIN_DATAFEED_API_KEY   # Awin product feed download key
   npx wrangler secret put WEBGAINS_TOKEN          # Webgains feed/API token
   ```
5. `npx wrangler deploy`, then check `/status` and `/feed.js`.
6. App switch (separate change): point `service.html` at `/feed.js` on the Worker instead of `data/shop-example.js`.

Once real feeds arrive, check their column names against `COLS` in `src/normalise.js` (feed columns differ by programme and can't be seen before approval) and whether tyre prices include fitting.

## Free tier limits to watch
- Workers Free: 100,000 requests a day, 10 ms CPU per invocation, 50 subrequests per invocation. Parsing large feeds may go over the CPU limit (not measured). If so, cut the feed columns down, split feeds across runs, or accept the paid plan (Chris's decision). Memory is 128 MB, and each feed is read whole before parsing.
- D1 Free: 5 GB storage, 5 million rows read a day, 100,000 rows written a day. Each kept product costs about 2 writes per run (upsert plus history check), so feeds should stay filtered to the parts the app shows (under about 45,000 products).
- Cron triggers are included on the free plan.
