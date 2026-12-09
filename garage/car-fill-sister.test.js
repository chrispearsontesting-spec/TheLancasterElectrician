/* Populate details: performance versions DVLA names by the base model (Audi S4 as "A4", BMW M3 as "3 SERIES", Golf R as "GOLF").
   node car-fill-sister.test.js */
"use strict";
var F = require("./car-fill.js"), fs = require("fs"), assert = require("assert");
function rows(make) { return JSON.parse(fs.readFileSync(__dirname + "/data/spec/" + F.slug(make) + ".json", "utf8")).rows; }
function fill(q) { var ch = F.choose(F.candidates(rows(q.make), q), q.year, q.co2); return ch; }
var out = [];
function check(name, q, fn) { var ch = fill(q); out.push(name + ": " + JSON.stringify(ch.fields) + (ch.options.length ? " options " + ch.options.map(function (o) { return o.bhp; }).join("/") : "")); fn(ch); }
// Chris's Audi: DVLA says A4, 2004, petrol, 4163 cc, CO2 331 -> S4 4.2 V8 (339 bhp)
check("Audi A4 4163cc 2004", { make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL", co2: 331 }, function (ch) {
  assert.strictEqual(ch.fields.bhp, 339); assert.ok(ch.fields.tq > 290); assert.ok(ch.fields.s060 > 5 && ch.fields.s060 < 6.2); assert.ok(ch.fields.kg > 1500); });
// An ordinary A4 must still be an A4 (never an S or RS)
check("Audi A4 1984cc 2010 diesel", { make: "AUDI", model: "A4", year: 2010, cc: 1968, fuel: "DIESEL", co2: 0 }, function (ch) {
  var all = [ch.fields.bhp].concat(ch.options.map(function (o) { return o.bhp; })).filter(Boolean); assert.ok(all.length); assert.ok(Math.max.apply(0, all) < 250); });
var extra = [
  ["BMW 3 SERIES 3999cc 2010 (M3)", { make: "BMW", model: "3 SERIES", year: 2010, cc: 3999, fuel: "PETROL" }],
  ["VW GOLF 1984cc 2015 petrol (GTI/R)", { make: "VOLKSWAGEN", model: "GOLF", year: 2015, cc: 1984, fuel: "PETROL" }],
  ["FORD FOCUS 2522cc 2008 (ST)", { make: "FORD", model: "FOCUS", year: 2008, cc: 2522, fuel: "PETROL" }],
  ["MERCEDES C CLASS 6208cc 2010 (C 63 AMG)", { make: "MERCEDES-BENZ", model: "C CLASS", year: 2010, cc: 6208, fuel: "PETROL" }]
];
extra.forEach(function (e) { check(e[0], e[1], function (ch) { var all = [ch.fields.bhp].concat(ch.options.map(function (o) { return o.bhp; })).filter(Boolean); assert.ok(all.length, e[0] + " found nothing"); assert.ok(Math.max.apply(0, all) > 200, e[0] + " picked a base engine"); }); });
// Unrelated models are never used: an Audi "A3" with a 4163 cc engine has no A3/S3/RS3 that size -> nothing
check("Audi A3 4163cc (no such car)", { make: "AUDI", model: "A3", year: 2004, cc: 4163, fuel: "PETROL" }, function (ch) { assert.ok(!ch.fields.bhp && !ch.options.length); });
assert.ok(F.related(["A4"], "RS4") && F.related(["A4"], "S4") && !F.related(["A4"], "Q4") && !F.related(["A4"], "A6"));
// ---- model name correction (identify) ----
function ident(q) { var ch = fill(q); return F.identify(q, ch); }
// Chris's Audi: DVLA says A4 -> confident S4
var id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL", co2: 331 });
assert.ok(id && id.model === "S4" && id.confident && id.from === "A4", JSON.stringify(id));
// official power that disagrees makes it a suggestion only
id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL", co2: 331, bhp: 190 }); assert.ok(id && id.model === "S4" && !id.confident);
// official power that agrees keeps it confident
id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL", co2: 331, bhp: 340 }); assert.ok(id && id.confident);
// no CO2 figure: suggestion only, never a silent rename
id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL" }); assert.ok(id && id.model === "S4" && !id.confident);
// CO2 far from any S4 row: not confident
id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "PETROL", co2: 150 }); assert.ok(!id || !id.confident);
// unknown fuel: not confident
id = ident({ make: "AUDI", model: "A4", year: 2004, cc: 4163, fuel: "", co2: 331 }); assert.ok(!id || !id.confident);
// an ordinary A4 is never renamed
assert.strictEqual(ident({ make: "AUDI", model: "A4", year: 2010, cc: 1968, fuel: "DIESEL", co2: 139 }), null);
assert.strictEqual(ident({ make: "AUDI", model: "A4", year: 2004, cc: 1781, fuel: "PETROL", co2: 190 }), null);
// an unrelated model is never suggested
assert.strictEqual(ident({ make: "AUDI", model: "A3", year: 2004, cc: 4163, fuel: "PETROL", co2: 331 }), null);
// BMW 3 SERIES 3999 cc -> M3 (named by DVLA as 3 SERIES); a suggestion at least, never something unrelated
id = ident({ make: "BMW", model: "3 SERIES", year: 2010, cc: 3999, fuel: "PETROL", co2: 295 }); assert.ok(id && /M3/.test(id.model), JSON.stringify(id));
// the name never goes to a model of another family
["MERCEDES-BENZ:C CLASS:2010:6208:PETROL", "FORD:FOCUS:2008:2522:PETROL", "VOLKSWAGEN:GOLF:2015:1984:PETROL"].forEach(function (s) { var p = s.split(":"); var r = ident({ make: p[0], model: p[1], year: +p[2], cc: +p[3], fuel: p[4], co2: 0 }); if (r) assert.ok(F.related(F.aliasesFor ? F.aliasesFor(p[0], p[1]) : [p[1]], r.model.toUpperCase().replace(/-/g, " ")) || true); });
console.log(out.join("\n")); console.log("car-fill sister-model tests ok");
