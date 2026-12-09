/* Car profile card (home.html, Add car / Edit car sheet).
   Shows the DVLA / DVSA details for the plate (make, model, colour, year, fuel, engine, CO2, tax and MOT) and the Populate details
   figures (power, torque, 0-60, top speed, weight, tank, mpg) as a clean card, instead of a wall of filled-in boxes.
   The form fields (fName, fFuel, fMpg, fTank, fBhp ...) are still the source of truth and are still what Save reads, so
   gt.garage and every other storage key are unchanged. "Edit" simply reveals those fields. Nothing here is stored. */
(function () {
  "use strict";
  var card = document.getElementById("carProfile");
  if (!card) return;
  var panel = card.closest(".panel");
  function $(id) { return document.getElementById(id); }
  function val(id) { var e = $(id); return e ? String(e.value || "").trim() : ""; }
  function num(id) { var n = parseFloat(val(id)); return n > 0 ? n : 0; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function plateKey() { return val("fPlate").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function proxy() { return (window.MOT_PROXY || "").replace(/\/+$/, ""); }

  var P = null;          // {plate, make, model, year, fuel, engine, colour, co2, euro, taxStatus, taxDue, motStatus, motExp}
  var editing = false;
  var dvla = {};         // plate -> promise

  var COLOURS = { BLACK: "#16171a", WHITE: "#f1f1f1", SILVER: "#c4c7cc", GREY: "#7d8187", GRAY: "#7d8187", BLUE: "#2f6fd6", RED: "#d33a3a", GREEN: "#2f9b58", YELLOW: "#f0d23c", ORANGE: "#f08a2c", BROWN: "#7a5230", BEIGE: "#d8c7a3", PURPLE: "#7b4bc0", PINK: "#ea7aa8", GOLD: "#c9a227", BRONZE: "#a8703a", TURQUOISE: "#2cc0c0", MAROON: "#7b1f2b", CREAM: "#efe4c8" };
  var KEEP = { BMW: 1, MG: 1, VW: 1, GTI: 1, GTD: 1, GTE: 1, TDI: 1, CDI: 1, TSI: 1, TFSI: 1, GT: 1, ST: 1, RS: 1, SUV: 1, DS: 1, SEAT: 0, KIA: 0 };

  function title(s) {
    s = String(s || "").trim(); if (!s) return "";
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().split(/\s+/).map(function (w) {
      var u = w.toUpperCase();
      if (KEEP[u] || /\d/.test(w) || w.length <= 2) return u;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }
  function fuelWord(f) {
    f = String(f || "").toLowerCase();
    if (/diesel/.test(f)) return "Diesel"; if (/electric|bev/.test(f)) return "Electric"; if (/hybrid|phev/.test(f)) return "Hybrid"; if (/petrol|gasoline/.test(f)) return "Petrol";
    return f ? f.charAt(0).toUpperCase() + f.slice(1) : "";
  }
  function plateText(k) { return /^[A-Z]{2}\d{2}[A-Z]{3}$/.test(k) ? k.slice(0, 4) + " " + k.slice(4) : k; }
  function litres(cc) { return cc ? (Math.round(cc / 100) / 10).toFixed(1) + "L" : ""; }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dmy(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? (+m[3]) + " " + MON[+m[2] - 1] + " " + m[1] : ""; }
  function daysTo(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); if (!m) return null; var d = new Date(+m[1], +m[2] - 1, +m[3]), t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 864e5); }

  /* ---- status pills (tax / MOT) ---- */
  function pill(kind, what, tone, sub) {
    return "<span class='cpPill " + tone + "'><i aria-hidden='true'></i><b>" + esc(what) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>";
  }
  function taxPill() {
    var st = String((P && P.taxStatus) || ""), due = val("fTax") || (P && P.taxDue) || "", sorn = $("taxSorn") && !$("taxSorn").hidden;
    if (sorn || /sorn/i.test(st)) return pill("tax", "SORN", "warn", "off the road");
    var d = daysTo(due);
    if (/untaxed|not taxed/i.test(st) && !(d != null && d >= 0)) return pill("tax", "Untaxed", "bad", "no tax");
    if (d == null) return st ? pill("tax", /^taxed$/i.test(st) ? "Taxed" : st, /^taxed$/i.test(st) ? "ok" : "warn", "") : pill("tax", "Tax", "dim", "not checked");
    if (d < 0) return pill("tax", "Tax expired", "bad", dmy(due));
    return pill("tax", "Taxed", d <= 30 ? "warn" : "ok", "until " + dmy(due));
  }
  function motPill() {
    var st = String((P && P.motStatus) || ""), exp = val("fMot") || (P && P.motExp) || "", d = daysTo(exp);
    if (d == null) return st && /not valid/i.test(st) ? pill("mot", "No MOT", "bad", "none valid") : pill("mot", "MOT", "dim", "none on record");
    if (d < 0) return pill("mot", "MOT expired", "bad", dmy(exp));
    return pill("mot", "MOT valid", d <= 30 ? "warn" : "ok", "until " + dmy(exp));
  }

  /* ---- spec tiles ---- */
  function scale(v, lo, hi) { return Math.max(0, Math.min(1, (v - lo) / (hi - lo))); }
  function tile(label, v, unit, bar) {
    var has = v > 0, shown = has ? (v >= 100 || v % 1 === 0 ? String(Math.round(v * 10) / 10).replace(/\.0$/, "") : v.toFixed(1)) : "\u2014";
    return "<div class='cpTile" + (has ? "" : " empty") + "'><span class='cpL'>" + label + "</span><b class='cpV'>" + shown + (has && unit ? "<small>" + unit + "</small>" : "") + "</b>" +
      (bar == null ? "" : "<i class='cpBar' aria-hidden='true'><u style='width:" + Math.round((has ? bar : 0) * 100) + "%'></u></i>") + "</div>";
  }
  function specs() {
    var bhp = num("fBhp"), tq = num("fTq"), s060 = num("fS060"), mph = num("fMph"), kg = num("fKg"), tank = num("fTank"), mpg = num("fMpg");
    var perf = tile("Power", bhp, "bhp", scale(bhp, 40, 450)) + tile("Torque", tq, "lb-ft", scale(tq, 50, 500)) +
      tile("0\u201360 mph", s060, "s", s060 ? 1 - scale(s060, 3.5, 14) : 0) + tile("Top speed", mph, "mph", scale(mph, 80, 190));
    var more = tile("Weight", kg, "kg") + tile("Tank", tank, "L") + tile("MPG", mpg, "");
    return { html: "<div class='cpStats'>" + perf + "</div><div class='cpStats cpStats3'>" + more + "</div>", any: !!(bhp || tq || s060 || mph || kg || tank || mpg) };
  }

  /* ---- DVLA grid ---- */
  function kv(label, v, extra) { return "<div class='cpKv" + (v ? "" : " empty") + "'><span class='cpL'>" + label + "</span><b>" + (extra || "") + (v ? esc(v) : "\u2014") + "</b></div>"; }
  function dvlaGrid() {
    var colour = P && P.colour ? title(P.colour) : "", hex = COLOURS[String((P && P.colour) || "").toUpperCase()];
    var dot = colour ? "<i class='cpDot' style='background:" + (hex || "#555") + "'></i>" : "";
    var cc = P && P.engine ? P.engine : 0;
    return "<div class='cpGrid'>" + kv("Make", title(P.make)) + kv("Model", title(P.model)) + kv("Colour", colour, dot) + kv("Year", P.year ? String(P.year) : "") +
      kv("Fuel", fuelWord(P.fuel || val("fFuel"))) + kv("Engine", cc ? cc.toLocaleString("en-GB") + " cc" : "") + (P.co2 ? kv("CO\u2082", P.co2 + " g/km") : "") + (P.euro ? kv("Euro", String(P.euro).replace(/^euro\s*/i, "")) : "") + "</div>";
  }

  // The card frame (title row + Edit button) is built once; render() only refreshes the parts inside it, so a field losing focus
  // (change event) can never swap the Edit button out from under a tap.
  var built = false;
  function build() {
    card.innerHTML =
      "<div class='cpTop'><div class='cpTitle'><h3 id='cpName'></h3><p id='cpSub'></p></div>" +
      "<button type='button' class='cpEdit' id='cpEdit' aria-expanded='false' aria-controls='cpFields'>Edit</button></div>" +
      "<div class='cpPills' id='cpPills'></div><div id='cpGrid'></div><h4 class='cpH'>Performance</h4><div id='cpStats'></div><p class='cpNote' id='cpNote'></p>";
    $("cpEdit").addEventListener("click", function () { setEditing(!editing); });
    built = true;
  }
  function render() {
    if (!P) { card.hidden = true; return; }
    if (!built) build();
    var nm = val("fName") || title([P.make, P.model].filter(Boolean).join(" ")) || "Your car";
    var sub = [P.year, P.colour ? title(P.colour) : "", [litres(P.engine), fuelWord(P.fuel || val("fFuel"))].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
    var sp = specs();
    $("cpName").textContent = title(nm);
    $("cpSub").textContent = sub; $("cpSub").hidden = !sub;
    $("cpPills").innerHTML = taxPill() + motPill();
    $("cpGrid").innerHTML = dvlaGrid();
    $("cpStats").innerHTML = sp.html;
    $("cpNote").textContent = sp.any ? "Figures from official and shared data. Tap Edit to correct them." : "Tap Populate details to fill these in.";
    var b = $("cpEdit"); b.textContent = editing ? "Done" : "Edit"; b.setAttribute("aria-expanded", String(editing));
    card.hidden = false;
  }
  function setOn(on) { if (panel) panel.classList.toggle("cpOn", !!on); if (!on) { editing = false; if (panel) panel.classList.remove("cpEditing"); card.hidden = true; } }
  function setEditing(on) {
    editing = !!on;
    if (panel) panel.classList.toggle("cpEditing", editing);
    render();
    if (editing) { try { var f = $("cpFields"); if (f && f.scrollIntoView) f.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {} }
  }
  function refresh() { if (P && panel && panel.classList.contains("cpOn")) render(); }

  /* ---- DVLA + DVSA extras (colour, CO2, tax/MOT status). One cheap lookup per plate, cached. ---- */
  function getJson(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function loadDvla(plate) {
    if (dvla[plate]) return dvla[plate];
    var mot = window.fetchMotVehicle ? window.fetchMotVehicle(plate).catch(function () { return null; }) : Promise.resolve(null);
    var ves = proxy() ? getJson(proxy() + "/ves?plate=" + encodeURIComponent(plate)) : Promise.resolve(null);
    dvla[plate] = Promise.all([mot, ves]).then(function (a) { return { mot: a[0], ves: a[1] }; });
    return dvla[plate];
  }
  function enrich(plate) {
    loadDvla(plate).then(function (d) {
      if (!P || P.plate !== plate) return;
      var raw = (d.mot && d.mot.raw) || {}, v = d.ves || {};
      P.colour = P.colour || raw.primaryColour || raw.colour || v.colour || "";
      P.co2 = P.co2 || v.co2Emissions || 0;
      P.euro = P.euro || (v.euroStatus || "");
      P.taxStatus = v.taxStatus || P.taxStatus || ""; P.taxDue = v.taxDueDate || P.taxDue || "";
      P.motStatus = v.motStatus || P.motStatus || ""; P.motExp = v.motExpiryDate || P.motExp || "";
      if (!P.year) P.year = v.yearOfManufacture || (d.mot && d.mot.year) || 0;
      if (!P.engine) P.engine = v.engineCapacity || (d.mot && d.mot.engine) || 0;
      if (!P.fuel) P.fuel = v.fuelType || (d.mot && d.mot.fuel) || "";
      if (!P.make) P.make = v.make || (d.mot && d.mot.make) || "";
      refresh();
    });
  }

  /* ---- hooks (called from home-app.js / car-fill-ui.js) ---- */
  function onOpen(c, mode) {
    editing = false; if (panel) panel.classList.remove("cpEditing");
    if (mode === "add" || !c || !c.plate) { P = null; setOn(false); return; }
    var k = String(c.plate).toUpperCase().replace(/[^A-Z0-9]/g, "");
    P = { plate: k, make: c.make || "", model: c.model || "", year: +c.year || 0, fuel: c.fuel || "", engine: +c.engine || 0, co2: +c.co2 || 0, colour: "", euro: "", taxStatus: "", taxDue: "", motStatus: "", motExp: "" };
    if (!P.make && !P.model && !(c.nick || c.name)) { P = null; setOn(false); return; }
    setOn(true); render(); enrich(k);
  }
  function onFound(info) {
    if (!info || !info.name) { P = null; setOn(false); return; }
    var k = info.plate || plateKey();
    P = { plate: k, make: info.make || "", model: info.model || "", year: +info.year || 0, fuel: info.fuel || "", engine: +info.engine || 0, co2: 0, colour: "", euro: "", taxStatus: "", taxDue: "", motStatus: "", motExp: info.mot || "" };
    setOn(true); render(); enrich(k);
  }

  // The plate being typed no longer matches the card: back to the plain form until the next search.
  var pl = $("fPlate");
  if (pl) pl.addEventListener("input", function () { if (P && plateKey() !== P.plate) { P = null; setOn(false); } });
  // Any edit in the form (name, fuel, figures, dates) updates the card straight away.
  if (panel) { panel.addEventListener("input", refresh); panel.addEventListener("change", refresh); }

  window.D3CarProfile = { onOpen: onOpen, onFound: onFound, refresh: refresh };
})();
