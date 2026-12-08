// Native hand-over for the weekly CarWatchWorker (Android). Run: node car-watch-native.test.js
const assert = require("assert");
global.localStorage = { _: {}, getItem(k) { return k in this._ ? this._[k] : null; }, setItem(k, v) { this._[k] = String(v); } };
global.MOT_PROXY = "https://w.example"; global.window = global;
let calls = 0; global.fetch = async () => { calls++; return { ok: true, status: 200, json: async () => ({ taxStatus: "Untaxed", motStatus: "Valid", motExpiryDate: "2027-05-01" }) }; };
let handed = null, given = null;
global.Capacitor = { isNativePlatform: () => true, Plugins: { Driv3Widget: {
  setWatchList: async (o) => { handed = o; },
  takeWatchAlerts: async () => given } } };
const W = require("./car-watch.js");
const now = Date.now();
localStorage.setItem("gt.garage", JSON.stringify({ i: 0, cars: [{ plate: "AB12 CDE", nick: "Focus", tax: "2027-03-01", mot: "2027-05-01",
  watch: { at: now - 2 * 864e5, snap: { tax: "Taxed", taxDue: "2027-03-01", mot: "Valid", motExp: "2027-05-01", exported: false } } }] }));
(async () => {
  // The worker found the tax ran out while closed: its alert and newer snapshot come back, so the app shows it and does not alert again.
  given = { alerts: [{ id: "AB12CDE|untaxed|Untaxed", plate: "AB12CDE", car: "Focus", kind: "untaxed", title: "Tax ran out", body: "Focus is untaxed.", at: now - 864e5 }],
            snaps: { AB12CDE: { at: now - 864e5, snap: { tax: "Untaxed", taxDue: "", mot: "Valid", motExp: "2027-05-01", exported: false } } } };
  assert.equal(await W.run(false), 0, "native snapshot is fresh, so no web check this week");
  assert.equal(calls, 0);
  const g = JSON.parse(localStorage.getItem("gt.garage"));
  assert.equal(g.cars[0].watch.snap.tax, "Untaxed");
  assert.equal(W.alerts().length, 1);
  assert.deepEqual(handed.cars.map((c) => [c.plate, c.label, c.snap.tax]), [["AB12CDE", "Focus", "Untaxed"]]);
  // Taking again gives nothing new; no duplicate alert.
  given = { alerts: [], snaps: {} };
  await W.run(true);
  assert.equal(W.alerts().length, 1, "web check finds the same state: no second alert");
  console.log("car-watch native hand-over tests ok");
})().catch((e) => { console.error(e); process.exit(1); });
