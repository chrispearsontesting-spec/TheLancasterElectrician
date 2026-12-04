const assert = require("assert"); const F = require("./fuel-stop-lib.js");
// Straight route due north: 60 miles from 53.0,-2.5.
const mi = 1 / 69.0933, coords = []; for (let i = 0; i <= 60; i++) coords.push([-2.5, 53 + i * mi]);
const c = F.cum(coords); assert.ok(Math.abs(c[60] - 60) < 0.1, c[60]);
// sample points: 50% to 97% -> within the second half only; <=10 queries; circles cover a 2-mile corridor
const sp = F.samplePoints(coords, c); assert.ok(sp.points.length <= 10 && sp.points.length >= 4);
sp.points.forEach(p => { const n = F.nearest(coords, c, p.lat, p.lng); assert.ok(n.at >= 29.5 && n.at <= 58.5, n.at); });
assert.ok(sp.spacing <= 2 * Math.sqrt(sp.radius ** 2 - 4) + 1e-9, "coverage");
// a 300-mile route still uses <= 10 requests
const long = []; for (let i = 0; i <= 300; i++) long.push([-2.5, 50 + i * mi]); const lc = F.cum(long);
const sl = F.samplePoints(long, lc); assert.ok(sl.points.length <= 10 && sl.radius <= 30 && sl.spacing <= 2 * Math.sqrt(sl.radius ** 2 - 4) + 1e-9);
// station off route by ~1.2 mi east at mile 40; another 3 mi off; another at mile 20 (first half)
const east = d => -2.5 + d * mi / Math.cos(53.3 * Math.PI / 180);
const st = (id, mile, off, price) => ({ id, price, lat: 53 + mile * mi, lng: east(off) });
const list = [st("a", 40, 1.2, 140), st("b", 45, 3, 130), st("c", 20, 0.5, 120), st("a", 40, 1.2, 140), { id: "d", price: 138, lat: 53 + 50 * mi, lng: east(0.8), stale: true }, st("e", 52, 0.4, 145)];
const cands = F.candidates(list, coords, c); assert.deepEqual(cands.map(x => x.s.id).sort(), ["a", "e"]); // c too early, b too far, d stale, a deduped
const a = cands.find(x => x.s.id === "a"); assert.ok(Math.abs(a.off - 1.2) < 0.03, a.off); assert.ok(Math.abs(a.at - 40) < 0.2);
assert.ok(Math.abs(a.detour - 2 * a.off * 1.3) < 1e-9);
// Money: avg 148.2p, 40 L, 40 mpg, price 140p, detour 3.12 mi
const s = F.score(140, 148.2, 40, 40, 3.12);
assert.ok(Math.abs(s.saving - 3.28) < 1e-9);                                   // 8.2p x 40 L
assert.ok(Math.abs(s.detourCost - 3.12 * 4.54609 / 40 * 1.40) < 1e-9);         // 0.4964 -> £0.50
assert.ok(Math.abs(s.net - (3.28 - 0.4964)) < 0.001, s.net);                   // ~£2.78
const ranked = F.rank(cands, 148.2, 40, 40); assert.equal(ranked[0].s.id, "a");
// maps: start, then station as waypoint, then end
const u = F.mapsUrl({ lat: 53, lon: -2.5 }, { lat: 53.5, lng: -2.49 }, { lat: 54, lon: -2.5 });
assert.ok(/origin=53\.000000%2C-2\.500000/.test(u) && /destination=54\.000000%2C-2\.500000/.test(u) && /waypoints=53\.500000%2C-2\.490000/.test(u));
console.log("fuel-stop-lib tests ok");
