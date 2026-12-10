const assert = require("assert"); const fs = require("fs"); const F = require("./car-fill.js");
// row: [model, variant, y0, y1, fuel, cc, bhp, nm, s060, mph, tank, kg, mpg, co2]
const rows = [
  ["XC60", "D5 205 AWD", 2008, 2013, "D", 2400, 205, 420, 8.5, 130, 70, 1800, 40.4, 0],
  ["XC60", "D3 163 FWD", 2008, 2013, "D", 2400, 163, 400, 9.9, 118, 70, 1710, 47.9, 0],
  ["XC60", "T6 304", 2008, 2013, "P", 2953, 304, 440, 6.9, 149, 70, 1900, 28, 0],
  ["C CLASS", "C220 2.1 CDI", 2011, 2014, "D", 2143, 168, 400, 8, 140, 66, 1600, 55, 0],
  ["3 SERIES SEDAN", "320d 2.0", 2012, 2018, "D", 1995, 181, 380, 7.5, 140, 57, 1510, 60, 0],
  ["3 SERIES", "330d 3.0", 2012, 2018, "D", 2993, 255, 560, 5.6, 155, 57, 1600, 50, 0]];
// one engine: every field is filled, torque is lb-ft
let c = F.candidates(rows, { make: "Volvo", model: "XC60", year: 2010, cc: 2953, fuel: "PETROL" });
assert.equal(c.length, 1); let ch = F.choose(c, 2010);
assert.equal(ch.fields.bhp, 304); assert.equal(ch.fields.tq, Math.round(440 * 0.737562)); assert.equal(ch.fields.tank, 70); assert.equal(ch.exact, true);
// two engines on the same cc: power fields are NOT guessed, shared ones (tank) still filled, engine options offered
c = F.candidates(rows, { make: "Volvo", model: "XC60", year: 2010, cc: 2400, fuel: "diesel" });
ch = F.choose(c, 2010);
assert.equal(c.length, 2); assert.equal(ch.fields.bhp, undefined); assert.equal(ch.fields.tank, 70); assert.equal(ch.fields.kg, undefined);
assert.deepEqual(ch.options.map(o => o.bhp), [163, 205]);
const u = F.useOption(ch.options[1]); assert.equal(u.fields.bhp, 205); assert.equal(u.fields.s060, 8.5); assert.equal(u.variant, "D5 205 AWD");
// wrong year or wrong engine size finds nothing, never a wrong car
assert.equal(F.candidates(rows, { make: "Volvo", model: "XC60", year: 2020, cc: 2400, fuel: "diesel" }).length, 0);
assert.equal(F.candidates(rows, { make: "Volvo", model: "XC60", year: 2010, cc: 1600, fuel: "diesel" }).length, 0);
// DVSA model names: "320D" finds 3 SERIES, "C220D" finds C CLASS, hyphen and body words are ignored
assert.equal(F.candidates(rows, { make: "BMW", model: "320D", year: 2014, cc: 1995, fuel: "DIESEL" })[0][1], "320d 2.0");
assert.equal(F.candidates(rows, { make: "BMW", model: "330D", year: 2014, cc: 2993, fuel: "DIESEL" })[0][5], 2993);
assert.equal(F.candidates(rows, { make: "Mercedes-Benz", model: "C220D", year: 2012, cc: 2143, fuel: "DIESEL" })[0][0], "C CLASS");
assert.equal(F.slug("Mercedes Benz"), "mercedes-benz"); assert.equal(F.slug("Land Rover"), "land-rover"); assert.equal(F.normMake("vw"), "VOLKSWAGEN");
// merge order: you > official > shared > database
let m = F.merge({ you: { tank: 62 }, official: { bhp: 200, kg: 1805 }, shared: { tank: 68, kg: 1790, mph: 128 }, db: { bhp: 205, tank: 70, mph: 130, s060: 8.5 } });
assert.deepEqual(m.values, { bhp: 200, s060: 8.5, mph: 128, kg: 1805, tank: 62 });
assert.deepEqual(m.src, { bhp: "official", s060: "db", mph: "shared", kg: "official", tank: "you" });
// official power always wins; RDW kerb weight only overrides a clear database engine when it disagrees by over 15%
assert.deepEqual(F.officialFrom({ bhp: 204, kg: 1800 }, { bhp: 205 }, true), { bhp: 204, kg: 1800 });
assert.deepEqual(F.officialFrom({ bhp: 204, kg: 1800 }, { bhp: 205, kg: 1790 }, true), { bhp: 204 });
assert.deepEqual(F.officialFrom({ bhp: 150, kg: 1800 }, { bhp: 205, kg: 1790 }, true), { bhp: 150 });
assert.deepEqual(F.officialFrom({ bhp: 150 }, {}, false), { bhp: 150 }); assert.deepEqual(F.officialFrom(null, {}, false), {});
// the real shard files: Volvo XC60 2.4 diesel 2012 gives a tank and a kerb weight
const v = JSON.parse(fs.readFileSync(__dirname + "/data/spec/volvo.json", "utf8")).rows;
const rc = F.choose(F.candidates(v, { make: "VOLVO", model: "XC60", year: 2012, cc: 2400, fuel: "DIESEL" }), 2012);
assert.ok(rc.fields.tank >= 55 && rc.fields.tank <= 80, JSON.stringify(rc.fields));
assert.ok(rc.n >= 1);
// every shard is valid and sized for a phone
const idx = JSON.parse(fs.readFileSync(__dirname + "/data/spec/index.json", "utf8"));
assert.ok(idx.rows > 25000 && Object.keys(idx.makes).length > 100); assert.match(idx.source, /CC BY 4.0/);
Object.keys(idx.makes).forEach(k => { const f = __dirname + "/data/spec/" + k + ".json"; assert.ok(fs.statSync(f).size < 400000, k); const j = JSON.parse(fs.readFileSync(f, "utf8")); assert.ok(Array.isArray(j.rows) && j.rows[0].length === 14, k); });

