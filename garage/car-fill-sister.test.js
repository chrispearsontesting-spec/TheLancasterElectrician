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
console.log(out.join("\n")); console.log("car-fill sister-model tests ok");
