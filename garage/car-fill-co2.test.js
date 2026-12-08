const assert = require("assert"); const fs = require("fs"); const F = require("./car-fill.js");
const v = JSON.parse(fs.readFileSync(__dirname + "/data/spec/volvo.json", "utf8")).rows;
// the bundled rows now carry a CO2 (listed, or worked out from L/100km)
const xc = v.filter(r => r[0] === "XC60" && r[5] === 2400);
assert.ok(xc.length >= 8 && xc.every(r => r[13] > 100), "XC60 2.4 rows have CO2");
const q = { make: "VOLVO", model: "XC60", year: 2012, cc: 2400, fuel: "DIESEL" };
const c = F.candidates(v, Object.assign({ co2: 179 }, q));
const before = F.choose(c, 2012), after = F.choose(c, 2012, 179);
assert.equal(before.options.length, 5);
assert.ok(after.options.length < before.options.length, "CO2 cuts the chips");
assert.ok(after.options.every(o => Math.abs(o.row[13] - 179) <= 5), JSON.stringify(after.options.map(o => o.row[13])));
// no CO2 from DVLA: nothing changes
assert.equal(F.choose(c, 2012, 0).options.length, 5);
// narrowByCo2: keeps rows within 5, else within 10, else null
const rows = [["M", "a", 2010, 2012, "D", 2000, 100, 0, 0, 0, 0, 0, 0, 120], ["M", "b", 2010, 2012, "D", 2000, 140, 0, 0, 0, 0, 0, 0, 128], ["M", "c", 2010, 2012, "D", 2000, 180, 0, 0, 0, 0, 0, 0, 150], ["M", "d", 2010, 2012, "D", 2000, 200, 0, 0, 0, 0, 0, 0, 0]];
assert.deepEqual(F.narrowByCo2(rows, 121).map(r => r[1]), ["a"]);
assert.deepEqual(F.narrowByCo2(rows, 136).map(r => r[1]), ["b"]);
assert.equal(F.narrowByCo2(rows, 300), null);
assert.equal(F.narrowByCo2(rows, 0), null);
console.log("car-fill CO2 tests ok; XC60 chips", before.options.length, "->", after.options.length);
