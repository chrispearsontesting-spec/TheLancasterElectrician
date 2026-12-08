const assert = require("assert"); global.window = {}; require("./gov-rates.js"); require("./ved.js");
const R = window.T3Rates, V = window.vedAnnual, NOW = "2026-12-08";
// rates match GOV.UK 2026/27 (https://www.gov.uk/vehicle-tax-rate-tables)
assert.equal(R.ved.std2017, 200); assert.equal(R.ved.expensive2017, 440); assert.equal(R.ved.pre2001.small, 230); assert.equal(R.ved.pre2001.large, 375);
// post-April-2017 petrol: flat rate. Registered 2019, so the over-£40,000 extra has finished
let v = V({ fuel: "petrol", firstUsedDate: "2019-05-10", co2: 120 }, NOW); assert.equal(v.amount, 200); assert.equal(v.short, ""); assert.equal(v.exact, true);
// registered 2022 petrol: extra rate note shown (years 2 to 6)
v = V({ fuel: "petrol", firstUsedDate: "2022-03-01" }, NOW); assert.equal(v.amount, 200); assert.match(v.short, /\+£440 a year if list price was over £40,000/);
// 1 April 2017 is the first day of the flat rate; 31 March 2017 is CO2-banded
assert.equal(V({ fuel: "petrol", firstUsedDate: "2017-04-01", co2: 100 }, NOW).amount, 200);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2017-03-31", co2: 100 }, NOW).amount, 20);
// electric: pays from April 2025 (flat rate). £50,000 note only for cars registered from 1 April 2025
v = V({ fuel: "ELECTRICITY", firstUsedDate: "2023-01-01" }, NOW); assert.equal(v.amount, 200); assert.equal(v.short, "");
v = V({ fuel: "electric", firstUsedDate: "2025-09-01" }, NOW); assert.equal(v.amount, 200); assert.match(v.short, /£50,000/);
// pre-2017 diesel: CO2 band (2001 to March 2017)
assert.equal(V({ fuel: "diesel", firstUsedDate: "2012-06-01", co2: 139 }, NOW).amount, 200);
assert.equal(V({ fuel: "diesel", firstUsedDate: "2012-06-01", co2: 149 }, NOW).amount, 225);
assert.equal(V({ fuel: "diesel", firstUsedDate: "2009-06-01", co2: 256 }, NOW).amount, 790);
assert.equal(V({ fuel: "diesel", firstUsedDate: "2012-06-01" }, NOW).ok, false, "no CO2, no guess");
// electric 2001 to 2017: band A from April 2025
assert.equal(V({ fuel: "electric", firstUsedDate: "2014-06-01" }, NOW).amount, 20);
// before March 2001: engine size
assert.equal(V({ fuel: "petrol", firstUsedDate: "1998-06-01", engine: 1400 }, NOW).amount, 230);
assert.equal(V({ fuel: "petrol", firstUsedDate: "1998-06-01", engine: 2000 }, NOW).amount, 375);
assert.equal(V({ fuel: "petrol", firstUsedDate: "1998-06-01" }, NOW).ok, false);
// built before 1 January 1986: free if the owner applies
v = V({ fuel: "petrol", year: 1975, engine: 1600 }, NOW); assert.equal(v.amount, 0); assert.equal(v.free, true);
// clean air check
const C = R.caz;
assert.equal(C({ fuel: "DIESEL", euro: "EURO 6" }).ok, true);
assert.equal(C({ fuel: "DIESEL", euro: "EURO 5" }).ok, false);
assert.equal(C({ fuel: "PETROL", euro: "EURO 4" }).ok, true);
assert.equal(C({ fuel: "PETROL", euro: "EURO 3" }).ok, false);
assert.equal(C({ fuel: "ELECTRICITY" }).ok, true);
assert.equal(C({ fuel: "HYBRID ELECTRIC", euro: "EURO 6" }).ok, true);
assert.equal(C({ fuel: "diesel", euro: "Euro 5" }).est, false);
let z = C({ fuel: "diesel", firstUsedDate: "2016-01-01" }); assert.equal(z.ok, true); assert.equal(z.est, true);
z = C({ fuel: "diesel", firstUsedDate: "2012-01-01" }); assert.equal(z.ok, false); assert.equal(z.est, true);
z = C({ fuel: "petrol", firstUsedDate: "2008-01-01" }); assert.equal(z.ok, true); assert.equal(z.est, true);
z = C({ fuel: "petrol", firstUsedDate: "1999-01-01" }); assert.equal(z.ok, false);
assert.equal(C({ fuel: "petrol" }).ok, null);
console.log("ved + clean air tests ok");
