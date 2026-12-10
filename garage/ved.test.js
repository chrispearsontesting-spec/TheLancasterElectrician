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
// ================= every regime and its edge dates (GOV.UK 2026/27) =================
const ok = (c, amt, kind, msg, now) => { const r = V(c, now || NOW); assert.equal(r.amount, amt, msg + " amount " + JSON.stringify(r)); if (kind) assert.equal(r.kind, kind, msg + " kind " + r.kind); return r; };
// --- exempt ---
ok({ fuel: "petrol", firstUsedDate: "2012-01-01", co2: 150, exempt: true }, 0, "free", "disabled exemption marked by the owner");
ok({ fuel: "petrol", firstUsedDate: "2012-01-01", co2: 150, taxStatus: "Exempt" }, 0, "free", "DVLA says exempt");
// --- historic: built before 1 January (tax year start - 40). 2026/27 = before 1 Jan 1986; rolls on each 1 April ---
ok({ fuel: "petrol", year: 1985, engine: 1600 }, 0, "free", "built 1985 is free in 2026/27");
r = V({ fuel: "petrol", year: 1985, engine: 1600 }, NOW); assert.equal(r.exact, true); assert.match(r.why, /1 January 1986/);
ok({ fuel: "petrol", year: 1986, engine: 1600 }, 375, "exact", "built 1986 is not yet free");
ok({ fuel: "petrol", year: 1986, firstUsedDate: "1986-01-07", engine: 1600 }, 0, "free", "registered before 8 Jan 1986 and build date unknown"); assert.equal(V({ fuel: "petrol", year: 1986, firstUsedDate: "1986-01-07", engine: 1600 }, NOW).exact, false);
ok({ fuel: "petrol", year: 1986, firstUsedDate: "1986-01-08", engine: 1600 }, 375, "exact", "registered 8 Jan 1986 is not exempt");
ok({ fuel: "petrol", year: 1986, engine: 1600 }, 375, "exact", "1986 on 31 Mar 2027 (still 2026/27)", "2027-03-31");
ok({ fuel: "petrol", year: 1986, engine: 1600 }, 0, "free", "1986 on 1 Apr 2027 (rolls to 1987)", "2027-04-01");
ok({ fuel: "petrol", year: 1985, engine: 1600 }, 0, "free", "1985 stays free in the next year", "2027-04-01");
ok({ fuel: "electric", year: 1980 }, 0, "free", "historic electric");
ok({ fuel: "petrol", year: 1970, typeApproval: "L3e", engine: 500 }, 0, "free", "historic motorcycle");
// --- cars before 1 March 2001: engine size ---
ok({ fuel: "petrol", firstUsedDate: "1995-05-05", engine: 1549 }, 230, "exact", "1549cc"); ok({ fuel: "diesel", firstUsedDate: "1995-05-05", engine: 1550 }, 375, "exact", "1550cc");
assert.equal(V({ fuel: "electric", firstUsedDate: "1999-01-01" }, NOW).kind, "check", "old electric car is not guessed");
// --- 2001 to 2017: bands A to M, K rule, 2006 edge, hybrids the same as petrol ---
ok({ fuel: "HYBRID ELECTRIC", firstUsedDate: "2012-03-01", co2: 99 }, 20, "exact", "hybrid band A");
ok({ fuel: "DIESEL", firstUsedDate: "2012-03-01", co2: 256, rde: "1" }, 790, "exact", "diesel band M (RDE only matters for the first payment)");
r = V({ fuel: "PETROL", firstUsedDate: "2004-05-14", co2: 331 }, NOW); assert.equal(r.band, "Band K"); assert.equal(r.headline, "£445 a year");
assert.equal(V({ fuel: "PETROL", firstUsedDate: "2012-03-01", co2: 180 }, NOW).band, "Band I");
// only a year: edge years say "about"
r = V({ fuel: "petrol", year: 2012, co2: 130 }, NOW); assert.equal(r.kind, "exact"); assert.equal(r.amount, 170);
assert.equal(V({ fuel: "petrol", year: 2017, co2: 130 }, NOW).exact, false, "2017 on its own could be before or after April");
assert.equal(V({ fuel: "petrol", year: 2001, co2: 130, engine: 1998 }, NOW).exact, false, "2001 on its own could be before or after March");
assert.match(V({ fuel: "petrol", year: 2004, co2: 331 }, NOW).headline, /£445/);
// --- from 1 April 2017: first-year vs standard, RDE2, extra rate for years 2 to 6 ---
r = V({ fuel: "petrol", firstUsedDate: "2026-06-01", co2: 140 }, NOW); assert.match(r.extra, /First-year rate applies now/); assert.match(r.why, /£560/); assert.equal(r.amount, 200);
r = V({ fuel: "diesel", firstUsedDate: "2026-06-01", co2: 140, rde: "2" }, NOW); assert.match(r.why, /£560/);
r = V({ fuel: "diesel", firstUsedDate: "2026-06-01", co2: 140, rde: "1" }, NOW); assert.match(r.why, /£1,410/);
r = V({ fuel: "diesel", firstUsedDate: "2026-06-01", co2: 140 }, NOW); assert.match(r.why, /more if the diesel is not RDE2/);
r = V({ fuel: "petrol", firstUsedDate: "2026-06-01", co2: 260 }, NOW); assert.match(r.why, /£5,690/);
r = V({ fuel: "electric", firstUsedDate: "2026-06-01", co2: 0, listPrice: 30000 }, NOW); assert.match(r.why, /£10/); assert.equal(r.amount, 200);
r = V({ fuel: "petrol", firstUsedDate: "2024-01-15", co2: 150, listPrice: 30000 }, NOW); assert.equal(r.amount, 200); assert.equal(r.kind, "exact"); assert.equal(r.extra, "");
ok({ fuel: "petrol", firstUsedDate: "2024-01-15", listPrice: 40000 }, 200, "exact", "exactly £40,000 is not over");
ok({ fuel: "petrol", firstUsedDate: "2024-01-15", listPrice: 40001 }, 640, "exact", "over £40,000");
r = V({ fuel: "petrol", firstUsedDate: "2024-01-15" }, NOW); assert.equal(r.kind, "either"); assert.equal(r.amount, 200); assert.equal(r.alt, 640); assert.equal(r.askPrice, true); assert.match(r.headline, /£200 a year, or £640 if it cost over £40,000 new/);
// the extra rate ends after year 6
ok({ fuel: "petrol", firstUsedDate: "2020-12-01" }, 200, "exact", "just over 6 years: no extra");
assert.equal(V({ fuel: "petrol", firstUsedDate: "2020-12-20" }, NOW).kind, "either", "just under 6 years: extra may apply");
ok({ fuel: "petrol", firstUsedDate: "2019-01-01", listPrice: 90000 }, 200, "exact", "old expensive car no longer pays extra");
// electric: £50,000 limit, only for cars registered from 1 April 2025
ok({ fuel: "electric", firstUsedDate: "2025-04-01", listPrice: 50000 }, 200, "exact", "EV at £50,000 is not over");
ok({ fuel: "electric", firstUsedDate: "2025-04-01", listPrice: 50001 }, 640, "exact", "EV over £50,000 registered 1 Apr 2025");
ok({ fuel: "electric", firstUsedDate: "2025-03-31", listPrice: 90000 }, 200, "exact", "EV registered before 1 Apr 2025: no extra");
r = V({ fuel: "electric", firstUsedDate: "2025-04-01" }, NOW); assert.equal(r.alt, 640); assert.match(r.headline, /£50,000/);
r = V({ fuel: "FUEL CELLS", firstUsedDate: "2024-01-01", listPrice: 90000 }, NOW); assert.equal(r.amount, 200, "hydrogen counts as zero emission, registered before Apr 2025");
ok({ fuel: "HYBRID ELECTRIC", firstUsedDate: "2024-01-15", listPrice: 45000 }, 640, "exact", "hybrids use the £40,000 limit");
// --- light goods vehicles (N1) ---
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2012-01-01" }, 360, "exact", "van");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2021-01-01", co2: 250 }, 360, "exact", "van ignores CO2");
ok({ fuel: "electric", typeApproval: "N1", firstUsedDate: "2021-01-01" }, 360, "exact", "electric van");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2003-03-01", euro: "EURO 4" }, 140, "exact", "Euro 4 van from 1 Mar 2003");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2003-02-28", euro: "EURO 4" }, 360, "exact", "Euro 4 van just before the window");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2006-12-31", euro: "EURO 4" }, 140, "exact", "Euro 4 van 31 Dec 2006");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2007-01-01", euro: "EURO 4" }, 360, "exact", "Euro 4 van from 2007");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2009-01-01", euro: "EURO 5" }, 140, "exact", "Euro 5 van from 1 Jan 2009");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2010-12-31", euro: "EURO 5" }, 140, "exact", "Euro 5 van 31 Dec 2010");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2011-01-01", euro: "EURO 5" }, 360, "exact", "Euro 5 van from 2011");
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2005-06-01", euro: "EURO 3" }, 360, "exact", "Euro 3 van in the window pays the full rate");
r = V({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "2005-06-01" }, NOW); assert.equal(r.kind, "either"); assert.equal(r.alt, 140);
ok({ fuel: "diesel", typeApproval: "N1", firstUsedDate: "1999-01-01", engine: 2500 }, 375, "exact", "van before March 2001: engine size");
ok({ fuel: "diesel", typeApproval: "M1", firstUsedDate: "2012-01-01", co2: 195, model: "L200" }, 410, "exact", "DVLA says M1, so it is a car even if the name looks like a pickup");
r = V({ fuel: "diesel", body: "van", firstUsedDate: "2012-01-01" }, NOW); assert.equal(r.amount, 360); assert.equal(r.exact, false, "a van known only by its name is 'about'");
// --- motorcycles by engine size ---
[[125, 27], [150, 27], [151, 59], [400, 59], [401, 90], [600, 90], [601, 125], [1200, 125]].forEach(function (b) { ok({ fuel: "petrol", typeApproval: "L3e", engine: b[0], firstUsedDate: "2015-01-01" }, b[1], "exact", b[0] + "cc motorcycle"); });
ok({ fuel: "electric", typeApproval: "L3e", firstUsedDate: "2021-01-01" }, 27, "exact", "electric motorcycle");
ok({ fuel: "petrol", wheelplan: "2 WHEEL", engine: 650, firstUsedDate: "2015-01-01" }, 125, "exact", "motorcycle by wheel plan");
assert.equal(V({ fuel: "petrol", typeApproval: "L3e", firstUsedDate: "2015-01-01" }, NOW).ok, false, "no engine size, no guess");
assert.equal(V({ fuel: "petrol", typeApproval: "L5e", engine: 200, firstUsedDate: "2015-01-01" }, NOW).kind, "check", "tricycles go to GOV.UK");
assert.equal(V({ fuel: "petrol", wheelplan: "3 WHEEL", engine: 1000, firstUsedDate: "2015-01-01" }, NOW).kind, "check");
// --- heavy, motorhomes, steam: never guessed ---
["N2", "N3", "M2", "M3"].forEach(function (t) { assert.equal(V({ fuel: "diesel", typeApproval: t, firstUsedDate: "2015-01-01" }, NOW).kind, "check", t); });
assert.equal(V({ fuel: "diesel", revenueWeight: 7500, firstUsedDate: "2015-01-01" }, NOW).kind, "check", "over 3,500kg");
assert.equal(V({ fuel: "diesel", model: "Swift Motorhome", firstUsedDate: "2015-01-01", co2: 200 }, NOW).kind, "check", "motorhome");
assert.equal(V({ fuel: "STEAM", firstUsedDate: "2015-01-01" }, NOW).kind, "check", "steam");
r = V({ fuel: "diesel", revenueWeight: 7500 }, NOW); assert.equal(r.headline, "Check on GOV.UK"); assert.equal(r.ok, false);
// --- headlines and what the owner is asked for ---
assert.equal(V({ fuel: "petrol", firstUsedDate: "2012-01-01" }, NOW).headline, "Add CO₂ in Edit");
assert.equal(V({ fuel: "petrol", firstUsedDate: "1999-01-01" }, NOW).headline, "Add engine size in Edit");
assert.equal(V({}, NOW).ok, false);
assert.equal(V({ fuel: "petrol", firstUsedDate: "2004-05-14", co2: 331 }, NOW).kind, "exact");
// the DVLA path: month only, plus type fields from /ves
const I2 = W.info({ ves: { reg: "2012-04", co2: 150, fuel: "DIESEL", cc: 1998, ta: "N1", wp: "2 AXLE RIGID BODY", rw: 2800, rde: "", euro: "EURO 5", st: "Taxed" }, listPrice: 42000, vedExempt: false });
assert.equal(I2.typeApproval, "N1"); assert.equal(I2.revenueWeight, 2800); assert.equal(V(I2, NOW).amount, 360);
assert.equal(W.info({ ves: { reg: "2023-04", co2: 120, fuel: "PETROL" }, listPrice: 45000 }).listPrice, 45000);
const NZ = W.normalise({ typeApproval: "N1", wheelplan: "2 AXLE RIGID BODY", revenueWeight: 2800, realDrivingEmissions: "2", taxStatus: "Taxed", monthOfFirstRegistration: "2012-04" });
assert.deepEqual([NZ.ta, NZ.wp, NZ.rw, NZ.rde, NZ.st], ["N1", "2 AXLE RIGID BODY", 2800, "2", "Taxed"]);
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

