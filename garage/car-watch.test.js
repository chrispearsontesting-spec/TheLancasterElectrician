const assert = require("assert");
global.localStorage = { _: {}, getItem(k) { return k in this._ ? this._[k] : null; }, setItem(k, v) { this._[k] = String(v); } };
global.MOT_PROXY = "https://w.example"; global.window = global;
let reply = null; global.fetch = async (u) => { assert.match(u, /\/ves\?plate=AB12CDE$/); return reply; };
const W = require("./car-watch.js");
const ok = (j) => ({ ok: true, status: 200, json: async () => j });
const ves = (o) => Object.assign({ taxStatus: "Taxed", taxDueDate: "2027-03-01", motStatus: "Valid", motExpiryDate: "2027-05-01", fuelType: "DIESEL", euroStatus: "EURO 5", co2Emissions: 150, engineCapacity: 1968, monthOfFirstRegistration: "2012-04" }, o);
// normalise
let n = W.normalise(ves({})); assert.deepEqual([n.tax, n.taxDue, n.mot, n.motExp, n.reg, n.co2], ["Taxed", "2027-03-01", "Valid", "2027-05-01", "2012-04", 150]);
assert.equal(W.normalise(ves({ taxStatus: "SORN", taxDueDate: undefined })).tax, "SORN");
assert.equal(W.normalise(ves({ taxStatus: "Untaxed" })).taxDue, "");
assert.equal(W.normalise(ves({ taxStatus: "Not Taxed for on Road Use" })).tax, "SORN");
assert.equal(W.normalise(ves({ motStatus: "Not valid" })).mot, "Expired");
// changes
const base = W.normalise(ves({}));
assert.deepEqual(W.changes(null, base), [], "first check is baseline only");
assert.deepEqual(W.changes(base, base), []);
assert.equal(W.changes(base, W.normalise(ves({ taxStatus: "Untaxed" })))[0].kind, "untaxed");
assert.equal(W.changes(base, W.normalise(ves({ taxStatus: "SORN" })))[0].kind, "sorn");
assert.equal(W.changes(base, W.normalise(ves({ taxDueDate: "2028-03-01" })))[0].kind, "taxdate");
assert.equal(W.changes(base, W.normalise(ves({ motExpiryDate: "2028-05-01" })))[0].kind, "motdate");
assert.equal(W.changes(base, W.normalise(ves({ motStatus: "Not valid", motExpiryDate: "2026-11-01" })))[0].kind, "motout");
assert.equal(W.changes(W.normalise(ves({ taxStatus: "Untaxed" })), base)[0].kind, "taxed");
assert.equal(W.changes(base, W.normalise(ves({ markedForExport: true })))[0].kind, "export");
// full run against a saved garage
const cars = [{ id: "a", plate: "AB12CDE", nick: "Focus", fuel: "diesel", tax: "2027-03-01", mot: "2027-05-01" }];
localStorage.setItem("gt.garage", JSON.stringify({ i: 0, cars }));
(async () => {
  reply = ok(ves({}));
  assert.equal(await W.run(false), 1);
  let g = JSON.parse(localStorage.getItem("gt.garage")), c = g.cars[0];
  assert.equal(c.ves.euro, "EURO 5"); assert.equal(c.ves.co2, 150); assert.equal(c.watch.snap.tax, "Taxed"); assert.equal(W.alerts().length, 0);
  assert.equal(await W.run(false), 0, "checked within a week: no call");
  // a week later the car is untaxed
  c.watch.at -= 8 * 864e5; localStorage.setItem("gt.garage", JSON.stringify(g));
  reply = ok(ves({ taxStatus: "Untaxed" }));
  assert.equal(await W.run(false), 1);
  assert.equal(W.alerts().length, 1); assert.equal(W.alerts()[0].kind, "untaxed"); assert.match(W.alerts()[0].body, /Focus is untaxed/);
  // same answer again does not alert twice
  g = JSON.parse(localStorage.getItem("gt.garage")); g.cars[0].watch.at -= 8 * 864e5; localStorage.setItem("gt.garage", JSON.stringify(g));
  assert.equal(await W.run(false), 1); assert.equal(W.alerts().length, 1);
  // a failed lookup keeps the old snapshot and waits a day
  g = JSON.parse(localStorage.getItem("gt.garage")); g.cars[0].watch.at -= 8 * 864e5; localStorage.setItem("gt.garage", JSON.stringify(g));
  reply = { ok: false, status: 503, json: async () => ({}) };
  assert.equal(await W.run(false), 0); g = JSON.parse(localStorage.getItem("gt.garage")); assert.equal(g.cars[0].watch.snap.tax, "Untaxed"); assert.ok(g.cars[0].watch.tried);
  assert.equal(await W.run(false), 0);
  W.dismiss(W.alerts()[0].id); assert.equal(W.alerts().length, 0);
  // info(): DVLA facts first
  assert.equal(W.info({ plate: "X", fuel: "diesel", ves: { fuel: "HYBRID ELECTRIC", euro: "EURO 6", co2: 90, reg: "2019-02" } }).firstUsedDate, "2019-02-01");
  console.log("car-watch tests ok");
})().catch((e) => { console.error(e); process.exit(1); });
