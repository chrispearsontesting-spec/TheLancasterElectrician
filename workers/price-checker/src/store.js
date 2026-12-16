// D1 writes/reads for current offers, price history and vouchers.

const UPSERT = `INSERT INTO offers (id, seller, src, part, brand, title, part_no, cond, price, post, url, rim_price, visc, specs,
    size_key, rim, mpn_key, ean_key, first_seen, last_seen, active)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?19, 1)
  ON CONFLICT(id) DO UPDATE SET seller=?2, src=?3, part=?4, brand=?5, title=?6, part_no=?7, cond=?8, price=?9, post=?10, url=?11,
    rim_price=?12, visc=?13, specs=?14, size_key=?15, rim=?16, mpn_key=?17, ean_key=?18, last_seen=?19, active=1`;

// History: first sighting, or price/postage changed since the last recorded day.
const HISTORY = `INSERT INTO price_history (offer_id, day, price, post)
  SELECT ?1, ?2, ?3, ?4
  WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE offer_id = ?1)
     OR EXISTS (SELECT 1 FROM (SELECT price, post FROM price_history WHERE offer_id = ?1 ORDER BY day DESC LIMIT 1)
                WHERE price <> ?3 OR IFNULL(post, -1) <> IFNULL(?4, -1))
  ON CONFLICT(offer_id, day) DO UPDATE SET price = ?3, post = ?4`;

const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

// Saves one seller's items. Items not seen in this run are marked inactive (kept for history).
export async function saveSeller(db, sellerId, items, runAt) {
  const day = runAt.slice(0, 10);
  const up = db.prepare(UPSERT), hi = db.prepare(HISTORY);
  const stmts = [];
  const seen = new Set();
  for (const { offer: o, keys: k } of items) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    stmts.push(up.bind(o.id, o.seller, o.src, o.part, o.brand || null, o.title || null, o.partNo || null, o.cond, o.price,
      o.post === undefined ? null : o.post, o.url, o.rimPrice ? JSON.stringify(o.rimPrice) : null, o.visc || null,
      o.specs ? JSON.stringify(o.specs) : null, k.size || null, k.rim || null, k.mpn || null, k.ean || null, runAt));
    stmts.push(hi.bind(o.id, day, o.price, o.post === undefined ? null : o.post));
  }
  for (const c of chunk(stmts, 80)) await db.batch(c);
  await db.prepare("UPDATE offers SET active = 0 WHERE seller = ?1 AND last_seen < ?2 AND active = 1").bind(sellerId, runAt).run();
  return seen.size;
}

// Saves the best voucher per seller. Sellers whose voucher source failed keep their previous code.
export async function saveVouchers(db, vouchers, runAt, clearSellers) {
  const stmts = clearSellers.map((s) => db.prepare("DELETE FROM vouchers WHERE seller = ?1").bind(s));
  const ins = db.prepare("INSERT OR REPLACE INTO vouchers (seller, code, code_pct, code_off, ends, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6)");
  for (const v of Object.values(vouchers)) stmts.push(ins.bind(v.seller, v.code, v.codePct ?? null, v.codeOff ?? null, v.end ? new Date(v.end).toISOString().slice(0, 10) : null, runAt));
  if (stmts.length) await db.batch(stmts);
}

export async function logRuns(db, runAt, log) {
  const ins = db.prepare("INSERT INTO feed_runs (run_at, source, ok, seen, kept, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6)");
  const s = log.map((l) => ins.bind(runAt, l.source, l.ok === null || l.ok === undefined ? null : l.ok ? 1 : 0, l.seen ?? null, l.kept ?? null, l.error || l.skipped || null));
  if (s.length) await db.batch(s);
  await db.prepare("DELETE FROM feed_runs WHERE run_at < ?1").bind(new Date(Date.parse(runAt) - 30 * 864e5).toISOString()).run();
}

export async function readAll(db) {
  const [offers, vouchers, last] = await db.batch([
    db.prepare("SELECT * FROM offers WHERE active = 1 AND src = 'retailer' ORDER BY part, seller, price"),
    db.prepare("SELECT * FROM vouchers"),
    db.prepare("SELECT MAX(last_seen) AS t FROM offers WHERE active = 1"),
  ]);
  return { offers: offers.results || [], vouchers: vouchers.results || [], updated: (last.results && last.results[0] && last.results[0].t) || null };
}
