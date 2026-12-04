const assert = require("assert"); const V = require("./fuel-value.js");
// Worked example: origin at 54.0000,-2.8000. Nearest (Tesco) ~1.4 mi straight, 152.9p. Candidate (Shell) ~4.2 mi straight, 148.9p.
const from = { lat: 54, lng: -2.8 };
const mi = 1 / 69.0933; // ~1 mile of latitude in degrees
const ref = { id: "ref", brand: "Tesco", price: 152.9, lat: 54 + 1.4 * mi, lng: -2.8 };
const far = { id: "far", brand: "Shell", price: 148.9, lat: 54 + 4.2 * mi, lng: -2.8 };
const r = V.best([ref, far], from, { litres: 40, mpg: 40 });
const dRef = V.haversine(54, -2.8, ref.lat, ref.lng) * 1.3, dFar = V.haversine(54, -2.8, far.lat, far.lng) * 1.3;
const extra = 2 * (dFar - dRef), trip = extra * 4.54609 / 40 * 1.489, save = 4 * 40 / 100;
assert.equal(r.best.id, "far"); assert.equal(r.worth, true);
assert.ok(Math.abs(r.saving - save) < 0.006, r.saving);           // 4p x 40 L = £1.60
assert.ok(Math.abs(r.extraMiles - extra) < 0.06, r.extraMiles);   // ~7.3 mi
assert.ok(Math.abs(r.tripCost - trip) < 0.006, r.tripCost);       // ~£1.23
assert.ok(Math.abs(r.net - (save - trip)) < 0.011, r.net);        // ~£0.37
assert.ok(r.net > 0.3 && r.net < 0.45, r.net);
// 1p cheaper but much further: not worth it, nearest wins
const r2 = V.best([ref, { id: "x", brand: "BP", price: 151.9, lat: 54 + 9 * mi, lng: -2.8 }], from, { litres: 40, mpg: 40 });
assert.equal(r2.worth, false); assert.equal(r2.isRef, true); assert.equal(r2.best.id, "ref");
// more litres makes the far one worth it; a thirstier car (low mpg) makes it worse
assert.ok(V.best([ref, far], from, { litres: 70, mpg: 40 }).net > r.net);
assert.ok(V.best([ref, far], from, { litres: 40, mpg: 20 }).net < r.net);
// stale prices are not picked while fresh ones exist
assert.equal(V.best([ref, Object.assign({}, far, { stale: true, price: 100 })], from, { litres: 40, mpg: 40 }).best.id, "ref");
// time: 22 mph short, 30 mph mid, 38 mph long
assert.equal(V.minutes(4.4), 12); assert.equal(V.minutes(10), 20); assert.equal(V.minutes(19), 30);
assert.equal(V.best([], from, {}), null);
assert.equal(V.best([ref], from, {}).worth, false);
console.log("fuel-value tests ok");