// ---- years 2 to 6 extra-rate line (list price unknown) ----
(function () {
  var v = V({ fuel: "Petrol", co2: 120, firstUsedDate: "2021-03-15", year: 2021 }, NOW);
  assert.equal(v.extraLine, "If it cost over £40,000 new, tax is £640 a year until Mar 2027."); assert.equal(window.vedExtraLine({ fuel: "Petrol", co2: 120, firstUsedDate: "2021-03-15", year: 2021 }, NOW), v.extraLine);
  assert.equal(V({ fuel: "Petrol", co2: 120, firstUsedDate: "2021-03-15", year: 2021, listPrice: 30000 }, NOW).extraLine, "");   // price known: no line
  assert.equal(V({ fuel: "Petrol", co2: 120, firstUsedDate: "2026-06-15", year: 2026 }, NOW).extraLine, "");                       // first year
  assert.equal(V({ fuel: "Petrol", co2: 120, firstUsedDate: "2019-03-15", year: 2019 }, NOW).extraLine, "");                       // past year 6
  assert.equal(V({ fuel: "Petrol", co2: 120, year: 2021 }, NOW).extraLine, "");                                                     // no date
  assert.equal(V({ fuel: "Petrol", co2: 150, firstUsedDate: "2014-03-15", year: 2014 }, NOW).extraLine, "");                       // before April 2017
  assert.equal(V({ fuel: "Electric", co2: 0, firstUsedDate: "2024-03-15", year: 2024 }, NOW).extraLine, "");                       // EV before April 2025
  assert.equal(V({ fuel: "Electric", co2: 0, firstUsedDate: "2025-06-15", year: 2025 }, NOW).extraLine, "If it cost over £50,000 new, tax is £640 a year until Jun 2031.");
})();
console.log("ved + clean air tests ok");
