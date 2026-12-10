/* Populate details button on the car sheet (home.html). Logic is in car-fill.js; the shared numbers come from the Worker /spec route.
   Adds optional car fields: bhp, tq (lb-ft), s060, mph, kg, and car.specSrc {field: you|official|shared|db}, car.year, car.co2. Existing fields tank and mpg are reused.
   Nothing here sends the number plate anywhere except the DVLA lookup the Worker already does; shared saves carry make, model, year, engine and the numbers only. */
(function () {
  "use strict";
  var F = window.D3CarFill;
  if (!F) return;
  var IDS = { bhp: "fBhp", tq: "fTq", s060: "fS060", mph: "fMph", kg: "fKg", tank: "fTank", mpg: "fMpg" };
  var SRC = { you: "You", official: "Official", shared: "Shared", db: "Database" };
  var NOUN = { bhp: "Power", tq: "Torque", s060: "0\u201360", mph: "Top speed", kg: "Kerb weight", tank: "Tank", mpg: "Official mpg" };
  var sess = null; // {info, variant, parts, db, co2, fix:{from,to}|null, firstUsed, firstApprox}
  var curCar = null; // the saved car being edited (null when adding)
  function $(id) { return document.getElementById(id); }
  function proxy() { return (window.MOT_PROXY || "").replace(/\/$/, ""); }
  function plateKey() { return String(($("fPlate") || {}).value || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function msg(t) { var m = $("specMsg"); if (!m) return; m.textContent = t || ""; m.hidden = !t; }
  function tagEl(f) {
    var inp = $(IDS[f]); if (!inp) return null;
    var id = "spSrc_" + f, el = $(id);
    if (!el) { var lab = document.querySelector("label[for='" + IDS[f] + "']"); if (!lab) return null; el = document.createElement("small"); el.id = id; el.className = "spSrc"; lab.appendChild(el); }
    return el;
  }
  function tag(f, src) { var el = tagEl(f); if (el) el.textContent = src ? "· " + (SRC[src] || "") : ""; }
  function setVal(f, v, src) { var inp = $(IDS[f]); if (!inp) return; inp.value = v == null ? "" : String(v); inp.dataset.auto = src && src !== "you" ? "1" : ""; inp.dataset.src = src || ""; tag(f, src); }
  function readVals() { var o = {}; Object.keys(IDS).forEach(function (f) { var inp = $(IDS[f]), n = inp ? parseFloat(inp.value) : 0; if (n > 0) o[f] = n; }); return o; }
  function wire() {
    Object.keys(IDS).forEach(function (f) {
      var inp = $(IDS[f]);
      if (!inp || inp.dataset.wired) return; inp.dataset.wired = "1";
      inp.addEventListener("input", function () { inp.dataset.auto = ""; inp.dataset.src = inp.value ? "you" : ""; tag(f, inp.value ? "you" : ""); });
    });
  }
  function sameName(a, b) { return String(a || "").toUpperCase().replace(/[\s-]+/g, " ").trim() === String(b || "").toUpperCase().replace(/[\s-]+/g, " ").trim(); }
  function pretty(make, model) { return [make, model].filter(Boolean).join(" "); }
  /* The name box: change it only when it is empty or still the plain DVLA name. Never a name the owner typed. */
  function setNameIfPlain(info, from, to) {
    var nm = $("fName"); if (!nm) return false;
    var v = nm.value.trim();
    if (v && !sameName(v, pretty(info.make, from)) && !sameName(v, pretty(info.make, to))) return false;
    nm.value = pretty(info.make, to); return true;
  }
  function modelPick(idn, info) {
    var el = $("modelPick");
    if (!el) { var pk = $("specPick"); if (!pk || !pk.parentNode) return; el = document.createElement("div"); el.id = "modelPick"; el.className = "specPick"; pk.parentNode.insertBefore(el, pk); }
    if (!idn || idn.confident) { el.hidden = true; el.innerHTML = ""; return; }
    el.innerHTML = "<p class='fHint'>Is it a " + idn.options.map(function (o) { return String(o).replace(/[<>&]/g, ""); }).join(" or ") + "?</p>" + idn.options.map(function (o, i) { return "<button type='button' class='specChip' data-i='" + i + "'>" + String(pretty(info.make, o)).replace(/[<>&]/g, "") + "</button>"; }).join("");
    el.hidden = false;
    Array.prototype.forEach.call(el.querySelectorAll(".specChip"), function (b) {
      b.addEventListener("click", function () {
        var to = idn.options[+b.getAttribute("data-i")];
        sess.fix = { from: idn.from, to: to }; var named = setNameIfPlain(info, idn.from, to);
        el.hidden = true; el.innerHTML = ""; msg("Model set to " + to + (named ? "." : ". Your name stays as you typed it."));
        if (window.D3CarProfile) D3CarProfile.refresh();
      });
    });
  }
  function fuelWord(v) { return v === "hybrid" ? "hybrid" : v === "electric" ? "electric" : v === "diesel" ? "diesel" : v === "petrol" ? "petrol" : String(v || ""); }

  /* ---- sheet hooks (called from home-app.js) ---- */
  function onOpen(c, mode) {
    wire(); sess = null; curCar = mode === "add" ? null : c;
    var src = (mode !== "add" && c && c.specSrc) || {};
    ["bhp", "tq", "s060", "mph", "kg"].forEach(function (f) { setVal(f, mode === "add" ? "" : (c[f] || ""), c && c[f] ? (src[f] || "you") : ""); });
    ["tank", "mpg"].forEach(function (f) { var inp = $(IDS[f]); if (inp) { inp.dataset.auto = src[f] && src[f] !== "you" && inp.value ? "1" : ""; inp.dataset.src = inp.value ? (src[f] || "you") : ""; tag(f, inp.value ? (src[f] || "you") : ""); } });
    var pk = $("specPick"); if (pk) { pk.hidden = true; pk.innerHTML = ""; }
    msg("");
    var g = $("gSpecs"); if (g) g.open = mode !== "add" && ["bhp", "tq", "s060", "mph", "kg"].some(function (f) { return !!(c && c[f]); });
  }
  function onSave(c, looked) {
    var vals = readVals(), src = {};
    ["bhp", "tq", "s060", "mph", "kg"].forEach(function (f) { if (vals[f]) c[f] = String(vals[f]); else delete c[f]; });
    Object.keys(IDS).forEach(function (f) { var inp = $(IDS[f]); if (vals[f]) src[f] = (inp && inp.dataset.src) || "you"; });
    if (Object.keys(src).length) c.specSrc = src; else delete c.specSrc;
    if (sess && sess.info) { if (sess.info.year) c.year = sess.info.year; if (sess.co2) c.co2 = sess.co2; if (sess.info.make && !c.make) c.make = sess.info.make; if (sess.info.model && !c.model) c.model = sess.info.model; if (sess.info.cc && !c.engine) c.engine = sess.info.cc; }
    else if (looked && looked.year && !c.year) c.year = looked.year;
    /* Real model name (DVLA says A4, it is an S4). Only replaces a model that came from DVLA, never something typed. */
    var fix = sess && sess.fix;
    if (fix && (!c.model || sameName(c.model, fix.from) || sameName(c.model, fix.to))) { c.modelFix = { from: fix.from, to: fix.to }; c.model = fix.to; }
    else if (!(sess && sess.info) && c.modelFix && c.model && sameName(c.model, c.modelFix.from)) c.model = c.modelFix.to;
    if (sess && sess.firstUsed && !c.firstUsedDate) { c.firstUsedDate = sess.firstUsed; if (sess.firstApprox) c.firstUsedApprox = true; }
    share(c, vals, src);
  }
  /* Only numbers a person typed or corrected go to the shared store (so blind copies of the database never outvote a fix). */
  function share(c, vals, src) {
    var p = proxy(), mk = c.make || (sess && sess.info && sess.info.make), md = c.model || (sess && sess.info && sess.info.model);
    var yr = c.year || (sess && sess.info && sess.info.year), cc = c.engine || (sess && sess.info && sess.info.cc);
    if (!p || !mk || !md || !yr) return;
    var q = ["save=1", "make=" + encodeURIComponent(mk), "model=" + encodeURIComponent(md), "year=" + yr, "cc=" + (cc || 0), "fuel=" + encodeURIComponent((sess && sess.info && sess.info.fuel) || fuelWord(c.fuel || ($("fFuel") || {}).value))];
    /* No variant in the key: the next owner's lookup is by make, model, year, engine size and fuel, so that is what they can find. */
    var n = 0, typedBhp = src.bhp === "you";
    Object.keys(vals).forEach(function (f) { if (src[f] === "you") { q.push(f + "=" + vals[f]); n++; } });
    /* The engine this owner picked from "Which engine?" is shared as its power, once per car, so later owners of the same engine are matched. */
    var pb = sess && sess.pickBhp;
    if (!typedBhp && pb && c.pickShared !== pb) { q.push("bhp=" + pb); n++; c.pickShared = pb; }
    if (!n) return;
    try { fetch(p + "/spec?" + q.join("&"), { keepalive: true }).catch(function () {}); } catch (e) {}
  }

  /* ---- Populate details ---- */
  function getJson(url) { return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function getInfo(plate) {
    var c = curCar, cur = c && String(c.plate || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === plate ? { make: c.make, model: c.model, year: +c.year || 0, cc: +c.engine || 0, fuel: c.fuel, firstUsed: c.firstUsedDate || "" } : null;
    if (cur && cur.make && cur.model && cur.year && cur.cc) return Promise.resolve(cur);
    var dvla = function () { // backup source: the DVLA record (no model name)
      if (!window.d3Ves) return null;
      return window.d3Ves(plate).then(function (v) {
        if (!v || !v.make) return null;
        var typed = String(($("fName") || {}).value || "").trim(), mk = window.d3VesInfo(v, plate).make, md = "";
        if (typed && typed.toUpperCase().indexOf(mk.toUpperCase() + " ") === 0) md = typed.slice(mk.length + 1).trim();
        return { make: mk, model: md, year: +v.yearOfManufacture || 0, cc: +v.engineCapacity || 0, fuel: v.fuelType || "", firstUsed: "", src: "dvla" };
      });
    };
    if (!window.fetchMotVehicle) return Promise.resolve(dvla());
    return window.fetchMotVehicle(plate).then(function (i) {
      if (!i || !i.ok || !i.make) return dvla();
      return { make: i.make, model: i.model || "", year: i.year || 0, cc: i.engine || 0, fuel: i.fuel || "", firstUsed: String((i.raw && (i.raw.firstUsedDate || i.raw.registrationDate)) || "").slice(0, 10) };
    }, dvla);
  }
  function loadMpg() {
    if (window.MpgLookup) return Promise.resolve();
    return new Promise(function (ok) { var s = document.createElement("script"); s.src = "./mpg-lookup.js?v=1"; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
  }
  function flat(community) { var o = {}; Object.keys(community || {}).forEach(function (f) { if (community[f] && community[f].v) o[f] = community[f].v; }); return o; }
  function apply(parts) {
    var you = {}; Object.keys(IDS).forEach(function (f) { var inp = $(IDS[f]); var n = inp ? parseFloat(inp.value) : 0; if (n > 0 && inp.dataset.auto !== "1") you[f] = n; });
    var m = F.merge({ you: you, official: parts.official, shared: parts.shared, db: parts.db });
    var got = 0, blank = [];
    Object.keys(IDS).forEach(function (f) {
      var inp = $(IDS[f]);
      if (m.src[f] === "you") { got++; return; }
      if (m.values[f]) { setVal(f, m.values[f], m.src[f]); got++; }
      else if (inp && inp.value) got++; // an earlier fill stays until something better turns up
      else blank.push(NOUN[f]);
    });
    return { got: got, blank: blank };
  }
  function chips(options) {
    var pk = $("specPick"); if (!pk) return;
    if (!options || !options.length) { pk.hidden = true; pk.innerHTML = ""; return; }
    pk.innerHTML = "<p class='fHint'>Which engine?</p>" + options.map(function (o, i) { return "<button type='button' class='specChip' data-i='" + i + "'>" + String(o.label).replace(/[<>&]/g, "") + "</button>"; }).join("");
    pk.hidden = false;
    Array.prototype.forEach.call(pk.querySelectorAll(".specChip"), function (b) {
      b.addEventListener("click", function () {
        var o = options[+b.getAttribute("data-i")], u = F.useOption(o);
        sess.variant = u.variant; sess.pickBhp = o.bhp; sess.parts.db = Object.assign({}, sess.db, u.fields); sess.parts.official = sess.parts.official.mpg ? { mpg: sess.parts.official.mpg } : {};
        done(apply(sess.parts), true);
      });
    });
  }
  function done(r, picked, needEngine) {
    var t = "Filled " + r.got + " of 7.";
    if (needEngine) t += " Pick your engine below for the rest.";
    else { if (r.blank.length) t += " Blank: " + r.blank.join(", ") + "."; t += " Check and edit."; }
    msg(t);
    if (window.D3CarProfile) D3CarProfile.refresh();
    if (picked) { var pk = $("specPick"); if (pk) { pk.hidden = true; pk.innerHTML = ""; } }
  }
  /* Runs by itself after the plate lookup on Add car (auto), or from the small "Refresh details" link. */
  var running = null;
  function run(opts) {
    var auto = !!(opts && opts.auto);
    var plate = plateKey(), btn = $("btnPopulate");
    if (!plate) { if (!auto) msg("Enter the plate first."); return; }
    if (!proxy()) { if (!auto) msg("Can't look that up right now."); return; }
    if (running === plate) return;
    running = plate;
    if (btn) { btn.disabled = true; btn.textContent = "Filling in details\u2026"; }
    msg("");
    getInfo(plate).then(function (info) {
      if (!info) { msg(auto ? "" : "Couldn't find that plate. Check it and try again."); throw 0; }
      var nm = $("fName"), fu = $("fFuel"), fw = fuelWord(String(info.fuel || "").toLowerCase().replace(/^.*(diesel|petrol|hybrid|electric).*$/, "$1"));
      if (nm && !nm.value.trim()) nm.value = [info.make, info.model].filter(Boolean).join(" ");
      if (fu && fu.querySelector('option[value="' + fw + '"]')) fu.value = fw;
      var q = ["make=" + encodeURIComponent(info.make), "model=" + encodeURIComponent(info.model), "year=" + (info.year || 0), "cc=" + (info.cc || 0), "fuel=" + encodeURIComponent(info.fuel || ""), "plate=" + plate];
      return Promise.all([getJson("./data/spec/" + F.slug(info.make) + ".json?v=2"), getJson(proxy() + "/spec?" + q.join("&")), getJson(proxy() + "/ves?plate=" + plate)]).then(function (a) {
        var rows = (a[0] && a[0].rows) || [], w = a[1] || {}, dv = w.dvla || {}, ves = a[2] || {};
        var co2 = dv.co2 || ves.co2Emissions || 0, fuel = info.fuel || dv.fuel || ves.fuelType || "";
        /* First registration: the full date from the MOT record, else the month DVLA gives (day unknown). */
        var fReg = info.firstUsed || "", fApprox = false, mm = /^(\d{4})-(\d\d)/.exec(String(ves.monthOfFirstRegistration || ""));
        if (!fReg && mm) { fReg = mm[1] + "-" + mm[2] + "-01"; fApprox = true; }
        var ch = F.choose(F.candidates(rows, { make: info.make, model: info.model, year: info.year || dv.year, cc: info.cc || dv.cc, fuel: fuel, co2: co2, bhp: w.rdw && w.rdw.bhp }), info.year, co2, fuel);
        var idn = F.identify({ make: info.make, model: info.model, year: info.year || dv.year, cc: info.cc || dv.cc, fuel: fuel, co2: co2, bhp: w.rdw && w.rdw.bhp }, ch);
        var official = F.officialFrom(w.rdw, ch.fields, ch.exact);
        if (!ch.exact && official.bhp && ch.options.length) { // official power tells us which engine row is yours
          var near = ch.options.slice().sort(function (a, b) { return Math.abs(a.bhp - official.bhp) - Math.abs(b.bhp - official.bhp); })[0];
          if (Math.abs(near.bhp - official.bhp) <= official.bhp * 0.08) { var u = F.useOption(near); ch = { fields: Object.assign({}, ch.fields, u.fields), variant: u.variant, options: [], exact: true, n: 1 }; }
        }
        /* Owners' shared power can pick the engine too (only when 2+ agree and it matches a choice). Shared figures never override a clear database figure. */
        var gs = F.gateShared(w.community, ch);
        if (!ch.exact && !official.bhp && gs.pick) { var u2 = F.useOption(gs.pick); ch = { fields: Object.assign({}, ch.fields, u2.fields), variant: u2.variant, options: [], exact: true, n: 1, rows: ch.rows }; }
        var sharedOk = F.gateShared(w.community, ch).shared;
        return (!co2 ? Promise.resolve() : loadMpg()).then(function () {
          if (co2) { var mm = F.mpgFromCo2(co2, fuel); if (mm) official.mpg = mm; } // this car's own CO2 beats a typical figure for the model
          sess = { info: info, co2: co2, firstUsed: fReg, firstApprox: fApprox, fix: null, variant: ch.variant, db: ch.fields, parts: { official: official, shared: sharedOk, db: ch.fields } };
          var r = apply(sess.parts), g = $("gSpecs"); if (g) g.open = true;
          var opts = official.bhp ? [] : ch.options;
          if (info.src === "dvla" && !info.model) msg("");
          done(r, false, opts.length > 0);
          chips(opts);
          if (idn && idn.confident) {
            sess.fix = { from: idn.from, to: idn.model };
            var named = setNameIfPlain(info, idn.from, idn.model); modelPick(null, info);
            msg(($("specMsg") || {}).textContent + " Model: " + idn.model + (named ? "" : " (your name stays as you typed it)") + ".");
          } else modelPick(idn, info);
          if (info.src === "dvla" && !info.model) msg(($("specMsg") || {}).textContent + " Add the model to Car name, then tap Refresh details.");
        });
      });
    }).catch(function () { if (!auto && !($("specMsg") || {}).textContent) msg("Couldn't fill that in. Try again."); })
      .then(function () { running = null; if (btn) { btn.disabled = false; btn.textContent = "Refresh details"; } });
  }
  var b = $("btnPopulate"); if (b) b.addEventListener("click", function () { run(); });
  wire();
  window.D3CarFillUI = { onOpen: onOpen, onSave: onSave, run: run };
})();