// ---- spec fill reliability (Dec 2026): rows must agree with the official record ----
(function () {
  var R = [["ASTRA", "1.6L 16V CNG 5MT FWD (94 HP)", 2004, 2010, "P", 1598, 94, 150, 12, 110, 52, 1300, 35, 140],
           ["ASTRA", "1.6L 16V 5MT FWD (105 HP)", 2004, 2010, "P", 1598, 105, 150, 11, 115, 52, 1290, 38, 170],
           ["AURIS", "1.8L Hybrid CVT (99 HP)", 2010, 2018, "H", 1798, 99, 142, 11, 112, 45, 1380, 74, 87],
           ["AURIS", "1.8L Valvematic 6MT (147 HP)", 2010, 2018, "P", 1798, 147, 180, 8.5, 130, 55, 1300, 44, 150]];
  var q = { make: "VAUXHALL", model: "ASTRA", year: 2006, cc: 1598, fuel: "Petrol", co2: 0 };
  var c = F.candidates(R, q); assert.equal(c.length, 1); assert.equal(c[0][6], 105);          // CNG row dropped
  assert.equal(F.candidates(R, { make: "TOYOTA", model: "AURIS", year: 2012, cc: 1798, fuel: "Hybrid Electric (Clean)", co2: 93 }).length, 1); // hybrid only
  assert.equal(F.candidates(R, { make: "TOYOTA", model: "AURIS", year: 2012, cc: 1798, fuel: "Petrol", co2: 150 })[0][6], 147);                  // petrol never the hybrid
  assert.equal(F.candidates(R, { make: "VAUXHALL", model: "ASTRA", year: 2006, cc: 1598, fuel: "Petrol", bhp: 190 }).length, 0);               // official power conflicts: nothing guessed
  assert.equal(F.candidates(R, { make: "VAUXHALL", model: "ASTRA", year: 2006, cc: 1598, fuel: "Petrol", co2: 240 }).length, 0);                // CO2 conflicts
  assert.equal(F.normMake("SMART (MCC)"), "SMART"); assert.equal(F.slug("Smart (MCC)"), "smart");
  // several engines: only a figure they all share (about 2%) is filled
  var two = F.choose([["X", "a", 2010, 2015, "P", 1998, 150, 200, 8, 130, 55, 1400, 40, 0], ["X", "b", 2010, 2015, "P", 1998, 180, 250, 7, 140, 55.5, 1500, 38, 0]], 2012, 0);
  assert.equal(two.options.length, 2); assert.equal(two.fields.tank, 55.3); assert.ok(!two.fields.bhp && !two.fields.kg && !two.fields.s060);
  // shared figures: power needs 2+ owners agreeing and picks the engine; a figure far from the database row is ignored
  var g = F.gateShared({ bhp: { v: 180, n: 2, of: 2 }, tank: { v: 56, n: 1, of: 1 } }, two); assert.equal(g.pick.bhp, 180); assert.equal(g.shared.tank, 56);
  assert.equal(F.gateShared({ bhp: { v: 180, n: 1, of: 1 } }, two).pick, null); assert.equal(F.gateShared({ bhp: { v: 150, n: 2, of: 3 } }, two).pick, null);
  assert.ok(!("tank" in F.gateShared({ tank: { v: 90, n: 1, of: 1 } }, { exact: true, fields: { tank: 55 }, options: [] }).shared));
})();
console.log("car-fill tests ok");
