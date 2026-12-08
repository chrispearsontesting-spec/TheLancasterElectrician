/* Car figures on the Showcase (Stats card in showcase-edit.html).
   One source of truth: the car in gt.garage (bhp, tq = torque in lb-ft, s060, mph, kg, tank in L, mpg), the same fields
   "Populate details" fills on the Add/Edit car sheet. The showcase draft (gt.showDrafts) keeps a copy in d.stats
   (bhp, torque = Nm, zero60, top, weight, tank, mpg) so the existing editor, Show view preview and publish keep working.
   Per figure, on the car:
     car.showSpec[key]    = {link:"car"|"own", v:<car value the copy came from>}
        link "car": the showcase copy follows the car (Populate details / car sheet edits show up here).
        link "own": the showcase has its own value (typed on the showcase before the car had one, or different from it).
     car.showStatPub[key] = true/false: shown on the public card. Missing = performance figures public, tank/mpg private.
   Existing showcase values are never overwritten by the car's figures. No new storage keys. */
(function (root) {
  "use strict";
  var NM_TO_LBFT = 0.737562;
  var FIGS = [
    { k: "bhp", car: "bhp", unit: "bhp", perf: true },
    { k: "torque", car: "tq", unit: "Nm", perf: true, nm: true },
    { k: "zero60", car: "s060", unit: "0-60 (s)", perf: true },
    { k: "top", car: "mph", unit: "mph top", perf: true },
    { k: "weight", car: "kg", unit: "kg", perf: true },
    { k: "tank", car: "tank", unit: "L tank", perf: false },
    { k: "mpg", car: "mpg", unit: "mpg", perf: false }
  ];
  function byKey(k) { for (var i = 0; i < FIGS.length; i++) if (FIGS[i].k === k) return FIGS[i]; return null; }
  function garage() { try { var s = JSON.parse(localStorage.getItem("gt.garage") || "null"); return s && s.cars && s.cars.length ? s : null; } catch (e) { return null; } }
  function saveGarage(s) { localStorage.setItem("gt.garage", JSON.stringify(s)); }
  function drafts() { try { return JSON.parse(localStorage.getItem("gt.showDrafts") || "{}") || {}; } catch (e) { return {}; } }
  function str(v) { return v == null ? "" : String(v).trim(); }
  function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(n) && n > 0 ? n : 0; }
  function r1(n) { return Math.round(n * 10) / 10; }
  // car value -> showcase value (torque lb-ft -> Nm), showcase value -> car value
  function toShow(f, v) { if (!str(v)) return ""; if (!f.nm) return str(v); var n = num(v); return n ? String(Math.round(n / NM_TO_LBFT)) : ""; }
  function toCar(f, v) { if (!str(v)) return ""; if (!f.nm) return str(v); var n = num(v); return n ? String(Math.round(n * NM_TO_LBFT)) : ""; }
  function localId(s, i) {
    var c = s.cars[i];
    if (!c.showLocal) { var a = new Uint8Array(9); crypto.getRandomValues(a); c.showLocal = Array.from(a).map(function (b) { return b.toString(16).padStart(2, "0"); }).join(""); saveGarage(s); }
    return c.showLocal;
  }
  function draftOf(s, i) {
    // Driv3Show.getDraft gives a full blank draft when this car has none yet (and gives the car its showLocal id).
    var d = root.Driv3Show && root.Driv3Show.getDraft ? root.Driv3Show.getDraft(i) : (drafts()[s.cars[i].showLocal] || null);
    if (d) d.stats = d.stats || {};
    return d;
  }
  function saveDraftObj(s, i, d) { var all = drafts(); all[localId(s, i)] = d; localStorage.setItem("gt.showDrafts", JSON.stringify(all)); }

  function same(a, b) { a = str(a); b = str(b); if (a === b) return true; var x = num(a), y = num(b); return !!x && !!y && Math.abs(x - y) < 0.051; }

  // Bring the showcase copy in line with the car (when the Showcase opens). Never overwrites a showcase value the owner typed.
  function sync(i) {
    var s = garage(); if (!s || !s.cars[i]) return false;
    var d = draftOf(s, i); if (!d) return false;
    s = garage(); var c = s.cars[i]; // getDraft may have given the car a showLocal id
    var changedD = false, changedC = false, meta = c.showSpec || {};
    FIGS.forEach(function (f) {
      var cv = str(c[f.car]), fromCar = toShow(f, cv), m = meta[f.k], sv = str(d.stats[f.k]);
      if (m && m.link === "car") {
        if (str(m.v) !== cv) { // the car figure changed (or was cleared) since the copy was made
          if (sv !== fromCar) { d.stats[f.k] = fromCar; changedD = true; }
          m.v = cv; changedC = true;
        }
        return;
      }
      if (m && m.link === "own") return; // the showcase keeps its own value
      // First time for this figure.
      if (!sv && fromCar) { d.stats[f.k] = fromCar; meta[f.k] = { link: "car", v: cv }; changedD = changedC = true; }
      else if (sv && fromCar && same(sv, fromCar)) { meta[f.k] = { link: "car", v: cv }; changedC = true; }
      else if (sv) { meta[f.k] = { link: "own" }; changedC = true; }
    });
    if (changedC) { c.showSpec = meta; saveGarage(s); }
    if (changedD) saveDraftObj(s, i, d);
    return changedD;
  }

  // The owner edited a figure on the Showcase: write it through to the car (one source of truth).
  function edited(i, k, value) {
    var f = byKey(k), s = garage(); if (!f || !s || !s.cars[i]) return;
    var c = s.cars[i], meta = c.showSpec || {}, v = str(value), cv = toCar(f, v);
    // Cleared on the showcase: hidden there (blank = hidden), but the car keeps its figure.
    if (!v) { meta[k] = { link: "own" }; c.showSpec = meta; saveGarage(s); return; }
    if (str(c[f.car]) !== cv) {
      if (cv) c[f.car] = cv; else delete c[f.car];
      if (c.specSrc && typeof c.specSrc === "object") { if (cv) c.specSrc[f.car] = "you"; else delete c.specSrc[f.car]; }
    }
    meta[k] = { link: "car", v: str(c[f.car]) };
    c.showSpec = meta;
    saveGarage(s);
  }

  function isPublic(i, k) {
    var f = byKey(k), s = garage(), c = s && s.cars[i];
    var p = c && c.showStatPub;
    if (p && typeof p[k] === "boolean") return p[k];
    return !!(f && f.perf);
  }
  function setPublic(i, k, on) {
    var s = garage(); if (!s || !s.cars[i]) return;
    var c = s.cars[i]; c.showStatPub = c.showStatPub || {}; c.showStatPub[k] = !!on; saveGarage(s);
  }
  // Copy of stats with hidden figures blanked, for the Show view preview and for publishing.
  function publicStats(i, stats) {
    var out = Object.assign({}, stats || {});
    FIGS.forEach(function (f) { if (!isPublic(i, f.k)) out[f.k] = ""; });
    return out;
  }


  // ---------- Showcase editor page ----------
  if (typeof document !== "undefined" && document.getElementById("statsCard")) {
    var $ = function (id) { return document.getElementById(id); };
    var g0 = garage();
    if (g0) {
      var idx = typeof g0.i === "number" && g0.cars[g0.i] ? g0.i : 0, qi = parseInt(new URLSearchParams(location.search).get("car"), 10);
      if (!isNaN(qi) && g0.cars[qi]) idx = qi;
      sync(idx);
      FIGS.forEach(function (f) {
        var inp = $(f.k); if (!inp) return;
        var lab = document.querySelector("label[for='" + f.k + "']");
        var row = document.createElement("div"); row.className = "spTop";
        if (lab) { lab.parentNode.insertBefore(row, lab); row.appendChild(lab); }
        var t = document.createElement("label"); t.className = "spPub";
        t.innerHTML = '<input type="checkbox" data-pub="' + f.k + '"/><span>Public</span>';
        row.appendChild(t);
        var cb = t.querySelector("input");
        cb.checked = isPublic(idx, f.k);
        cb.addEventListener("change", function () {
          setPublic(idx, f.k, cb.checked);
          if (root.D3ShowcaseRefresh) try { root.D3ShowcaseRefresh(); } catch (e) {}
        });
        inp.addEventListener("change", function () { edited(idx, f.k, inp.value); });
      });
    }
  }
  root.D3ShowSpecs = { FIGS: FIGS, sync: sync, edited: edited, isPublic: isPublic, setPublic: setPublic, publicStats: publicStats, toShow: toShow, toCar: toCar };
})(typeof window !== "undefined" ? window : globalThis);

