/* Populate details: pick the best spec row for a car and merge the sources. Pure logic, no page code (car-fill-ui.js does the page).
   Sources, best first, per field:  you (typed, never overwritten)  >  official (RDW / DVLA)  >  shared (other owners, via the Worker)  >  database (data/spec/*.json, cardata.wiki, CC BY 4.0).
   Fields: bhp, tq (lb-ft), s060 (s), mph, kg (kerb weight), tank (L), mpg (official combined, UK).
   Shard row: [model, variant, yearFrom, yearTo(0=on sale), fuel P/D/E/H, cc, bhp, nm, s060, mph, tankL, kerbKg, ukMpg, co2] */
(function (root) {
  "use strict";
  function hpLabel(l, bhp) { var n = String(l).replace(/\s*\((\d{2,4})(\s*HP)?\)\s*$/i, ""); return bhp ? n + " \u00b7 " + bhp + " bhp" : n; } /* picker shows bhp, not the spec row's HP */
  var FIELDS = ["bhp", "tq", "s060", "mph", "kg", "tank", "mpg"];
  var LABEL = { bhp: "Power", tq: "Torque", s060: "0\u201360", mph: "Top speed", kg: "Kerb weight", tank: "Tank", mpg: "Official mpg" };
  var NM_TO_LBFT = 0.737562;
  var MAKEFIX = { "MERCEDES": "MERCEDES-BENZ", "MERCEDES BENZ": "MERCEDES-BENZ", "VW": "VOLKSWAGEN", "CITRO\u00cbN": "CITROEN", "SKODA AUTO": "SKODA", "OPEL": "VAUXHALL",
    /* odd make names from the MOT / DVLA record -> the spec file name */
    "SMART (MCC)": "SMART", "SMART MCC": "SMART", "SMART AUTOMOBILE": "SMART", "SSANG YONG": "SSANGYONG", "MG MOTOR": "MG", "DS AUTOMOBILES": "DS", "GREAT WALL": "GWM", "TATA": "TATA MOTORS", "ASTON MARTIN LAGONDA": "ASTON MARTIN", "ALFA": "ALFA ROMEO", "ROLLS ROYCE": "ROLLS-ROYCE", "LAND-ROVER": "LAND ROVER" };
  function up(s) { return String(s == null ? "" : s).toUpperCase().replace(/\s+/g, " ").trim(); }
  function normMake(m) { m = up(m); return MAKEFIX[m] || m; }
  function slug(m) { return normMake(m).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function fuelCode(f) { f = String(f || "").toLowerCase(); if (/hybrid|phev/.test(f)) return "H"; if (/elec/.test(f)) return "E"; if (/diesel|heavy oil|gas oil/.test(f)) return "D"; if (/petrol|gasoline/.test(f)) return "P"; return "O"; }
  function modelKey(model) { var t = up(model).split(" "); if (/^\d+$/.test(t[0]) && t[1]) return t[0] + " " + t[1]; return t[0] || ""; }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  /* Community datasets name the same car many ways ("C-CLASS", "C CLASS SEDAN", "C-KLASSE"). Compare on a tidy form. */
  function tidy(m) {
    return up(m).replace(/^AMG\s+(?=[A-Z]\s?\d)/, "").replace(/-/g, " ").replace(/KLASSE/g, "CLASS").replace(/\b(SEDAN|SALOON|COUPE|COUP|ESTATE|T MODELL|FACELIFT|FOUR DOOR|MODEL YEAR \d{4}|L)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  /* Mercedes performance badge in the MOT name: "A 35", "C 63", "GLA 45", "CLA 35". Returns "A 35" or "". */
  function badgeHas(badge, r) { var t = badge.split(" "); return new RegExp("\\b" + t[0] + "\\s?" + t[1] + "\\b").test(tidy(r[0]) + " " + up(r[1])); }
  function badgeOf(make, model) {
    if (normMake(make) !== "MERCEDES-BENZ") return "";
    var t = /\b(A|B|C|E|S|CLA|CLS|GLA|GLB|GLC|GLE|GLS)\s?(35|43|45|53|63)\b/.exec(tidy(model));
    return t ? t[1] + " " + t[2] : "";
  }
  /* DVSA gives "320D" or "C220D"; the dataset says "3 SERIES" or "C CLASS". Extra names to try. */
  function aliases(make, model) {
    var m = tidy(model), out = [m, modelKey(m), m.replace(/ /g, "")], mk = normMake(make), t;
    if (mk === "BMW" && (t = /^([1-8])\d\d/.exec(m.replace(/ /g, "")))) out.push(t[1] + " SERIES");
    if (mk === "BMW" && (t = /^(X[1-7]|Z[348]|I[3-8X])/.exec(m.replace(/ /g, "")))) out.push(t[1]);
    if (mk === "MERCEDES-BENZ" && (t = /^(A|B|C|E|S|V|G|R)\s?\d{2,3}/.exec(m))) out.push(t[1] + " CLASS");
    if (mk === "MERCEDES-BENZ" && /^[ABCEGSVR]$/.test(m)) out.push(m + " CLASS"); /* DVLA/MOT often give just "A" or "C" */
    if (mk === "MERCEDES-BENZ" && (t = /^(CLA|CLS|GLA|GLB|GLC|GLE|GLS|SLK|SLC|SL)\s?\d*/.exec(m))) out.push(t[1] === "SLK" ? "SLK" : t[1] + (/^(CLA|CLS|SLK|SLC|SL)$/.test(t[1]) ? "" : " CLASS"), t[1]);
    if (/^\d{3,4}\s+\S/.test(m)) out.push(m.split(" ")[0]); /* "3008 GT EV" -> "3008" (trim and fuel words after a model number) */
    return out.filter(function (x, i) { return x && out.indexOf(x) === i; });
  }
  function digitsOf(m) { var t = /(\d+)/.exec(String(m).replace(/ SERIES$/, " SERIES")); return t ? t[1] : ""; }
  function related(al, rm) {
    var base = al[0], first = base.split(" ")[0], d = digitsOf(base.replace(/\b(19|20)\d\d\b/g, ""));
    if (!rm || rm === base) return false;
    var rmD = digitsOf(rm), rmLetters = rm.replace(/[^A-Z]/g, "");
    // same model number: A4 -> S4 / RS4 / RS 4, 3 SERIES -> M3, 911 -> 911 TURBO
    if (d && rmD === d && rmLetters.length <= 4 && /^(S|RS|M|R|SQ|RSQ|AMG|GT|GTI|ST|TURBO|N|JCW|TYPE R|VXR|SRT|SVR)?\s?\d/.test(rm.replace(/ SERIES$/, ""))) return true;
    if (d && rmD === d && rm.indexOf(base) === 0) return true;
    // same first word: GOLF -> GOLF GTI / GOLF R, FOCUS -> FOCUS ST / RS, C CLASS -> C 63 AMG
    if (first.length >= 3 && rm.split(" ")[0] === first) return true;
    if (/^[A-Z] CLASS$/.test(base) && new RegExp("^" + first + " ?\\d{2,3}\\b").test(rm)) return true;
    return false;
  }
  /* Rows that could be this car, best fit first. q = {make, model, year, cc, fuel, co2}. */
  function candidates(rows, q) {
    var badge = badgeOf(q.make, q.model);
    var al = aliases(q.make, q.model), fu = fuelCode(q.fuel), year = +q.year || 0, cc = +q.cc || 0, co2 = +q.co2 || 0, obhp = +q.bhp || 0;
    if (!rows || !al.length || !al[0]) return [];
    /* A row is only used when it agrees with the official record: fuel (hybrid or not, CNG/LPG), engine size, CO2 and official power.
       Conflicting rows are dropped; if none is left nothing engine-specific is filled. */
    var plain = fu === "P" || fu === "D";
    var txt = up(q.model) + " " + up(q.name);
    var mild = fu === "H" && /\bMHEV\b|MILD/.test(txt) && !/\bPHEV\b|PLUG/.test(txt);
    function fits(r) {
      var y0 = r[2], y1 = r[3] || (y0 + 7);
      if (year && y0 && (year < y0 - 1 || year > y1 + 1)) return false; /* a model year can start the year before its first registration */
      if (!r[4] && !r[5] && !r[6] && !r[7] && !r[8] && !r[9] && !r[10] && !r[12]) return false; /* stub row: only a placeholder weight */
      if (fu === "E" && !r[4] && !/\b(ELECTRIC|EV|E-?TRON|KWH)\b/i.test(String(r[1]))) return false;
      if (fu !== "O" && r[4] && r[4] !== fu && !(mild && (r[4] === "P" || r[4] === "D"))) return false;
      if (plain && /\b(CNG|LPG|GPL|BI-?FUEL|HYBRID|PHEV|HEV|MHEV|ELECTRIC)\b/i.test(String(r[1]))) return false;
      if (cc && r[5] && Math.abs(r[5] - cc) > 50) return false;
      if (co2 && r[13] > 0 && Math.abs(r[13] - co2) > Math.max(20, co2 * 0.15)) return false;
      if (obhp && r[6] > 0 && Math.abs(r[6] - obhp) > obhp * 0.12) return false;
      return true;
    }
    var out = [], tier = 0, i;
    for (i = 0; i < al.length && !out.length; i++) { var a = al[i]; out = rows.filter(function (r) { return tidy(r[0]) === a && fits(r); }); tier = i; }
    if (!out.length) { var k = al[1] || al[0]; out = rows.filter(function (r) { return tidy(r[0]).indexOf(k + " ") === 0 && fits(r); }); tier = 3; }
    if (!out.length) { var tok = al[0].replace(/ /g, ""); if (tok.length >= 3) { out = rows.filter(function (r) { return (tidy(r[0]) + tidy(r[1])).replace(/ /g, "").indexOf(tok) >= 0 && fits(r); }); tier = 4; } }
    /* DVLA often names a performance version by its base model (an Audi S4 4.2 V8 is "A4", an M3 is "3 SERIES", a Golf R is "GOLF").
       Nothing fits on model + engine size, so try the same make's sister models (same number or same first word: S4/RS4, M3,
       GOLF GTI, FOCUS ST, C 63 AMG...) that fit the engine size, year and fuel. Unrelated models are never used. */
    if (cc && !out.some(function (r) { return r[5] > 0 && r[6] > 0; })) { /* nothing with a known engine size: rows with no cc can't tell a 2.0 from a 4.0 */
      var sis = rows.filter(function (r) { return r[5] > 0 && r[6] > 0 && related(al, tidy(r[0])) && fits(r); });
      if (sis.length) { out = sis; tier = 6; }
    }
    if (mild && out.some(function (r) { return r[4] === "H"; })) out = out.filter(function (r) { return r[4] === "H"; }); /* mild hybrid: use the hybrid rows when the data has them */
    if (badge) { var bg = out.filter(function (r) { return badgeHas(badge, r); }); if (bg.length) out = bg; } /* an AMG 35/45/63 in the name: keep only rows with that badge */
    return out.map(function (r) {
      var y0 = r[2], y1 = r[3] || (y0 + 7), mid = (y0 + y1) / 2;
      var d = (cc && r[5] ? Math.abs(r[5] - cc) : 30) + (co2 && r[13] ? Math.abs(r[13] - co2) * 1.5 : 0) + (year && y0 ? Math.abs(year - mid) * 0.3 : (year ? 3 : 0)) + tier;
      return { row: r, d: d };
    }).sort(function (a, b) { return a.d - b.d; }).map(function (x) { return x.row; });
  }
  function fromRow(r) {
    var o = {};
    if (r[6]) o.bhp = r[6]; if (r[7]) o.tq = Math.round(r[7] * NM_TO_LBFT); if (r[8]) o.s060 = r[8]; if (r[9]) o.mph = r[9];
    if (r[10]) o.tank = r[10]; if (r[11]) o.kg = r[11]; if (r[12]) o.mpg = r[12];
    return o;
  }
  /* Which of the close rows agree? Fields where they all agree (within 6%) are safe to fill; power-type fields need one engine. */
  /* Narrow the engine choices with this car's own DVLA CO2 (g/km). Rows carry CO2 (listed, or worked out from L/100km).
     Keeps rows within 5 g/km; if none, within 10. Rows with no CO2 are kept only when nothing matched. Returns null when CO2 can't help. */
  var CO2_NEAR = 5, CO2_WIDE = 10;
  function narrowByCo2(rows, co2) {
    co2 = +co2 || 0;
    if (!co2 || !rows.length) return null;
    var withCo2 = rows.filter(function (r) { return r[13] > 0; });
    if (!withCo2.length) return null;
    var near = withCo2.filter(function (r) { return Math.abs(r[13] - co2) <= CO2_NEAR; });
    if (!near.length) near = withCo2.filter(function (r) { return Math.abs(r[13] - co2) <= CO2_WIDE; });
    if (!near.length) return null;
    return near;
  }
  /* Power of a row: its bhp column, else the HP/PS figure in its label (some rows have the label but no column). */
  function rowBhp(r) { if (r[6]) return r[6]; var m = /\((\d{2,3})\s*(?:HP|PS)\)/i.exec(String(r[1])); return m ? +m[1] : 0; }
  function choose(cands, year, co2, fuel) {
    var phev = /\bPHEV\b|PLUG-?IN/i.test(String(fuel || "")) || (fuelCode(fuel) === "H" && +co2 > 0 && +co2 <= 50);
    if (!cands.length) return { fields: {}, variant: "", options: [], exact: false, n: 0, rows: [] };
    var top = cands[0], near = cands.filter(function (r) { return r[4] === top[4] && (!top[5] || !r[5] || Math.abs(r[5] - top[5]) <= 30); });
    year = +year || 0;
    if (year) { var inYear = near.filter(function (r) { return r[2] <= year && year <= (r[3] || r[2] + 7); }); if (inYear.length) near = inYear; }
    var byCo2 = narrowByCo2(near, co2);
    if (byCo2) near = byCo2;
    var bhps = near.map(rowBhp).filter(Boolean);
    var one = !bhps.length || (Math.max.apply(0, bhps) - Math.min.apply(0, bhps)) <= Math.min.apply(0, bhps) * 0.06;
    var fields = {};
    FIELDS.forEach(function (f) {
      var idx = { bhp: 6, tq: 7, s060: 8, mph: 9, tank: 10, kg: 11, mpg: 12 }[f];
      var vals = near.map(function (r) { return f === "bhp" ? rowBhp(r) : r[idx]; }).filter(Boolean);
      if (!vals.length) return;
      var lo = Math.min.apply(0, vals), hi = Math.max.apply(0, vals);
      var tol = one ? (f === "tank" ? 0.1 : f === "kg" ? 0.04 : 0.06) : 0.02; /* several engines: only a figure they all share (within about 2%) is filled */
      if (hi - lo <= lo * tol || (one && near.length === 1) || (one && bhps.length && (f === "s060" || f === "kg" || f === "mph" || f === "tank") && hi - lo <= lo * 0.2)) fields[f] = f === "tq" ? Math.round(median(vals) * NM_TO_LBFT) : f === "kg" ? Math.round(median(vals)) : Math.round(median(vals) * 10) / 10;
    });
    var options = [];
    if (!one) {
      var seen = {};
      near.forEach(function (r) { var k = rowBhp(r); if (k && !seen[k] && options.length < 6) { seen[k] = 1; options.push({ label: hpLabel(r[1] || (r[5] + " cc"), k), bhp: k, row: r }); } });
      options.sort(function (a, b) { return a.bhp - b.bhp; });
    }
    if (phev) delete fields.mpg; /* plug-in hybrid: the CO2-based mpg is not a real mpg */
    return { fields: fields, variant: one && near.length === 1 ? top[1] : "", options: options, exact: one, n: near.length, rows: near };
  }
  /* What is this car really called? DVLA names a performance version by its base model (S4 is "A4", M3 is "3 SERIES").
     ch = choose(...) result (ch.rows are the spec rows that fit this car). q = {make, model, year, cc, fuel, co2, bhp(optional, official)}.
     Returns null when the DVLA name already fits (or nothing related fits), else
       { from: "A4", model: "S4", confident: bool, options: ["S4"] }
     confident only when ONE related model fits, the year is inside its years, the engine is within 25 cc, the fuel is known and matches,
     the car's own CO2 (needed) is within 30 g/km of a row, and official power (if known) is within 12%. Otherwise it is only a suggestion. */
  function identify(q, ch) {
    var rows = (ch && ch.rows) || [];
    if (!rows.length || !q || !q.model) return null;
    var al = aliases(q.make, q.model), names = {}, order = [];
    rows.forEach(function (r) { var k = tidy(r[0]); if (k && !names[k]) { names[k] = r[0]; order.push(k); } });
    if (order.some(function (k) { return al.indexOf(k) >= 0; })) return null; /* the DVLA name is one of the answers: keep it */
    order = order.filter(function (k) { return related(al, k); });
    if (!order.length) return null;
    var year = +q.year || 0, cc = +q.cc || 0, co2 = +q.co2 || 0, bhp = +q.bhp || 0, fu = fuelCode(q.fuel);
    var inRows = order.length === 1 ? rows.filter(function (r) { return tidy(r[0]) === order[0]; }) : [];
    var sure = order.length === 1 && inRows.length > 0 && year > 0 && cc > 0 && fu !== "O" && co2 > 0 &&
      inRows.every(function (r) {
        var y1 = r[3] || r[2] + 7;
        return r[2] && year >= r[2] && year <= y1 && r[5] && Math.abs(r[5] - cc) <= 25 && (!r[4] || r[4] === fu || (fu === "H" && r[4] === "P"));
      }) &&
      (!inRows.some(function (r) { return r[13] > 0; }) || inRows.some(function (r) { return r[13] > 0 && Math.abs(r[13] - co2) <= 30; })) &&
      (!bhp || inRows.every(function (r) { return !r[6] || Math.abs(r[6] - bhp) <= bhp * 0.12; }));
    return { from: String(q.model), model: names[order[0]], confident: !!sure, options: order.slice(0, 4).map(function (k) { return names[k]; }) };
  }
  /* A chosen option: take every number from that row. */
  function useOption(opt) { return { fields: fromRow(opt.row), variant: opt.row[1] || "", options: [], exact: true, n: 1 }; }

  /* Merge. parts = {you:{}, official:{}, shared:{}, db:{}}. Returns {values:{f:v}, src:{f:"you"|"official"|"shared"|"db"}}. */
  function merge(parts) {
    var order = ["you", "official", "shared", "db"], values = {}, src = {};
    FIELDS.forEach(function (f) {
      for (var i = 0; i < order.length; i++) { var v = parts[order[i]] && parts[order[i]][f]; if (v) { values[f] = v; src[f] = order[i]; break; } }
    });
    return { values: values, src: src };
  }
  /* RDW gives bhp only when one engine fits and kerb weight nearly always. A dataset that cannot tell engines apart yields to RDW; a clear dataset engine is kept unless RDW disagrees by over 12%. */
  function officialFrom(rdw, dbFields, dbExact) {
    var o = {};
    if (!rdw) return o;
    if (rdw.bhp) o.bhp = rdw.bhp; /* official power always wins */
    if (rdw.kg && (!dbFields.kg || !dbExact || Math.abs(rdw.kg - dbFields.kg) / rdw.kg > 0.15)) o.kg = rdw.kg;
    return o;
  }
  /* Shared figures from other owners (community = Worker /spec "community": {field:{v,n,of}}). They fill gaps but never override a clear database figure:
     a figure more than 25% away from the database row is another engine's, so it is ignored. Shared power is used only when 2+ owners agree on it and it
     matches one of the engine choices (then it also picks that engine, like official power). Returns {shared:{f:v}, pick:option|null}. */
  function gateShared(community, ch) {
    var out = {}, pick = null;
    Object.keys(community || {}).forEach(function (f) {
      var c = community[f]; if (!c || !c.v) return;
      if (f === "bhp") {
        if (!(c.n >= 2 && c.n === c.of)) return;
        if (ch && ch.exact && ch.fields && ch.fields.bhp && Math.abs(c.v - ch.fields.bhp) > ch.fields.bhp * 0.25) return;
        if (ch && !ch.exact && ch.options && ch.options.length) {
          var near = ch.options.slice().sort(function (a, b) { return Math.abs(a.bhp - c.v) - Math.abs(b.bhp - c.v); })[0];
          if (Math.abs(near.bhp - c.v) > c.v * 0.08) return;
          pick = near;
        }
      } else if (ch && ch.fields && ch.fields[f] && Math.abs(c.v - ch.fields[f]) > ch.fields[f] * 0.25) return;
      out[f] = c.v;
    });
    return { shared: out, pick: pick };
  }
  function isPhev(fuel, co2) { return /\bPHEV\b|PLUG-?IN/i.test(String(fuel || "")) || (fuelCode(fuel) === "H" && +co2 > 0 && +co2 <= 50); }
  function mpgFromCo2(co2, fuel) { if (isPhev(fuel, co2)) return 0; var L = root.MpgLookup; if (!L || !L.officialFromCo2) return 0; var r = L.officialFromCo2(co2, L.fuelFamily ? L.fuelFamily(fuel) : fuel, "NEDC"); return r ? r.official : 0; }

  var api = { related: related, FIELDS: FIELDS, LABEL: LABEL, normMake: normMake, slug: slug, fuelCode: fuelCode, candidates: candidates, choose: choose, identify: identify, gateShared: gateShared, narrowByCo2: narrowByCo2, isPhev: isPhev, useOption: useOption, fromRow: fromRow, merge: merge, officialFrom: officialFrom, mpgFromCo2: mpgFromCo2 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.D3CarFill = api;
})(typeof window !== "undefined" ? window : globalThis);
