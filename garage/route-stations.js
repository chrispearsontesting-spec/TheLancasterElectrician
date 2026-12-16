/* Route costs: "Along your route" card - fuel stations and rapid chargers (EXAMPLE data in data/stations-example.js).
   Petrol/diesel: fuel stations. Electric: rapid chargers (50 kW+). Hybrid / plug-in hybrid: both, plus a "Charge up" / "Fuel up" cost-per-mile line.
   New UI (default): all matching stations, cheapest first, with two sliders (How far into your journey, Max detour),
   remembered in gt.routeStationsFilter = {"into":0-100 (% of route),"detour":miles}.
   Old tabs UI (3 nearest / 3 cheapest): gt.routeStationsUi = "tabs" or ?routeStationsUi=tabs.
   Hide: localStorage gt.routeStations = "off", or ?routeStations=off. */
(function () {
  "use strict";
  function qp(k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function off() { return qp("routeStations") === "off" || ls("gt.routeStations") === "off"; }
  var D = window.T3StationsData;
  if (off() || !D) return;
  var TABS = qp("routeStationsUi") === "tabs" || ls("gt.routeStationsUi") === "tabs";
  var S = { mode: "near", kind: null, conn: null };
  var LITRE_PER_GALLON = 4.54609;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function car() { var V = window.D3FuelValue; return (V && V.curCar && V.curCar()) || window.car || {}; }

  function kind() {
    var f = String(car().fuel || "").toLowerCase();
    if (/hybrid|phev|plug/.test(f)) return "both";
    if (/electric|\bev\b/.test(f)) return "ev";
    return "fuel";
  }
  function isPhev() { return /plug|phev/i.test(String(car().fuel || "")); }
  function grade() {
    var f = String(car().fuel || "").toLowerCase(), pref = "";
    try { pref = String(localStorage.getItem("gt.fuelPref") || ""); if (pref.charAt(0) === "{") pref = JSON.parse(pref).grade || ""; } catch (e) {}
    pref = pref.toLowerCase();
    var diesel = /diesel/.test(f);
    if (diesel && (pref === "b7" || pref === "sdv")) return pref;
    if (!diesel && (pref === "e10" || pref === "e5")) return pref;
    return diesel ? "b7" : "e10";
  }
  var GLABEL = { e10: "Unleaded", e5: "Super unleaded", b7: "Diesel", sdv: "Premium diesel" };
  function avg(g) {
    var P = window.PRICE || {}, alias = { e10: "petrol", b7: "diesel" };
    var v = +P[g] || (alias[g] && +P[alias[g]]) || 0;
    return v > 0 ? v : +(D.avg && D.avg[g]) || 0;
  }
  function tank() { var V = window.D3FuelValue, c = car(); if (V && V.tankOf) { var n = V.tankOf(c); if (n) return n; } var t = +(c.tank || c.tankL || 0); return t >= 10 ? t : 0; }
  function connector() { var c = car(); return String(c.connector || c.plug || c.chargeConnector || "").trim(); }
  function normConn(s) { s = String(s).toLowerCase(); if (/ccs|combo/.test(s)) return "ccs"; if (/chademo/.test(s)) return "chademo"; if (/type ?2|mennekes/.test(s)) return "type 2"; return s; }

  function tripShown() {
    var res = $("result");
    return !!(res && !res.classList.contains("hide") && ($("rOne") || {}).textContent !== "-");
  }
  function routeMiles() { var t = window.lastTrip; return t ? +(t.oneMiles || t.miles) || 0 : 0; }
  function navUrl(p) {
    var ll = (+p.lat).toFixed(6) + "," + (+p.lng).toFixed(6);
    var android = /android/i.test(navigator.userAgent) || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    return android ? "google.navigation:q=" + ll : "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(ll) + "&travelmode=driving";
  }
  function offTxt(p) { return (+p.off < 0.15 ? "On route" : (+p.off).toFixed(1) + " mi off route") + " \u00b7 " + Math.round(p.along * 100) + "% of the way"; }

  /* ---- slider settings (new UI) ---- */
  var FKEY = "gt.routeStationsFilter";
  function filt() {
    var f = {}; try { f = JSON.parse(ls(FKEY) || "{}") || {}; } catch (e) {}
    var into = +f.into, det = +f.detour;
    return { into: into >= 5 && into <= 100 ? into : 100, detour: det >= 0.5 && det <= 10 ? det : 2 };
  }
  function saveFilt(f) { try { localStorage.setItem(FKEY, JSON.stringify({ into: f.into, detour: f.detour })); } catch (e) {} }
  function within(list) {
    var f = filt();
    return list.filter(function (x) { return (+x.along) * 100 <= f.into + 0.01 && +x.off <= f.detour + 0.001; });
  }
  function mi(n) { return (Math.round(n * 10) / 10).toString().replace(/\.0$/, ""); }
  function intoText(f) { var m = routeMiles(); return m > 0 ? "First " + mi(m * f.into / 100) + " of " + mi(m) + " miles" : "First " + Math.round(f.into) + "% of the route"; }
  function detText(f) { return "Up to " + mi(f.detour) + (f.detour === 1 ? " mile" : " miles") + " off route"; }
  function sliders() {
    var f = filt(), m = routeMiles();
    return "<div class='cf-rad rsSlide'><p class='rsLab'>How far into your journey</p><p class='cf-rad-t' id='rsIntoT'>" + esc(intoText(f)) + "</p>" +
      "<input type='range' id='rsInto' min='5' max='100' step='5' value='" + f.into + "' aria-label='How far into your journey' aria-valuetext='" + esc(intoText(f)) + "'>" +
      "<div class='cf-rad-e' aria-hidden='true'><span>Start</span><span>" + (m > 0 ? mi(m) + " miles" : "End") + "</span></div></div>" +
      "<div class='cf-rad rsSlide'><p class='rsLab'>Max detour</p><p class='cf-rad-t' id='rsDetT'>" + esc(detText(f)) + "</p>" +
      "<input type='range' id='rsDet' min='0.5' max='10' step='0.5' value='" + f.detour + "' aria-label='Max detour in miles' aria-valuetext='" + esc(detText(f)) + "'>" +
      "<div class='cf-rad-e' aria-hidden='true'><span>0.5 miles</span><span>10 miles</span></div></div>";
  }

  function css() {
    if ($("rsCss")) return;
    var s = document.createElement("style"); s.id = "rsCss";
    s.textContent =
      "#rsCard{background:#141416;border:1px solid #2a2a2e;border-radius:18px;padding:14px;margin:0 0 12px}#rsCard.hide{display:none}" +
      "#rsCard .rsh{display:flex;align-items:center;gap:8px;margin:0 0 10px}#rsCard .rsh b{font-size:16px}" +
      "#rsCard .rsex{margin-left:auto;font-size:11px;color:#f3c98b;border:1px solid rgba(243,201,139,.4);border-radius:999px;padding:2px 8px}" +
      "#rsCard .rsk{margin:12px 0 6px;font-size:12px;color:#9aa3b0;text-transform:uppercase;letter-spacing:.06em}" +
      "#rsCard .rst{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 8px}" +
      "#rsCard .rst button,#rsCard .rsc{border:1px solid rgba(255,255,255,.12);background:#171a20;color:#f3efe6;border-radius:12px;padding:10px 8px;font:inherit;font-weight:700;font-size:14px}" +
      "#rsCard .rst button.on,#rsCard .rsc.on{border-color:var(--accent);background:rgba(var(--accent-rgb),.08)}" +
      "#rsCard .rsc{display:inline-block;margin:0 0 8px;padding:7px 12px;font-size:13px}" +
      "#rsCard .rsr{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid rgba(255,255,255,.1)}" +
      "#rsCard .rsi{flex:1;min-width:0}#rsCard .rsn{display:block;font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      "#rsCard .rsm{display:block;font-size:12px;color:#9aa3b0;margin-top:2px}" +
      "#rsCard .rsp{text-align:right;white-space:nowrap}#rsCard .rsp b{display:block;font-size:17px}#rsCard .rsp small{font-size:11px;color:#9aa3b0}" +
      "#rsCard .rsr.best .rsp b{color:var(--accent)}" +
      "#rsCard .rsb{display:inline-block;font-size:10px;font-weight:800;color:var(--accent);border:1px solid var(--accent);border-radius:999px;padding:0 6px;margin-right:6px;vertical-align:1px}" +
      "#rsCard .rss{display:block;font-size:11px;color:#8fd19e;margin-top:2px}" +
      "#rsCard .rsgo{flex:none;padding:8px 12px;font-size:13px}" +
      "#rsCard .rsf{margin:10px 0 0;font-size:11px;color:#8a8a8e}" +
      "#rsCard .rsnone{margin:6px 0 0;font-size:13px;color:#9aa3b0}" +
      /* sliders: same look as the Cheapest fuel "Within X miles" slider (fuel.js .cf-rad) */
      "#rsCard .cf-rad{margin:12px 0 2px}" +
      "#rsCard .rsLab{margin:0;font-size:12px;color:#9aa3b0;text-transform:uppercase;letter-spacing:.06em}" +
      "#rsCard .cf-rad-t{margin:0 0 2px;font-size:19px;font-weight:650;letter-spacing:-.02em;color:#f2f2f2}" +
      "#rsCard .cf-rad input[type=range]{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;padding:0;background:transparent;cursor:pointer;--p:8%}" +
      "#rsCard .cf-rad input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:999px;background:linear-gradient(90deg,var(--accent) 0 var(--p),#2a2a2e var(--p) 100%)}" +
      "#rsCard .cf-rad input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-11px;border-radius:50%;background:var(--accent);border:3px solid #0b0c0e;box-shadow:0 0 0 1px var(--accent),0 2px 8px rgba(0,0,0,.5)}" +
      "#rsCard .cf-rad input[type=range]::-moz-range-track{height:6px;border-radius:999px;background:#2a2a2e}" +
      "#rsCard .cf-rad input[type=range]::-moz-range-progress{height:6px;border-radius:999px;background:var(--accent)}" +
      "#rsCard .cf-rad input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:var(--accent);border:3px solid #0b0c0e;box-shadow:0 0 0 1px var(--accent)}" +
      "#rsCard .cf-rad input[type=range]:focus-visible{outline:none}" +
      "#rsCard .cf-rad input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 1px var(--accent),0 0 0 5px rgba(var(--accent-rgb),.35)}" +
      "#rsCard .cf-rad-e{display:flex;justify-content:space-between;margin-top:-6px;font-size:12px;font-weight:600;color:#8a8a8e}" +
      "#rsCard .rsSug{margin:0 0 4px;padding:10px 12px;border-radius:12px;background:#171a20;border:1px solid rgba(255,255,255,.1)}" +
      "#rsCard .rsSug b{display:block;font-size:15px}#rsCard .rsSug span{display:block;font-size:13px;color:#c7c7cc;margin-top:2px}" +
      "#rsCard .rsSug small{display:block;font-size:11px;color:#8a8a8e;margin-top:3px}";
    document.head.appendChild(s);
  }
  function ensureCard() {
    if ($("rsCard")) return $("rsCard");
    var anchor = $("fsCard") || $("result"); if (!anchor || !anchor.parentNode) return null;
    css();
    var c = document.createElement("div"); c.id = "rsCard"; c.className = "hide";
    anchor.parentNode.insertBefore(c, anchor.nextSibling);
    c.addEventListener("click", function (e) {
      var b = e.target.closest("[data-rsmode]"); if (b) { S.mode = b.getAttribute("data-rsmode"); paint(); return; }
      var k = e.target.closest("[data-rsconn]"); if (k) { S.conn = S.conn ? "" : k.getAttribute("data-rsconn"); paint(); }
    });
    c.addEventListener("input", function (e) {
      var t = e.target; if (!t || (t.id !== "rsInto" && t.id !== "rsDet")) return;
      var f = filt();
      if (t.id === "rsInto") f.into = +t.value; else f.detour = +t.value;
      saveFilt(f); paint(true);
    });
    return c;
  }
  function fillTracks(c) {
    [].forEach.call(c.querySelectorAll("input[type=range]"), function (r) {
      var p = (+r.value - +r.min) / (+r.max - +r.min) * 100; r.style.setProperty("--p", p + "%");
    });
  }

  /* ---- rows ---- */
  function fuelList() {
    var g = grade();
    return (D.fuel || []).filter(function (s) { return s.prices && +s.prices[g] > 0; });
  }
  function chargerList() {
    var list = (D.chargers || []).filter(function (c) { return +c.kw >= 50; });
    var conn = connector(), chip = "";
    if (conn) {
      if (S.conn === null) S.conn = conn;
      chip = "<button type='button' class='rsc" + (S.conn ? " on" : "") + "' data-rsconn='" + esc(conn) + "'>" + (S.conn ? "\u2713 " : "") + "Fits my " + esc(conn) + "</button>";
      if (S.conn) list = list.filter(function (c) { return (c.connectors || []).some(function (x) { return normConn(x) === normConn(conn); }); });
    }
    return { list: list, chip: chip };
  }
  function fuelRow(s, g, best, a, t) {
    var p = +s.prices[g], save = "";
    if (t && a > 0 && a > p) save = "<span class='rss'>Save \u00a3" + ((a - p) * t / 100).toFixed(2) + " on a " + t + " L tank vs UK avg</span>";
    return "<div class='rsr" + (best ? " best" : "") + "'><div class='rsi'><span class='rsn'>" + (s.name.toLowerCase().indexOf(String(s.brand).toLowerCase()) === 0 ? "" : esc(s.brand) + " \u00b7 ") + esc(s.name) + "</span>" +
      "<span class='rsm'>" + (best ? "<span class='rsb'>Cheapest</span> " : "") + esc(offTxt(s)) + "</span>" + save + "</div>" +
      "<div class='rsp'><b>" + p.toFixed(1) + "p</b><small>per litre</small></div>" +
      "<a class='rsgo btnNav' href='" + esc(navUrl(s)) + "'>Navigate</a></div>";
  }
  function chargerRow(c, best) {
    var pk = +c.priceKwh > 0;
    return "<div class='rsr" + (best ? " best" : "") + "'><div class='rsi'><span class='rsn'>" + (c.name.toLowerCase().indexOf(String(c.operator).toLowerCase().split(" ")[0]) === 0 ? "" : esc(c.operator) + " \u00b7 ") + esc(c.name) + "</span>" +
      "<span class='rsm'>" + (best ? "<span class='rsb'>Cheapest</span> " : "") + esc((c.connectors || []).join(", ")) + " \u00b7 " + esc(offTxt(c)) + "</span></div>" +
      "<div class='rsp'><b>" + (pk ? (+c.priceKwh).toFixed(0) + "p" : "\u2014") + "</b><small>" + (pk ? "per kWh" : "Price not listed") + "</small><small style='display:block'>" + (+c.kw) + " kW</small></div>" +
      "<a class='rsgo btnNav' href='" + esc(navUrl(c)) + "'>Navigate</a></div>";
  }
  function byFuelPrice(g) { return function (a, b) { return +a.prices[g] - +b.prices[g] || a.off - b.off; }; }
  function byKwh(a, b) { return ((+a.priceKwh > 0) ? a.priceKwh : 1e9) - ((+b.priceKwh > 0) ? b.priceKwh : 1e9) || a.off - b.off; }
  function tabs() {
    return "<div class='rst'><button type='button' data-rsmode='near' class='" + (S.mode !== "cheap" ? "on" : "") + "'>3 nearest</button>" +
      "<button type='button' data-rsmode='cheap' class='" + (S.mode === "cheap" ? "on" : "") + "'>3 cheapest</button></div>";
  }

  function fuelRows() {
    var g = grade(), list = fuelList(), price = function (s) { return +s.prices[g]; };
    var a = avg(g), t = tank();
    if (!TABS) {
      list = within(list);
      var rows = list.slice().sort(byFuelPrice(g));
      return "<p class='rsk'>Fuel stations \u00b7 " + esc(GLABEL[g]) + " \u00b7 cheapest first</p>" +
        (rows.length ? rows.map(function (s, i) { return fuelRow(s, g, i === 0, a, t); }).join("") : "<p class='rsnone'>No fuel stations within these limits.</p>");
    }
    var cheap = list.slice().sort(function (a, b) { return price(a) - price(b); })[0];
    var old = S.mode === "cheap" ? list.slice().sort(byFuelPrice(g)) : list.slice().sort(function (a, b) { return a.off - b.off || price(a) - price(b); });
    return "<p class='rsk'>Fuel stations \u00b7 " + esc(GLABEL[g]) + "</p>" + tabs() +
      old.slice(0, 3).map(function (s) { return fuelRow(s, g, cheap && s.id === cheap.id, a, t); }).join("");
  }
  function chargerRows() {
    var cl = chargerList(), list = cl.list;
    if (!TABS) {
      var rows = within(list).slice().sort(byKwh);
      var top = rows.length && +rows[0].priceKwh > 0;
      return "<p class='rsk'>Rapid chargers \u00b7 50 kW+ \u00b7 cheapest first</p>" + cl.chip +
        (rows.length ? rows.map(function (c, i) { return chargerRow(c, i === 0 && top); }).join("") : "<p class='rsnone'>No rapid chargers within these limits.</p>");
    }
    var priced = list.filter(function (c) { return +c.priceKwh > 0; });
    var cheap = priced.slice().sort(function (a, b) { return a.priceKwh - b.priceKwh; })[0];
    var old = S.mode === "cheap" ? list.slice().sort(byKwh) : list.slice().sort(function (a, b) { return a.off - b.off; });
    return "<p class='rsk'>Rapid chargers \u00b7 50 kW+</p>" + tabs() + cl.chip +
      (old.length ? old.slice(0, 3).map(function (c) { return chargerRow(c, cheap && c.id === cheap.id); }).join("") : "<p class='rsm'>No rapid chargers with that connector along this route.</p>");
  }

  /* ---- hybrids: charge up or fuel up? cost per mile ---- */
  function cmpSettings() { try { return JSON.parse(ls("gt.compareTypes.v1") || "{}") || {}; } catch (e) { return {}; } }
  function hybridMpg() {
    var c = car(), o = parseFloat(($("mpgOverride") || {}).value), cs = cmpSettings();
    if (o > 0) return { v: o, typical: false };
    if (+c.mpg > 0) return { v: +c.mpg, typical: false };
    if (+cs.phevMpg > 0 && +cs.phevMpg !== 38) return { v: +cs.phevMpg, typical: false };
    return { v: 45, typical: true };
  }
  function hybridMpk() {
    var c = car(), cs = cmpSettings(), v = +(c.miPerKwh || c.mpk || c.milesPerKwh);
    if (v > 0) return { v: v, typical: false };
    if (+cs.phevMpk > 0 && +cs.phevMpk !== 3) return { v: +cs.phevMpk, typical: false };
    return { v: 3, typical: true };
  }
  function suggestion() {
    var g = grade();
    var fs = within(fuelList()).slice().sort(byFuelPrice(g));
    var cs = within(chargerList().list).filter(function (c) { return +c.priceKwh > 0; }).slice().sort(byKwh);
    if (!fs.length || !cs.length) return "";
    var mpg = hybridMpg(), mpk = hybridMpk();
    // fuel: p/litre x litres per mile (UK mpg = miles per imperial gallon); electric: p/kWh / miles per kWh
    var fp = +fs[0].prices[g] * LITRE_PER_GALLON / mpg.v, ep = +cs[0].priceKwh / mpk.v;
    var diff = Math.abs(fp - ep), charge = ep < fp;
    var line = diff < 0.5 ? "Charging and fuel cost about the same per mile" : (charge ? "Charging" : "Fuel") + " is about " + (diff < 10 ? diff.toFixed(1).replace(/\.0$/, "") : Math.round(diff)) + "p a mile cheaper";
    var typ = []; if (mpg.typical) typ.push(mpg.v + " mpg"); if (mpk.typical) typ.push(mpk.v + " mi/kWh");
    var range = +(cmpSettings().phevRange) || 30;
    return "<div class='rsSug'><b>" + (diff < 0.5 ? "Charge or fuel up" : charge ? "Charge up" : "Fuel up") + "</b><span>" + esc(line) +
      (typ.length ? " (typical " + esc(typ.join(", ")) + ")" : "") + "</span>" +
      "<small>" + (isPhev() ? "Plug-in hybrids can only run about " + range + " miles on battery." : "Charging only helps if your hybrid can plug in.") + "</small></div>";
  }

  function paint(keepSliders) {
    var c = ensureCard(); if (!c) return;
    var fs = $("fsCard");
    if (fs && fs.parentNode === c.parentNode && c.previousSibling !== fs) fs.parentNode.insertBefore(c, fs.nextSibling);
    var show = tripShown();
    c.className = show ? "" : "hide";
    if (!show) return;
    var k = kind();
    var head = "<div class='rsh'><b>Along your route</b>" + (D.example ? "<span class='rsex'>Example prices</span>" : "") + "</div>";
    var sug = k === "both" ? suggestion() : "";
    var lists = (k !== "ev" ? fuelRows() : "") + (k !== "fuel" ? chargerRows() : "");
    var foot = "<p class='rsf'>" + (D.example ? "Example prices for now. " : "") +
      "Fuel prices from the government Fuel Finder scheme. Charger data from Open Charge Map." + "</p>";
    if (!TABS && keepSliders && $("rsLists")) {
      var sg = $("rsSugWrap"); if (sg && sg.innerHTML !== sug) sg.innerHTML = sug;
      if ($("rsLists").innerHTML !== lists) $("rsLists").innerHTML = lists;
      var f = filt();
      if ($("rsIntoT")) $("rsIntoT").textContent = intoText(f);
      if ($("rsDetT")) $("rsDetT").textContent = detText(f);
      fillTracks(c);
      return;
    }
    var html = head + (TABS ? "" : "<div id='rsSugWrap'>" + sug + "</div>" + sliders()) + (TABS ? sug : "") + "<div id='rsLists'>" + lists + "</div>" + foot;
    if (c.innerHTML !== html) { c.innerHTML = html; fillTracks(c); }
  }
  var later = function () { setTimeout(paint, 120); };
  document.addEventListener("click", later);
  document.addEventListener("change", later);
  window.addEventListener("load", function () { paint(); setTimeout(paint, 800); });
  var res = $("result");
  if (res && window.MutationObserver) new MutationObserver(later).observe(res, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
})();
