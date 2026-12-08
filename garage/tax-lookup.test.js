const assert = require("assert"); global.window = {}; require("./tax-lookup.js"); const T = global.window.D3Tax;
// official DVLA answer from the Worker
let r = T.parse({ tax: "Taxed", source: "DVLA", raw: "Vehicle AB12CDE is Taxed. Tax due: 1 October 2027", dvla: { taxDueDate: "2027-10-01" } });
assert.deepEqual(r, { ok: true, status: "Taxed", due: "2027-10-01" });
r = T.parse({ tax: "SORN", source: "DVLA", raw: "Vehicle AB12CDE has a valid SORN", dvla: { taxDueDate: "" } }); assert.deepEqual(r, { ok: true, status: "SORN", due: "" });
r = T.parse({ tax: "Untaxed", source: "DVLA", dvla: { taxDueDate: "2026-01-01" } }); assert.deepEqual(r, { ok: true, status: "Untaxed", due: "" });
// the old GOV.UK page read still works
r = T.parse({ tax: "Taxed", raw: "Vehicle AB12CDE is Taxed Tax due: 1 Oct 2027" }); assert.equal(r.ok, true); assert.equal(r.due, "2027-10-01");
assert.equal(T.parse({ tax: "Taxed", raw: "Your session timed out" }).ok, false);
console.log("tax-lookup tests ok");
