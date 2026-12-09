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
// ---- 2001 to March 2017 CO2 bands A to M (GOV.UK, from 1 Apr 2026) ----
const BANDS=[[100,20],[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[256,790]];
BANDS.forEach(function(b){ assert.equal(V({ fuel: "petrol", firstUsedDate: "2012-06-01", co2: b[0] }, NOW).amount, b[1], "band top "+b[0]); });
[[101,20],[111,35],[121,170],[131,200],[141,225],[151,275],[166,325],[176,360],[186,410],[201,445],[226,760],[300,790]].forEach(function(b){ assert.equal(V({ fuel: "petrol", firstUsedDate: "2012-06-01", co2: b[0] }, NOW).amount, b[1], "band start "+b[0]); });
// CHRIS'S AUDI: 2004 S4, 4,163 cc petrol, DVLA CO2 331 g/km. Over 225 but registered before 23 March 2006 = band K = £445 (not band M £790)
v = V({ fuel: "PETROL", firstUsedDate: "2004-05-14", co2: 331, engine: 4163 }, NOW); assert.equal(v.amount, 445); assert.equal(v.exact, true); assert.match(v.note, /band K/);
v = V({ fuel: "PETROL", year: 2004, co2: 331 }, NOW); assert.equal(v.amount, 445, "year only is enough for 2004");
v = V({ fuel: "PETROL", firstUsedDate: "2004-05-01", firstUsedApprox: true, co2: 331 }, NOW); assert.equal(v.amount, 445);
// band K cut-off: 22 March 2006 is band K, 23 March 2006 is band M (over 255) or L
assert.equal(V({ fuel: "petrol", firstUsedDate: "2006-03-22", co2: 300 }, NOW).amount, 445);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2006-03-23", co2: 300 }, NOW).amount, 790);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2006-03-23", co2: 240 }, NOW).amount, 760);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2006-03-22", co2: 240 }, NOW).amount, 445);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2005-12-31", co2: 240 }, NOW).amount, 445);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2006-04-01", co2: 240 }, NOW).amount, 760);
assert.equal(V({ fuel: "petrol", year: 2007, co2: 300 }, NOW).amount, 790);
// only the month is known (DVLA gives month of first registration): March 2006 is not certain
v = V({ fuel: "petrol", firstUsedDate: "2006-03-01", firstUsedApprox: true, co2: 300 }, NOW); assert.equal(v.exact, false); assert.match(v.note, /23 March 2006/);
v = V({ fuel: "petrol", year: 2006, co2: 300 }, NOW); assert.equal(v.exact, false);
// at or under 225 g/km the 2006 rule makes no difference
assert.equal(V({ fuel: "petrol", firstUsedDate: "2004-05-14", co2: 225 }, NOW).amount, 445);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2004-05-14", co2: 200 }, NOW).amount, 410);
// a CO2 of 0 on a petrol car means "not known", not zero emission
assert.equal(V({ fuel: "petrol", firstUsedDate: "2012-06-01", co2: 0 }, NOW).ok, false);
// 1 March 2001 cut-off: 28 Feb 2001 is engine size, 1 March 2001 is CO2 banded
assert.equal(V({ fuel: "petrol", firstUsedDate: "2001-02-28", engine: 1998, co2: 200 }, NOW).amount, 375);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2001-03-01", engine: 1998, co2: 200 }, NOW).amount, 410);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2001-02-28", engine: 1549 }, NOW).amount, 230);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2001-02-28", engine: 1550 }, NOW).amount, 375);
// 1549 cc / 1550 cc split before March 2001
assert.equal(V({ fuel: "petrol", firstUsedDate: "1999-01-01", engine: 1549 }, NOW).amount, 230);
assert.equal(V({ fuel: "petrol", firstUsedDate: "1999-01-01", engine: 1550 }, NOW).amount, 375);
// 2017 cut-off with a month-only date
assert.equal(V({ fuel: "petrol", firstUsedDate: "2017-03-01", firstUsedApprox: true, co2: 120 }, NOW).amount, 35);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2017-04-01", firstUsedApprox: true, co2: 120 }, NOW).amount, 200);
// electric: pre-2017 zero emission cars pay band A (£20); post-2017 pay the flat £200; expensive supplement only for 2025 on
assert.equal(V({ fuel: "electric", firstUsedDate: "2012-01-01" }, NOW).amount, 20);
assert.equal(V({ fuel: "electric", firstUsedDate: "2019-01-01" }, NOW).amount, 200);
assert.equal(V({ fuel: "electric", firstUsedDate: "2024-03-31" }, NOW).short, "");
assert.match(V({ fuel: "electric", firstUsedDate: "2025-04-01" }, NOW).short, /£50,000/);
assert.match(V({ fuel: "petrol", firstUsedDate: "2024-05-01" }, NOW).short, /£40,000/);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2018-05-01", co2: 300 }, NOW).amount, 200, "post-2017 ignores CO2 for the yearly rate");
// DVLA device: reg month from watch info() carries firstUsedApprox
global.localStorage = { getItem: () => null }; const W = require("./car-watch.js"); const I = W.info({ ves: { reg: "2004-05", co2: 331, fuel: "PETROL", cc: 4163 } });
assert.equal(I.firstUsedApprox, true); assert.equal(V(I, NOW).amount, 445);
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
