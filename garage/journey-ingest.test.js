// node journey-ingest.test.js
const assert = require("assert");
const J = require("./journey-ingest.js");
const now = Date.UTC(2026, 11, 10, 8, 0);
const nat = { id: "n" + now, when: now, end: now + 20 * 60000, miles: 12.3, cost: 2.1, auto: true, source: "bluetooth", plate: "l200 cdp", pts: [[54.05, -2.8, 0]] };
// 1. new journey goes in, plate normalised, sorted newest first
let r = J.ingest([{ id: "old", when: now - 86400000 }], [nat], "AB12CDE");
assert.strictEqual(r.added, 1); assert.strictEqual(r.list[0].id, nat.id); assert.strictEqual(r.list[0].plate, "L200CDP"); assert.deepStrictEqual(r.ids, [nat.id]);
// 2. untagged journey takes the selected car's plate
r = J.ingest([], [{ id: "n1", when: now }], "ab12 cde"); assert.strictEqual(r.list[0].plate, "AB12CDE"); assert.deepStrictEqual(r.list[0].pts, []);
// 3. same id again (ack lost) is not doubled, but its id is still acked
r = J.ingest([Object.assign({}, nat)], [nat], ""); assert.strictEqual(r.added, 0); assert.strictEqual(r.list.length, 1); assert.deepStrictEqual(r.ids, [nat.id]);
// 4. already merged into a dashcam entry (id kept in ids[]) is not added again
r = J.ingest([{ id: "d1", when: now, ids: ["d1", nat.id] }], [nat], ""); assert.strictEqual(r.added, 0);
// 5. junk is ignored
r = J.ingest([], [null, { id: "x" }, { when: now }], ""); assert.strictEqual(r.added, 0); assert.strictEqual(r.ids.length, 0);
// 6. pull(): peek -> save -> ack; nothing lost if the save happens before ack
(async () => {
  const store = { "gt.garage": JSON.stringify({ i: 0, cars: [{ plate: "SB61 LGZ" }] }) };
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  let pending = [nat, { id: "n2", when: now + 3600000, miles: 0, recovered: true }], acked = null;
  const TR = { peekJourneys: async () => ({ journeys: pending.slice() }), ackJourneys: async o => { acked = o.ids; pending = pending.filter(j => o.ids.indexOf(j.id) < 0); } };
  assert.strictEqual(await J.pull(TR, ls), 2);
  const log = JSON.parse(store["gt.driveLog"]); assert.strictEqual(log.length, 2); assert.strictEqual(log[0].id, "n2"); assert.strictEqual(log[0].plate, "SB61LGZ");
  assert.deepStrictEqual(acked.sort(), [nat.id, "n2"].sort()); assert.strictEqual(pending.length, 0);
  assert.strictEqual(await J.pull(TR, ls), 0);
  // older app: takeJourneys only
  let taken = [{ id: "n3", when: now + 7200000 }];
  assert.strictEqual(await J.pull({ takeJourneys: async () => { const t = taken; taken = []; return { journeys: t }; } }, ls), 1);
  assert.strictEqual(JSON.parse(store["gt.driveLog"]).length, 3);
  // fill slider maths (fuel-value.js)
  const V = require("./fuel-value.js");
  assert.strictEqual(V.fillLitres(0.25, 60), 15); assert.strictEqual(V.fillLitres(1, 60), 60); assert.strictEqual(V.fillLitres(2, 60), 60);
  assert.strictEqual(V.fillSaving(15, 145.9, 140.9), 0.75); assert.strictEqual(V.fillSaving(60, 145.9, 140.9), 3); assert.strictEqual(V.fillSaving(120, 150, 145), 6);
  assert.strictEqual(V.tankSize({ tank: "62" }), 62); assert.strictEqual(V.tankSize({ engine: 4163, fuel: "petrol" }), 80); assert.strictEqual(V.tankSize({ engine: 1598 }), 52); assert.strictEqual(V.tankSize({}), 50);
  console.log("journey-ingest + fill slider: all ok");
})().catch(e => { console.error(e); process.exit(1); });
