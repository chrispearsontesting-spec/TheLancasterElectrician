/* Route costs: "Along your route" card - 3 nearest / 3 cheapest fuel stations and rapid chargers (EXAMPLE data in data/stations-example.js).
   Petrol/diesel: fuel stations. Electric: rapid chargers (50 kW+). Hybrid / plug-in hybrid: both.
   Hide: localStorage gt.routeStations = "off", or ?routeStations=off. */
(function () {
  "use strict";
  function off() {
    try { if (new URLSearchParams(location.search).get("routeStations") === "off") return true; } catch (e) {}
    try { if (localStorage.getItem("gt.routeStations") === "off") return true; } catch (e) {}
    return false;
  }
  var D = window.T3StationsData;
  if (off() || !D) return;
  var S = { mode: "near", kind: null, conn: null };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function car() { var V = window.D3FuelValue; return (V && V.curCar && V.curCar()) || window.car || {}; }

  function kind() {
    var f = String(car().fuel || "").toLowerCase();
    if (/hybrid|phev|plug/.test(f)) return "both";
    if (/electric|\bev\b/.test(f)) return "ev";
    return "fuel";
  }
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
  function navUrl(p) {
    var ll = (+p.lat).toFixed(6) + "," + (+p.lng).toFixed(6);
    var android = /android/i.test(navigator.userAgent) || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    return android ? "google.navigation:q=" + ll : "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(ll) + "&travelmode=driving";
  }
  function offTxt(p) { return (+p.off < 0.15 ? "On route" : (+p.off).toFixed(1) + " mi off route") + " \u00b7 " + Math.round(p.along * 100) + "% of the way"; }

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
      "#rsCard .rsgo{flex:none;border-radius:999px;padding:8px 12px;font-size:13px;font-weight:700;background:#14532d;color:#fff;text-decoration:none}" +
      "#rsCard .rsf{margin:10px 0 0;font-size:11px;color:#8a8a8e}";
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
    return c;
  }

  function fuelRows() {
    var g = grade(), list = (D.fuel || []).filter(function (s) { return s.prices && +s.prices[g] > 0; });
    var price = function (s) { return +s.prices[g]; };
    var cheap = list.slice().sort(function (a, b) { return price(a) - price(b); })[0];
    var rows = S.mode === "cheap" ? list.slice().sort(function (a, b) { return price(a) - price(b) || a.off - b.off; })
      : list.slice().sort(function (a, b) { return a.off - b.off || price(a) - price(b); });
    var a = avg(g), t = tank();
    return "<p class='rsk'>Fuel stations \u00b7 " + esc(GLABEL[g]) + "</p>" +
      "<div class='rst'><button type='button' data-rsmode='near' class='" + (S.mode !== "cheap" ? "on" : "") + "'>3 nearest</button>" +
      "<button type='button' data-rsmode='cheap' class='" + (S.mode === "cheap" ? "on" : "") + "'>3 cheapest</button></div>" +
      rows.slice(0, 3).map(function (s) {
        var p = price(s), best = cheap && s.id === cheap.id, save = "";
        if (t && a > 0 && a > p) save = "<span class='rss'>Save \u00a3" + ((a - p) * t / 100).toFixed(2) + " on a " + t + " L tank vs UK avg</span>";
        return "<div class='rsr" + (best ? " best" : "") + "'><div class='rsi'><span class='rsn'>" + (s.name.toLowerCase().indexOf(String(s.brand).toLowerCase()) === 0 ? "" : esc(s.brand) + " \u00b7 ") + esc(s.name) + "</span>" +
          "<span class='rsm'>" + (best ? "<span class='rsb'>Cheapest</span> " : "") + esc(offTxt(s)) + "</span>" + save + "</div>" +
          "<div class='rsp'><b>" + p.toFixed(1) + "p</b><small>per litre</small></div>" +
          "<a class='rsgo' href='" + esc(navUrl(s)) + "'>Navigate</a></div>";
      }).join("");
  }
  function chargerRows() {
    var list = (D.chargers || []).filter(function (c) { return +c.kw >= 50; });
    var conn = connector(), chip = "";
    if (conn) {
      if (S.conn === null) S.conn = conn;
      chip = "<button type='button' class='rsc" + (S.conn ? " on" : "") + "' data-rsconn='" + esc(conn) + "'>" + (S.conn ? "\u2713 " : "") + "Fits my " + esc(conn) + "</button>";
      if (S.conn) list = list.filter(function (c) { return (c.connectors || []).some(function (x) { return normConn(x) === normConn(conn); }); });
    }
    var priced = list.filter(function (c) { return +c.priceKwh > 0; });
    var cheap = priced.slice().sort(function (a, b) { return a.priceKwh - b.priceKwh; })[0];
    var rows = S.mode === "cheap"
      ? list.slice().sort(function (a, b) { return ((+a.priceKwh > 0) ? a.priceKwh : 1e9) - ((+b.priceKwh > 0) ? b.priceKwh : 1e9) || a.off - b.off; })
      : list.slice().sort(function (a, b) { return a.off - b.off; });
    return "<p class='rsk'>Rapid chargers \u00b7 50 kW+</p>" +
      "<div class='rst'><button type='button' data-rsmode='near' class='" + (S.mode !== "cheap" ? "on" : "") + "'>3 nearest</button>" +
      "<button type='button' data-rsmode='cheap' class='" + (S.mode === "cheap" ? "on" : "") + "'>3 cheapest</button></div>" + chip +
      (rows.length ? rows.slice(0, 3).map(function (c) {
        var best = cheap && c.id === cheap.id, pk = +c.priceKwh > 0;
        return "<div class='rsr" + (best ? " best" : "") + "'><div class='rsi'><span class='rsn'>" + (c.name.toLowerCase().indexOf(String(c.operator).toLowerCase().split(" ")[0]) === 0 ? "" : esc(c.operator) + " \u00b7 ") + esc(c.name) + "</span>" +
          "<span class='rsm'>" + (best ? "<span class='rsb'>Cheapest</span> " : "") + esc((c.connectors || []).join(", ")) + " \u00b7 " + esc(offTxt(c)) + "</span></div>" +
          "<div class='rsp'><b>" + (pk ? (+c.priceKwh).toFixed(0) + "p" : "\u2014") + "</b><small>" + (pk ? "per kWh" : "Price not listed") + "</small><small style='display:block'>" + (+c.kw) + " kW</small></div>" +
          "<a class='rsgo' href='" + esc(navUrl(c)) + "'>Navigate</a></div>";
      }).join("") : "<p class='rsm'>No rapid chargers with that connector along this route.</p>");
  }
  function paint() {
    var c = ensureCard(); if (!c) return;
    var fs = $("fsCard");
    if (fs && fs.parentNode === c.parentNode && c.previousSibling !== fs) fs.parentNode.insertBefore(c, fs.nextSibling);
    var show = tripShown();
    c.className = show ? "" : "hide";
    if (!show) return;
    var k = kind();
    var html = "<div class='rsh'><b>Along your route</b>" + (D.example ? "<span class='rsex'>Example prices</span>" : "") + "</div>";
    if (k !== "ev") html += fuelRows();
    if (k !== "fuel") html += chargerRows();
    html += "<p class='rsf'>" + (D.example ? "Example prices for now. " : "") +
      "Fuel prices from the government Fuel Finder scheme. Charger data from Open Charge Map." + "</p>";
    if (c.innerHTML !== html) c.innerHTML = html;
  }
  var later = function () { setTimeout(paint, 120); };
  document.addEventListener("click", later);
  document.addEventListener("change", later);
  window.addEventListener("load", function () { paint(); setTimeout(paint, 800); });
  var res = $("result");
  if (res && window.MutationObserver) new MutationObserver(later).observe(res, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
})();
