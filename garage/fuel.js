/* Cheapest fuel (Financial > Cheapest fuel, fuel.html). Talks to the garage /fuel proxy; no keys in the app. */
(function () {
  "use strict";
  var root = document.getElementById("cheapFuel");
  if (!root) return;

  var TILE_STYLE = "https://tiles.openfreemap.org/styles/bright";
  var ML_CSS = "./vendor/maplibre/maplibre-gl.css?v=4.7.1";
  var ML_JS = "./vendor/maplibre/maplibre-gl.js?v=4.7.1";
  var MILES_PER_DEG_LAT = 69.0;

  var state = {
    fuel: (function () {
      if (window.D3Fuel && typeof D3Fuel.preferred === "function") return D3Fuel.preferred();
      try { return localStorage.getItem("gt.fuelPref") || ""; } catch (e) { return ""; }
    })(),
    miles: 5,
    brands: (window.D3FuelBrands ? D3FuelBrands.load() : [])
  };
  var last = null;
  var valueOpen = false;
  var cheapest = null;
  var others = [];
  var map = null;
  var markers = [];
  var popup = null;
  var mapReady = false;

  function $(id) { return root.querySelector("#" + id); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function say(msg, kind) {
    var el = $("cfStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "cf-status" + (kind ? " " + kind : "");
  }

  function gradeList() {
    var all = (window.D3Fuel && D3Fuel.TYPES) ? D3Fuel.TYPES : [
      {id:"e10",label:"Unleaded (E10)"},{id:"e5",label:"Super unleaded (E5)"},
      {id:"b7",label:"Diesel"},{id:"sdv",label:"Premium diesel"}
    ];
    return all.filter(function (t) { return t.id !== "electric" && !t.optional; }).concat(
      all.filter(function (t) { return t.optional && window.D3Fuel && D3Fuel.priceFrom && D3Fuel.priceFrom(window.__t3FuelAvg || {}, t.id); })
    );
  }
  function normalizeFuel(raw) {
    if (window.D3Fuel && D3Fuel.normalizeGrade) {
      var g = D3Fuel.normalizeGrade(raw);
      if (g) return g;
      if (String(raw).toLowerCase() === "electric") return "electric";
    }
    var s = String(raw || "").toLowerCase();
    if (s === "electric") return "electric";
    if (s === "e5" || s === "super") return "e5";
    if (s === "sdv" || s === "premium-diesel") return "sdv";
    if (s === "b10") return "b10";
    if (s === "hvo") return "hvo";
    if (s === "petrol" || s === "e10" || s === "unleaded") return "e10";
    if (s === "diesel" || s === "b7") return "b7";
    return "";
  }
  function carFuel() {
    var pref = normalizeFuel(state.fuel) || (window.D3Fuel && D3Fuel.preferred && D3Fuel.preferred()) || "";
    if (pref === "electric") return "electric";
    if (pref) return pref;
    try {
      var raw = localStorage.getItem("gt.garage");
      var store = raw ? JSON.parse(raw) : null;
      var car = store && store.cars ? (store.cars[store.i] || store.cars[0]) : (store && store[0]);
      var f = car && String(car.fuel || "").toLowerCase();
      if (/electric|ev|phev|hybrid/.test(f) && !/diesel|petrol|unleaded/.test(f)) return "electric";
      if (/diesel/.test(f)) return "b7";
      if (/petrol|unleaded|gasoline/.test(f)) return "e10";
    } catch (e) {}
    return "b7";
  }
  function fuelParam() { var f = carFuel(); return f === "electric" ? "e10" : f; }
  function fuelLabel() {
    var id = fuelParam();
    if (window.D3Fuel && D3Fuel.typeOf) { var t = D3Fuel.typeOf(id); if (t) return t.label.toLowerCase(); }
    return ({e10:"unleaded (E10)",e5:"super unleaded (E5)",b7:"diesel",sdv:"premium diesel",b10:"B10 diesel",hvo:"HVO"})[id] || id;
  }
  function paintFuels() {
    var cur = fuelParam();
    root.querySelectorAll("[data-fuel]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-fuel") === cur));
    });
    var k = root.querySelector(".cf-kicker");
    if (k) k.textContent = "Cheapest " + fuelLabel() + " nearby";
  }
  function pickFuel(id) {
    var g = normalizeFuel(id);
    if (!g || g === "electric") return;
    state.fuel = g;
    if (window.D3Fuel && D3Fuel.savePref) D3Fuel.savePref(g);
    else try { localStorage.setItem("gt.fuelPref", g); } catch (e) {}
    paintFuels();
    if (last) search(last.lat, last.lng, last.label);
  }
  function fuelBox() {
    return "<div class='cf-fuels' role='group' aria-label='Fuel type'>" +
      gradeList().map(function (t) {
        return "<button type='button' class='cf-chip cf-fuel' data-fuel='" + t.id + "' aria-pressed='" + (fuelParam() === t.id) + "'>" + t.label + "</button>";
      }).join("") +
      "</div>";
  }
  function brandOn() { return !!(window.D3FuelBrands && state.brands.length); }
  // "No stations with diesel within 5 miles." / "No Shell or BP stations within 5 miles."
  function noneText() {
    if (!brandOn()) return "No stations with " + fuelLabel() + " within " + (state.miles === 1 ? "1 mile." : state.miles + " miles.");
    return "No " + D3FuelBrands.label(state.brands).replace(/, ([^,]*)$/, " or $1") + " stations with " + fuelLabel() + " within " + (state.miles === 1 ? "1 mile." : state.miles + " miles.");
  }

  function mapsUrl(s) {
    return "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(s.lat + "," + s.lng) + "&travelmode=driving";
  }
  function placeUrl(s) {
    var text = [s.brand, s.address, s.postcode].filter(Boolean).join(", ");
    var q = text || ((s.lat != null && s.lng != null) ? (s.lat + "," + s.lng) : "");
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
  }
  function titleish(s) {
    s = String(s || "").trim();
    if (!s) return "";
    if (s === s.toUpperCase() && /[A-Z]/.test(s)) {
      return s.toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); });
    }
    return s;
  }
  function shortAddr(s) {
    var a = String(s.address || "").trim();
    if (a) return titleish(a.split(",")[0].trim());
    return String(s.postcode || "").trim();
  }
  function distLabel(n) {
    var x = Number(n);
    if (!isFinite(x)) return "";
    return x.toFixed(1) + " mi";
  }
  function stationName(s) {
    var who = String(s.brand || "Station").trim() || "Station";
    var where = shortAddr(s);
    var core = where ? who + ", " + where : who;
    var d = distLabel(s.distance);
    return d ? core + " (" + d + ")" : core;
  }
  function fmtPrice(n) {
    var x = Number(n);
    return isFinite(x) ? x.toFixed(1) : "—";
  }
  function fmtWhen(iso, stale) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var now = new Date();
    var same = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    var yday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    var wasY = d.getFullYear() === yday.getFullYear() && d.getMonth() === yday.getMonth() && d.getDate() === yday.getDate();
    var label = same ? "Updated today" : wasY ? "Updated yesterday" : ("Updated " + d.getDate() + " " +
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]);
    return stale ? label + " · may be out of date" : label;
  }
  function fullAddress(s) {
    return [s.address, s.postcode].filter(Boolean).join(", ");
  }

  function injectStyle() {
    if (document.getElementById("cfStyles")) return;
    var css = document.createElement("style");
    css.id = "cfStyles";
    css.textContent =
      "#cheapFuel{margin:12px 0 0;padding:14px;border:1px solid #2a2a2e;border-radius:18px;background:#141416}" +
      "#cheapFuel .cf-kicker{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8a8a8e}" +
      "#cheapFuel .cf-price{margin:0;font-size:32px;font-weight:700;letter-spacing:-.03em;line-height:1.1}" +
      "#cheapFuel .cf-meta{margin:8px 0 0;font-size:14px;color:#c7c7cc;line-height:1.45}" +
      /* Distance slider 1-30 miles (replaces the 3/5/10/20 chips) */
      "#cheapFuel .cf-rad{margin:16px 0 2px}" +
      "#cheapFuel .cf-rad-t{margin:0 0 2px;font-size:19px;font-weight:650;letter-spacing:-.02em;color:#f2f2f2}" +
      "#cheapFuel .cf-rad input[type=range]{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;padding:0;background:transparent;cursor:pointer;--p:8%}" +
      "#cheapFuel .cf-rad input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:999px;background:linear-gradient(90deg,var(--accent) 0 var(--p),#2a2a2e var(--p) 100%)}" +
      "#cheapFuel .cf-rad input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-11px;border-radius:50%;background:var(--accent);border:3px solid #0b0c0e;box-shadow:0 0 0 1px var(--accent),0 2px 8px rgba(0,0,0,.5)}" +
      "#cheapFuel .cf-rad input[type=range]::-moz-range-track{height:6px;border-radius:999px;background:#2a2a2e}" +
      "#cheapFuel .cf-rad input[type=range]::-moz-range-progress{height:6px;border-radius:999px;background:var(--accent)}" +
      "#cheapFuel .cf-rad input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:var(--accent);border:3px solid #0b0c0e;box-shadow:0 0 0 1px var(--accent)}" +
      "#cheapFuel .cf-rad input[type=range]:focus-visible{outline:none}" +
      "#cheapFuel .cf-rad input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 1px var(--accent),0 0 0 5px rgba(var(--accent-rgb),.35)}" +
      "#cheapFuel .cf-rad-e{display:flex;justify-content:space-between;margin-top:-6px;font-size:12px;font-weight:600;color:#8a8a8e}" +
      /* Best value: horizontal fuel gauge, E (left) -> F (right) = how full the tank is now */
      "#cheapFuel .cf-fg{margin:2px 0 6px}" +
      "#cheapFuel .cf-buy{margin:0;color:#c7c7cc;font-size:14px;font-weight:650}" +
      "#cheapFuel .cf-buy b{font-size:19px;font-weight:700;color:#f2f2f2;letter-spacing:-.02em;margin-right:4px}" +
      "#cheapFuel .cf-fg input[type=range]{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;padding:0;background:transparent;cursor:pointer;--p:0%}" +
      "#cheapFuel .cf-fg input[type=range]::-webkit-slider-runnable-track{height:10px;border-radius:999px;background:linear-gradient(90deg,var(--accent) 0 var(--p),#2a2a2e var(--p) 100%)}" +
      "#cheapFuel .cf-fg input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-9px;border-radius:50%;background:#0b0c0e;border:3px solid var(--accent);box-shadow:0 2px 8px rgba(0,0,0,.5)}" +
      "#cheapFuel .cf-fg input[type=range]::-moz-range-track{height:10px;border-radius:999px;background:#2a2a2e}" +
      "#cheapFuel .cf-fg input[type=range]::-moz-range-progress{height:10px;border-radius:999px;background:var(--accent)}" +
      "#cheapFuel .cf-fg input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#0b0c0e;border:3px solid var(--accent)}" +
      "#cheapFuel .cf-gm{position:relative;height:30px;margin:-4px 14px 0}" +
      "#cheapFuel .cf-gm button{appearance:none;position:absolute;top:0;transform:translateX(-50%);min-width:36px;height:30px;padding:6px 0 0;border:0;background:none;color:#8a8a8e;font:inherit;font-size:14px;font-weight:700;cursor:pointer}" +
      "#cheapFuel .cf-gm button::before{content:'';position:absolute;top:0;left:50%;width:2px;height:5px;margin-left:-1px;border-radius:1px;background:#4a4a4e}" +
      "#cheapFuel .cf-gm button[aria-pressed='true']{color:var(--accent)}" +
      "#cheapFuel .cf-val-vs{margin:0 0 2px;font-size:14px;font-weight:650;color:#c7c7cc}" +
      "#cheapFuel .cf-val-h.more{color:#f2f2f2}" +
      "#cheapFuel .cf-chips{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0}" +
      "#cheapFuel .cf-chip{appearance:none;border:1px solid #2a2a2e;background:#1c1c1e;color:#f2f2f2;border-radius:12px;padding:9px 10px;font:inherit;font-size:13px;font-weight:650;cursor:pointer;line-height:1.2}" +
      "#cheapFuel .cf-chip[aria-pressed='true']{background:rgba(var(--accent-rgb),.08);border-color:rgba(var(--accent-rgb),.45);color:var(--accent)}" +
      "#cheapFuel .cf-fuels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0 0}" +
      "#cheapFuel .cf-fuels .cf-chip{width:100%;min-height:44px;text-align:center;display:flex;align-items:center;justify-content:center}" +
      "#cheapFuel .cf-brand{margin-top:12px;border:1px solid #2a2a2e;border-radius:16px;background:#101012;padding:0 12px 12px}" +
      "#cheapFuel .cf-brand summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;cursor:pointer;list-style:none;font-size:14px;color:#c7c7cc}" +
      "#cheapFuel .cf-brand summary::-webkit-details-marker{display:none}" +
      "#cheapFuel .cf-brand summary::after{content:'\\203A';font-size:18px;color:var(--accent);transition:transform .2s;margin-left:2px}" +
      "#cheapFuel .cf-brand[open] summary::after{transform:rotate(90deg)}" +
      "#cheapFuel .cf-brand summary b{margin-left:auto;font-weight:650;color:#f2f2f2;font-size:13.5px;max-width:60%;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "#cheapFuel .cf-brand.cf-brand-on summary b{color:var(--accent)}" +
      "#cheapFuel .cf-brand-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0 8px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8a8a8e}" +
      "#cheapFuel .cf-brand-h:first-child{margin-top:4px}" +
      "#cheapFuel .cf-brand-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}" +
      "#cheapFuel .cf-brand-grid .cf-chip{width:100%;min-height:44px;margin:0;text-align:center;display:flex;align-items:center;justify-content:center;padding:10px 8px}" +
      "#cheapFuel .cf-brand-all{margin:4px 0 0}" +
      "#cheapFuel .cf-brand-h .cf-chip{width:auto;min-height:28px;padding:4px 10px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;border-radius:999px}" +
      "#cheapFuel .cf-chip[aria-pressed='mixed']{border-color:rgba(var(--accent-rgb),.35);color:var(--accent)}" +
      "#cheapFuel .cf-go{display:block;width:100%;margin-top:14px;box-sizing:border-box;border:0;border-radius:16px;padding:14px 16px;font:inherit;font-size:16px;text-align:center;cursor:pointer}" +
      "#cheapFuel .cf-go[aria-disabled='true'],#cheapFuel .cf-go:disabled{opacity:.45;pointer-events:none}" +
      "#cheapFuel .cf-valbtn{display:block;width:100%;margin-top:8px;box-sizing:border-box;border:1px solid var(--accent);border-radius:16px;padding:13px 16px;font:inherit;font-size:16px;font-weight:700;background:rgba(var(--accent-rgb),.12);color:var(--accent);text-align:center;cursor:pointer}" +
      "#cheapFuel .cf-valbtn[aria-expanded='true']{background:var(--accent);color:#0b0c0e}" +
      "#cheapFuel .cf-val{margin-top:8px;border:1px solid rgba(var(--accent-rgb),.45);border-radius:16px;padding:14px;background:#141416}" +
      "#cheapFuel .cf-val[hidden]{display:none}" +
      "#cheapFuel .cf-gwrap{display:flex;gap:12px;align-items:stretch}" +
      "#cheapFuel .cf-gauge{position:relative;flex:0 0 96px;height:264px}" +
      "#cheapFuel .cf-gz{position:absolute;left:0;top:0;bottom:0;width:68px;touch-action:none;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}" +
      "#cheapFuel .cf-gz:focus-visible .cf-gk{box-shadow:0 0 0 3px rgba(var(--accent-rgb),.5)}" +
      "#cheapFuel .cf-gt{position:absolute;left:30px;top:24px;bottom:24px;width:16px;border-radius:9px;background:#0b0c0e;border:1px solid #2a2a2e}" +
      "#cheapFuel .cf-gf{position:absolute;left:0;right:0;bottom:0;height:0;border-radius:8px;background:linear-gradient(0deg,rgba(var(--accent-rgb),.55),var(--accent))}" +
      "#cheapFuel .cf-gk{position:absolute;left:50%;bottom:0;width:60px;height:34px;margin:0 0 -17px -30px;border-radius:12px;background:var(--accent);color:#0b0c0e;display:flex;align-items:center;justify-content:center;gap:4px;font-size:15px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,.5)}" +
      "#cheapFuel .cf-gk i{display:block;width:3px;height:14px;border-radius:2px;background:rgba(11,12,14,.55)}" +
      "#cheapFuel .cf-tk{position:absolute;left:23px;width:8px;height:2px;background:#3a3a3e;margin-bottom:-1px}" +
      "#cheapFuel .cf-tk.mj{left:19px;width:12px;background:#6b6b70}" +
      "#cheapFuel .cf-gl{position:absolute;left:72px;top:24px;bottom:24px;width:24px}" +
      "#cheapFuel .cf-gl button{appearance:none;position:absolute;left:0;margin:0 0 -14px;min-width:24px;height:28px;padding:0;border:0;background:none;color:#8a8a8e;font:inherit;font-size:13px;font-weight:700;text-align:left;cursor:pointer}" +
      "#cheapFuel .cf-gl button.mj{color:#f2f2f2;font-size:15px}" +
      "#cheapFuel .cf-gout{flex:1;min-width:0;display:flex;flex-direction:column}" +
      "#cheapFuel .cf-lit{margin:0;font-size:15px;color:#c7c7cc;font-weight:650}" +
      "#cheapFuel .cf-lit b{font-size:34px;color:#f2f2f2;font-weight:800;line-height:1}" +
      "#cheapFuel .cf-lit span{display:block;font-size:13px;color:#8a8a8e;font-weight:600;margin-top:2px}" +
      "#cheapFuel .cf-tankq{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 14px;padding-bottom:14px;border-bottom:1px solid #2a2a2e;font-size:14px;font-weight:650;color:#c7c7cc}" +
      "#cheapFuel .cf-tankq[hidden]{display:none}" +
      "#cheapFuel .cf-tankq span{flex:1 0 100%}" +
      "#cheapFuel .cf-tankq input{width:72px;height:40px;box-sizing:border-box;border:1px solid #2a2a2e;border-radius:12px;background:#0b0c0e;color:#f2f2f2;text-align:center;font:inherit;font-size:16px;font-weight:700;padding:0}" +
      "#cheapFuel .cf-tankq button{appearance:none;height:40px;border:1px solid var(--accent);border-radius:12px;background:rgba(var(--accent-rgb),.12);color:var(--accent);font:inherit;font-size:14px;font-weight:700;padding:0 14px;cursor:pointer}" +
      "#cheapFuel .cf-tankq button.g{border-color:#2a2a2e;background:#1c1c1e;color:#c7c7cc}" +
      "#cheapFuel .cf-val-h{margin:12px 0 2px;font-size:28px;font-weight:800;line-height:1.1;color:var(--accent)}" +
      "#cheapFuel .cf-val-h.no{font-size:22px;color:#f2f2f2}" +
      "#cheapFuel .cf-val-s{margin:0;font-size:15px;color:#f2f2f2;font-weight:650}" +
      "#cheapFuel .cf-val-m{margin:4px 0 0;font-size:14px;color:#c7c7cc}" +
      "#cheapFuel .cf-val-f{margin:6px 0 0;font-size:12px;color:#8a8a8e}" +
      "#cheapFuel .cf-mapbtn{display:block;width:100%;margin-top:8px;box-sizing:border-box;border:1px solid #2a2a2e;border-radius:16px;padding:13px 16px;font:inherit;font-size:16px;font-weight:650;background:#1c1c1e;color:#f2f2f2;text-align:center;cursor:pointer}" +
      "#cheapFuel .cf-mapbtn:disabled{opacity:.45;cursor:default}" +
      "#cheapFuel .cf-find{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}" +
      "#cheapFuel .cf-find button{appearance:none;border:0;background:none;color:var(--accent);font:inherit;font-size:14px;font-weight:650;padding:0;min-height:44px;cursor:pointer}" +
      "#cheapFuel .cf-chips .cf-chip{min-height:44px}" +
      "#cheapFuel .cf-pc{display:flex;gap:8px;margin-top:10px}" +
      "#cheapFuel .cf-pc input{flex:1;min-width:0;border:1px solid #2a2a2e;border-radius:12px;background:#0b0c0e;color:#f2f2f2;padding:10px 12px;font:inherit;font-size:16px}" +
      "#cheapFuel .cf-pc button{appearance:none;border:1px solid #2a2a2e;border-radius:12px;background:#1c1c1e;color:#f2f2f2;padding:10px 14px;font:inherit;font-size:14px;font-weight:650;cursor:pointer}" +
      "#cheapFuel .cf-status{margin:10px 0 0;font-size:13px;color:#8a8a8e;min-height:1.2em}" +
      "#cheapFuel .cf-status.bad{color:#f2b8b5}" +
      "#cheapFuel .cf-more{margin-top:12px;border-top:1px solid #2a2a2e;padding-top:8px}" +
      "#cheapFuel .cf-more summary{cursor:pointer;font-size:14px;font-weight:650;color:#c7c7cc;list-style:none}" +
      "#cheapFuel .cf-more summary::-webkit-details-marker{display:none}" +
      "#cheapFuel .cf-row{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid #2a2a2e;font-size:14px}" +
      "#cheapFuel .cf-row:first-child{border-top:0}" +
      "#cheapFuel .cf-sub{display:block;color:#8a8a8e;font-size:13px;margin-top:3px;font-weight:400}" +
      "#cheapFuel .cf-dir{color:var(--accent);text-decoration:none;font-weight:650;white-space:nowrap;flex-shrink:0;padding-top:2px}" +
      "#cheapFuel .cf-stale{color:#e6c07b}" +
      "#cheapFuel a.cf-place{color:var(--accent);text-decoration:none;font-weight:650}" +
      "#cheapFuel a.cf-place:hover{text-decoration:underline}" +
      "#cheapFuel .cf-empty{color:#8a8a8e;font-size:14px;margin:8px 0 0}" +
      "#cfSheet{position:fixed;inset:0;z-index:80;background:#0b0c0e;display:flex;flex-direction:column}" +
      "#cfSheet[hidden]{display:none!important}" +
      "#cfSheet .cf-sheet-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px;border-bottom:1px solid #2a2a2e;background:#141416}" +
      "#cfSheet .cf-sheet-bar p{margin:0;font-size:16px;font-weight:650;letter-spacing:-.01em}" +
      "#cfSheet .cf-sheet-bar button{appearance:none;border:0;background:none;color:var(--accent);font:inherit;font-size:16px;font-weight:650;cursor:pointer;padding:4px 0}" +
      "#cfMap{flex:1;min-height:0;width:100%;background:#0b0c0e}" +
      "#cheapFuel .cf-you{width:16px;height:16px;border-radius:50%;background:var(--accent);border:3px solid #fff;box-shadow:0 0 0 6px rgba(var(--accent-rgb),.28)}" +
      "#cheapFuel .cf-pin{appearance:none;border:1px solid #3a3a3e;background:#1c1c1e;color:#f2f2f2;border-radius:999px;padding:5px 8px;font:inherit;font-size:11px;font-weight:750;letter-spacing:-.02em;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4);line-height:1.1}" +
      "#cheapFuel .cf-pin-best{background:#14532d;border-color:#22c55e;color:#fff}" +
      "#cheapFuel .maplibregl-popup{z-index:30}" +"#cheapFuel .maplibregl-marker{z-index:1}" +"#cheapFuel .maplibregl-popup-content{background:#141416;color:#f2f2f2;border:1px solid #2a2a2e;border-radius:14px;padding:12px 14px 12px;box-shadow:0 8px 24px rgba(0,0,0,.45)}" +
      "#cheapFuel .maplibregl-popup-tip{border-top-color:#141416}" +
      "#cheapFuel .maplibregl-popup-close-button{color:#c7c7cc;font-size:18px;padding:0 6px}" +
      "#cheapFuel .cf-pop .cf-place{display:block}" +
      "#cheapFuel .cf-pop .cf-place strong{display:block;font-size:15px;line-height:1.35}" +
      "#cheapFuel .cf-pop-meta{margin:8px 0 0;font-size:13px;color:#c7c7cc}" +
      "#cheapFuel .cf-pop-go{margin-top:10px;padding:11px 14px;font-size:15px}";
    document.head.appendChild(css);
  }

  function milesText(n) { return "Within " + n + (n === 1 ? " mile" : " miles"); }
  function setMiles(n) {
    n = Math.max(1, Math.min(30, Math.round(Number(n) || 5)));
    state.miles = n;
    var sl = $("cfRad");
    if (!sl) return;
    if (Number(sl.value) !== n) sl.value = String(n);
    sl.style.setProperty("--p", ((n - 1) / 49 * 100) + "%");
    sl.setAttribute("aria-valuetext", milesText(n));
    $("cfRadT").textContent = milesText(n);
  }

  /* Brand filter: a small box under the radius chips. All | Shell | BP | Esso | Texaco | Jet | Supermarkets | Others, multi-select, remembered. */
  function brandBox() {
    var B = window.D3FuelBrands;
    if (!B) return "";
    var chip = function (id, text, extra) {
      return "<button type='button' class='cf-chip cf-b" + (extra || "") + "' data-brand='" + id + "' aria-pressed='false'>" + text + "</button>";
    };
    var sec = B.sectioned ? B.sectioned() : { super: B.GROUPS.filter(function (g) { return g.sm; }), fuel: B.GROUPS.filter(function (g) { return !g.sm; }) };
    var grid = function (items, extra) {
      return "<div class='cf-brand-grid' role='group'>" + items.map(function (g) { return chip(g.id, g.label, extra); }).join("") + "</div>";
    };
    return "<details class='cf-brand' id='cfBrand'><summary><span>Brand</span><b id='cfBrandSum'>" + esc(B.label(state.brands)) + "</b></summary>" +
      "<div class='cf-brand-h'><span>Supermarkets</span>" + chip("super", "All", " cf-brand-mini") + "</div>" +
      grid(sec.super) +
      "<div class='cf-brand-h'><span>Fuel brands</span></div>" +
      grid(sec.fuel) +
      "<div class='cf-brand-h'><span>Other</span></div>" +
      "<div class='cf-brand-grid cf-brand-all' role='group'>" + chip("all", "All brands") + chip("others", "Others") + "</div></details>";
  }
  function paintBrands() {
    var B = window.D3FuelBrands;
    if (!B || !$("cfBrand")) return;
    var sel = state.brands, supAll = B.SUPER.every(function (x) { return sel.indexOf(x) >= 0; }), supSome = B.SUPER.some(function (x) { return sel.indexOf(x) >= 0; });
    root.querySelectorAll("[data-brand]").forEach(function (b) {
      var id = b.getAttribute("data-brand"), on;
      if (id === "all") on = !sel.length;
      else if (id === "super") { on = supAll; b.setAttribute("aria-pressed", supAll ? "true" : supSome ? "mixed" : "false"); return; }
      else on = sel.indexOf(id) >= 0;
      b.setAttribute("aria-pressed", String(on));
    });
    $("cfBrandSum").textContent = B.label(sel);
    $("cfBrand").classList.toggle("cf-brand-on", !!sel.length);
  }
  function pickBrand(id) {
    var B = D3FuelBrands, sel = state.brands.slice();
    if (id === "all") sel = [];
    else if (id === "super") {
      var all = B.SUPER.every(function (x) { return sel.indexOf(x) >= 0; });
      sel = sel.filter(function (x) { return B.SUPER.indexOf(x) < 0; });
      if (!all) sel = sel.concat(B.SUPER);
    } else {
      var i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1); else sel.push(id);
    }
    state.brands = B.save(sel);
    paintBrands();
    if (last) search(last.lat, last.lng, last.label);
  }

  function renderIdle() {
    cheapest = null;
    others = [];
    $("cfPrice").textContent = "—";
    $("cfMeta").textContent = "Not searched yet.";
    $("cfGo").setAttribute("aria-disabled", "true");
    $("cfGo").removeAttribute("href");
    $("cfMapBtn").disabled = true;
    $("cfMore").hidden = true;
    $("cfList").innerHTML = "";
  }

  function placeLink(s, inner) {
    return "<a class='cf-place' href='" + esc(placeUrl(s)) + "' target='_blank' rel='noopener'>" + inner + "</a>";
  }

  function renderResult() {
    if (!cheapest) {
      $("cfPrice").textContent = "—";
      $("cfMeta").textContent = noneText();
      $("cfGo").setAttribute("aria-disabled", "true");
      $("cfGo").removeAttribute("href");
      $("cfMapBtn").disabled = true;
      $("cfMore").hidden = true;
      $("cfList").innerHTML = "";
      paintValue();
      updateMapIfOpen();
      return;
    }
    $("cfPrice").textContent = fmtPrice(cheapest.price) + "p";
    var when = fmtWhen(cheapest.updated, cheapest.stale);
    $("cfMeta").innerHTML = placeLink(cheapest, esc(stationName(cheapest))) +
      (when ? ("<span class='" + (cheapest.stale ? " cf-stale" : "") + "'> · " + esc(when) + "</span>") : "");
    $("cfGo").href = mapsUrl(cheapest);
    $("cfGo").removeAttribute("aria-disabled");
    $("cfMapBtn").disabled = false;
    if (!others.length) {
      $("cfMore").hidden = true;
      $("cfList").innerHTML = "";
    } else {
      $("cfMore").hidden = false;
      $("cfMoreSum").textContent = "More nearby (" + others.length + ")";
      $("cfList").innerHTML = others.map(function (s) {
        var whenS = fmtWhen(s.updated, s.stale);
        return "<div class='cf-row'><div>" +
          placeLink(s, "<b>" + esc(stationName(s)) + "</b>") + " " + fmtPrice(s.price) + "p" +
          (whenS ? "<span class='cf-sub" + (s.stale ? " cf-stale" : "") + "'>" + esc(whenS) + "</span>" : "") +
          "</div><a class='cf-dir btnNav btnNavInline' href='" + esc(mapsUrl(s)) + "' target='_blank' rel='noopener'>Directions</a></div>";
      }).join("");
    }
    paintValue();
    updateMapIfOpen();
  }

  function circleGeoJSON(lat, lng, miles) {
    var R = 3958.7613;
    var coords = [];
    var lat1 = lat * Math.PI / 180;
    var lon1 = lng * Math.PI / 180;
    var ang = miles / R;
    for (var i = 0; i <= 64; i++) {
      var brng = (i / 64) * 2 * Math.PI;
      var lat2 = Math.asin(Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(brng));
      var lon2 = lon1 + Math.atan2(Math.sin(brng) * Math.sin(ang) * Math.cos(lat1), Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2));
      coords.push([lon2 * 180 / Math.PI, lat2 * 180 / Math.PI]);
    }
    return { type: "Feature", geometry: { type: "Polygon", coordinates: [coords] }, properties: {} };
  }
  function circleBounds(lat, lng, miles) {
    var latD = miles / MILES_PER_DEG_LAT;
    var lngD = miles / (Math.cos(lat * Math.PI / 180) * 69.172);
    return [[lng - lngD, lat - latD], [lng + lngD, lat + latD]];
  }
  function allStations() {
    var list = [];
    if (cheapest) list.push(cheapest);
    return list.concat(others);
  }

  function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve();
    if (loadMapLibre.p) return loadMapLibre.p;
    loadMapLibre.p = new Promise(function (resolve, reject) {
      if (!document.querySelector("link[data-cf-maplibre]")) {
        var link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = ML_CSS;
        link.setAttribute("data-cf-maplibre", "1");
        document.head.appendChild(link);
      }
      var s = document.createElement("script");
      s.src = ML_JS;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("map")); };
      document.head.appendChild(s);
    });
    return loadMapLibre.p;
  }

  function clearMarkers() {
    if (popup) { try { popup.remove(); } catch (e) {} popup = null; }
    markers.forEach(function (m) { try { m.remove(); } catch (e) {} });
    markers = [];
  }

  function popupHTML(s) {
    var where = fullAddress(s);
    return "<div class='cf-pop'>" +
      placeLink(s, "<strong>" + esc(stationName(s)) + "</strong>" +
        (where ? "<span class='cf-sub'>" + esc(where) + "</span>" : "")) +
      "<p class='cf-pop-meta'>" + fmtPrice(s.price) + "p" +
        (s.updated ? " · " + esc(fmtWhen(s.updated, s.stale)) : "") + "</p>" +
      "<a class='cf-go btnNav cf-pop-go' href='" + esc(mapsUrl(s)) + "' target='_blank' rel='noopener'>Directions</a>" +
      "</div>";
  }

  function showPopup(s) {
    if (!map || s.lat == null || s.lng == null) return;
    if (popup) { try { popup.remove(); } catch (e) {} }
    popup = new maplibregl.Popup({ offset: 18, className: "cf-popwrap", maxWidth: "280px", closeButton: true })
      .setLngLat([Number(s.lng), Number(s.lat)])
      .setHTML(popupHTML(s))
      .addTo(map);
  }

  function paintMap() {
    if (!map || !mapReady || !last) return;
    var miles = Number(state.miles) || 5;
    var gj = circleGeoJSON(last.lat, last.lng, miles);
    if (map.getSource("cf-radius")) {
      map.getSource("cf-radius").setData(gj);
    } else {
      map.addSource("cf-radius", { type: "geojson", data: gj });
      map.addLayer({
        id: "cf-radius-fill", type: "fill", source: "cf-radius",
        paint: { "fill-color": (window.T3Accent&&T3Accent.hex)||"#7dd3fc", "fill-opacity": 0.10 }
      });
      map.addLayer({
        id: "cf-radius-line", type: "line", source: "cf-radius",
        paint: { "line-color": (window.T3Accent&&T3Accent.hex)||"#7dd3fc", "line-width": 1.5, "line-opacity": 0.55 }
      });
    }
    map.fitBounds(circleBounds(last.lat, last.lng, miles), { padding: 36, duration: 0, maxZoom: 14 });
    clearMarkers();
    var you = document.createElement("div");
    you.className = "cf-you";
    you.title = last.label || "You";
    markers.push(new maplibregl.Marker({ element: you, anchor: "center" })
      .setLngLat([last.lng, last.lat]).addTo(map));
    allStations().forEach(function (s, i) {
      if (s.lat == null || s.lng == null) return;
      var best = i === 0;
      var el = document.createElement("button");
      el.type = "button";
      el.className = "cf-pin" + (best ? " cf-pin-best" : "");
      el.textContent = fmtPrice(s.price) + "p";
      el.setAttribute("aria-label", stationName(s) + ", " + fmtPrice(s.price) + "p");
      el.style.zIndex = best ? "2" : "1";
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        showPopup(s);
      });
      markers.push(new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([Number(s.lng), Number(s.lat)]).addTo(map));
    });
    var sheet = $("cfSheet");
    if (sheet) {
      sheet.dataset.miles = String(miles);
      sheet.dataset.pins = String(root.querySelectorAll(".cf-pin").length);
      try {
        var b = map.getBounds();
        sheet.dataset.span = String((b.getNorth() - b.getSouth()).toFixed(5));
        sheet.dataset.ready = "1";
      } catch (e) {}
    }
    var title = $("cfSheetTitle");
    if (title) title.textContent = milesText(miles);
  }

  function updateMapIfOpen() {
    var sheet = $("cfSheet");
    if (!sheet || sheet.hidden || !map) return;
    var run = function () { map.resize(); paintMap(); };
    if (mapReady) run();
    else map.once("load", run);
  }

  function closeSheet() {
    var sheet = $("cfSheet");
    if (!sheet || sheet.hidden) return;
    sheet.hidden = true;
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  }

  function showSheet() {
    var sheet = $("cfSheet");
    if (!sheet || !last) return;
    sheet.hidden = false;
    sheet.dataset.ready = "0";
    $("cfSheetTitle").textContent = "Within " + (state.miles === 1 ? "1 mile" : state.miles + " miles");
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    loadMapLibre().then(function () {
      return new Promise(function (ok) {
        requestAnimationFrame(function () { requestAnimationFrame(ok); });
      });
    }).then(function () {
      if (!map) {
        map = new maplibregl.Map({
          container: $("cfMap"),
          style: TILE_STYLE,
          center: [last.lng, last.lat],
          zoom: 11,
          attributionControl: true
        });
        root.__cfMap = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
        map.on("load", function () {
          mapReady = true;
          paintMap();
        });
      } else {
        map.resize();
        if (mapReady) paintMap();
        else map.once("load", function () { mapReady = true; paintMap(); });
      }
    }).catch(function () {
      say("The map could not load.", "bad");
    });
  }

  function viewMap() {
    function go() {
      if (!last) { say("Allow location or type a postcode first."); return; }
      if (!cheapest && !others.length) {
        say(noneText() + (brandOn() ? " Try a wider search or another brand." : " Try a wider search."));
        return;
      }
      showSheet();
    }
    if (last && (cheapest || others.length)) { go(); return; }
    say("Finding stations…");
    ensurePlace().then(function (p) { return search(p.lat, p.lng, p.label); }).then(go).catch(function (err) {
      if (err && err.code === "no-geo") {
        say("Allow location, or type a postcode.");
        $("cfPc").focus();
        return;
      }
      say((err && err.message) || "Could not find stations.", "bad");
    });
  }

  function endpoint() {
    var base = (window.MOT_PROXY || "").replace(/\/+$/, "");
    return base ? base + "/fuel" : "";
  }

  function search(lat, lng, label) {
    var url = endpoint();
    if (!url) {
      say("Fuel search is not configured.", "bad");
      return Promise.resolve();
    }
    last = { lat: lat, lng: lng, label: label || "" };
    say("Finding " + fuelLabel() + " near " + (label || "you") + "…");
    var q = url + "?lat=" + encodeURIComponent(lat) + "&lng=" + encodeURIComponent(lng) +
      "&miles=" + encodeURIComponent(state.miles) + "&fuel=" + encodeURIComponent(fuelParam()) +
      (brandOn() ? "&brands=" + encodeURIComponent(state.brands.join(",")) : "");
    return fetch(q).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; }).catch(function () {
        throw new Error("Fuel search failed.");
      });
    }).then(function (res) {
      if (!res.ok) throw new Error((res.j && res.j.error) || "Fuel search failed.");
      var stations = (res.j && res.j.stations) || [];
      if (window.Driv3KnownStations) try { window.Driv3KnownStations(stations); } catch (e) {}
      // brand filter (also applied here, so it works whether or not the server has filtered already)
      if (brandOn()) stations = stations.filter(function (s) { return D3FuelBrands.matches(s.brand, state.brands); });
      cheapest = stations[0] || null;
      others = stations.slice(1);
      renderResult();
      if (cheapest) {
        say((brandOn() ? stations.length : (res.j.count || stations.length)) + (((brandOn() ? stations.length : (res.j.count || stations.length)) === 1) ? " station within " : " stations within ") + (state.miles === 1 ? "1 mile" : state.miles + " miles") +
          (label ? " of " + label : "") + ".");
      } else {
        say(noneText() + (brandOn() ? " Try a wider search or another brand." : " Try a wider search."));
      }
      try {
        localStorage.setItem("gt.fuelLast", JSON.stringify({
          lat: lat, lng: lng, label: label || "", fuel: fuelParam(), miles: state.miles,
          at: Date.now()
        }));
        if (window.Driv3WidgetSync) window.Driv3WidgetSync();
      } catch (e) {}
    }).catch(function (err) {
      cheapest = null;
      others = [];
      renderResult();
      say((err && err.message) || "Fuel search failed.", "bad");
    });
  }

  function locate() {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) { reject(new Error("Location is not available on this phone.")); return; }
      navigator.geolocation.getCurrentPosition(function (pos) {
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "your location" });
      }, function () { reject(new Error("Could not read your location.")); },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 });
    });
  }

  function lookupPostcode(raw) {
    var pc = String(raw || "").trim();
    if (!pc) return Promise.reject(new Error("Type a postcode."));
    return fetch("https://api.postcodes.io/postcodes/" + encodeURIComponent(pc)).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (res) {
      var r = res.j && res.j.result;
      if (!res.ok || !r) throw new Error("We could not find that postcode.");
      return { lat: r.latitude, lng: r.longitude, label: r.postcode || pc.toUpperCase() };
    });
  }

  function ensurePlace() {
    if (last) return Promise.resolve(last);
    return locate().catch(function () {
      var err = new Error("location");
      err.code = "no-geo";
      throw err;
    });
  }

  // ---- Best value: fill slider (0 left -> Full right) = how much of the tank you are filling. ----
  // Litres = fill x tank size. Saving = (UK average p/L - station p/L) x litres / 100 (nearby average if the UK one is missing).
  // UK average: D3Fuel.fetchAvg() = the garage server's /fuel-avg (UK Fuel Finder daily average), cached on the phone for a day.
  var gaugeLevel = 1;      // fill fraction: 0 = nothing .. 1 = a full tank
  var ukAvg = null;        // {price, label, date}
  var ukAvgAsked = false, ukAvgFailed = false;
  function carInfo() {
    var car = window.D3FuelValue ? D3FuelValue.curCar() : null;
    return { tank: window.D3FuelValue ? D3FuelValue.tankSize(car) : 50, known: !!(car && D3FuelValue.tankOf(car)), est: !!(car && window.D3FuelValue && !D3FuelValue.tankOf(car) && D3FuelValue.tankGuess && D3FuelValue.tankGuess(car)) };
  }
  function plainName(s) {
    var who = String(s.brand || "Station").trim() || "Station";
    var where = shortAddr(s);
    return where ? who + ", " + where : who;
  }
  function levelLabel(f) {
    var t = [[0, "0"], [0.25, "\u00bc"], [0.5, "\u00bd"], [0.75, "\u00be"], [1, "Full"]];
    for (var i = 0; i < t.length; i++) if (Math.abs(f - t[i][0]) < 0.005) return t[i][1];
    return Math.round(f * 100) + "%";
  }
  function litresToBuy() { return window.D3FuelValue && D3FuelValue.fillLitres ? D3FuelValue.fillLitres(gaugeLevel, carInfo().tank) : Math.round(gaugeLevel * carInfo().tank); }
  function loadUkAvg() {
    if (ukAvgAsked || !(window.D3Fuel && D3Fuel.fetchAvg)) return;
    ukAvgAsked = true;
    D3Fuel.fetchAvg().then(function (p) {
      ukAvg = p;
      paintValue();
    }).catch(function () { ukAvg = null; ukAvgFailed = true; paintValue(); });
  }
  // Station for the saving: the page has no station picker, so use the best-value station (falls back to the cheapest).
  function savingStation() {
    if (!cheapest) return null;
    var r = window.D3FuelValue ? D3FuelValue.best(allStations(), last, { litres: litresToBuy() || carInfo().tank }) : null;
    return r && r.worth ? r.best : cheapest;
  }
  // UK average for the fuel type currently selected on the page.
  function ukAvgNow() {
    if (!ukAvg || !(window.D3Fuel && D3Fuel.priceFrom)) return nearAvg();
    var g = fuelParam(), price = D3Fuel.priceFrom(ukAvg, g), t = D3Fuel.typeOf ? D3Fuel.typeOf(g) : null;
    return price > 0 ? { price: price, label: t ? t.label : "" } : nearAvg();
  }
  // Backup comparison: the average of the stations found nearby (same fuel).
  function nearAvg() {
    var ps = allStations().map(function (x) { return +x.price; }).filter(function (n) { return n > 0; });
    if (ps.length < 2) return null;
    return { price: ps.reduce(function (a, b) { return a + b; }, 0) / ps.length, label: "", near: true };
  }
  function money(n) { return "\u00a3" + Math.abs(n).toFixed(2); }
  function paintGauge() {
    var ci = carInfo(), sl = $("cfGauge");
    var pct = gaugeLevel * 100;
    sl.value = String(Math.round(pct));
    sl.style.setProperty("--p", pct + "%");
    var litres = litresToBuy();
    sl.setAttribute("aria-valuetext", "Filling " + levelLabel(gaugeLevel) + ", " + litres + " litres");
    $("cfBuyL").textContent = litres + " L";
    $("cfBuyT").textContent = "to fill \u00b7 " + ci.tank + " L tank" + (ci.known ? "" : ci.est ? " (estimate, set it in Edit car)" : " (set it in Edit car)");
    root.querySelectorAll(".cf-gm [data-lvl]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(Math.abs(Number(b.getAttribute("data-lvl")) - gaugeLevel) < 0.005));
    });
  }
  function paintValue() {
    var box = $("cfVal");
    if (!box) return;
    var btn = $("cfValBtn");
    btn.setAttribute("aria-expanded", String(valueOpen));
    box.hidden = !valueOpen;
    if (!valueOpen) return;
    loadUkAvg();
    paintGauge();
    var out = $("cfValOut"), litres = litresToBuy(), s = savingStation();
    if (!cheapest) { out.innerHTML = "<p class='cf-val-m'>Search first to compare stations.</p>"; return; }
    var head;
    var avg = ukAvgNow();
    var vsTxt = avg && avg.near ? "average nearby" : "UK average";
    if (litres < 1) head = "<p class='cf-val-h no'>Move the slider to how much you're filling</p>";
    else if (!avg) head = ukAvgFailed ? "<p class='cf-val-m'>UK average price isn't available right now.</p>" : "<p class='cf-val-m'>Getting the UK average\u2026</p>";
    else {
      var diff = avg.price - +s.price, save = window.D3FuelValue && D3FuelValue.fillSaving ? D3FuelValue.fillSaving(litres, avg.price, +s.price) : diff * litres / 100;
      var per = Math.abs(diff).toFixed(1) + "p a litre";
      head = save >= 0.005
        ? "<p class='cf-val-h'>Save " + money(save) + "</p><p class='cf-val-vs'>" + per + " cheaper than the " + vsTxt + " \u00b7 on " + litres + " L</p>"
        : save <= -0.005
          ? "<p class='cf-val-h more'>" + money(save) + " more</p><p class='cf-val-vs'>" + per + " dearer than the " + vsTxt + " \u00b7 on " + litres + " L</p>"
          : "<p class='cf-val-h no'>Same as the " + vsTxt + "</p>";
    }
    var line = "<p class='cf-val-s'>" + esc(plainName(s)) + " \u00b7 " + fmtPrice(s.price) + "p</p>";
    var avgLine = avg ? "<p class='cf-val-f'>" + (avg.near ? "Average nearby " : "UK average " + esc(avg.label.toLowerCase()) + " ") + fmtPrice(avg.price) + "p</p>" : "";
    out.innerHTML = head + line +
      "<a class='cf-go btnNav' id='cfValGo' href='" + esc(mapsUrl(s)) + "' target='_blank' rel='noopener'>Take me there</a>" + avgLine;
  }
  function setLevel(f) {
    f = Math.max(0, Math.min(1, +f || 0));
    gaugeLevel = Math.round(f * 100) / 100;
    paintValue();
  }
  function bindGauge() {
    var sl = $("cfGauge");
    sl.addEventListener("input", function () { setLevel(Number(sl.value) / 100); });
    root.querySelectorAll(".cf-gm [data-lvl]").forEach(function (b) {
      b.addEventListener("click", function () { setLevel(Number(b.getAttribute("data-lvl"))); });
    });
  }
  function toggleValue() {
    if (valueOpen) { valueOpen = false; paintValue(); return; }
    valueOpen = true;
    if (cheapest) { paintValue(); return; }
    paintValue();
    say("Finding stations\u2026");
    ensurePlace().then(function (p) { return search(p.lat, p.lng, p.label); }).catch(function (err) {
      if (err && err.code === "no-geo") {
        say("Allow location, or type a postcode to find cheap fuel nearby.");
        $("cfPc").focus();
        return;
      }
      say((err && err.message) || "Could not find stations.", "bad");
    });
  }

  function takeMe(ev) {
    if (!cheapest) {
      if (ev) ev.preventDefault();
      say("Finding the cheapest station…");
      ensurePlace().then(function (p) { return search(p.lat, p.lng, p.label); }).then(function () {
        if (cheapest) window.open(mapsUrl(cheapest), "_blank", "noopener");
      }).catch(function (err) {
        if (err && err.code === "no-geo") {
          say("Allow location, or type a postcode to find cheap fuel nearby.");
          $("cfPc").focus();
          return;
        }
        say((err && err.message) || "Could not find stations.", "bad");
      });
    }
  }

  function onKey(ev) {
    if (ev.key === "Escape") closeSheet();
  }

  function boot() {
    injectStyle();
    var f = carFuel();
    if (f === "electric") {
      root.innerHTML = "<p class='cf-kicker'>Fuel</p><p class='cf-empty'>This car is electric, so there is no pump search here.</p>";
      return;
    }
    root.innerHTML =
      "<p class='cf-kicker'>Cheapest " + fuelLabel() + " nearby</p>" +
      "<p class='cf-price' id='cfPrice'>—</p>" +
      "<p class='cf-meta' id='cfMeta'>Not searched yet.</p>" +
      fuelBox() +
      "<div class='cf-rad'>" +
        "<p class='cf-rad-t' id='cfRadT'>Within " + state.miles + (state.miles === 1 ? " mile" : " miles") + "</p>" +
        "<input type='range' id='cfRad' min='1' max='30' step='1' value='" + state.miles + "' aria-label='Search distance in miles' aria-valuetext='Within " + state.miles + " miles'>" +
        "<div class='cf-rad-e' aria-hidden='true'><span>1 mile</span><span>30 miles</span></div>" +
      "</div>" +
      brandBox() +
      "<a class='cf-go btnNav' id='cfGo' target='_blank' rel='noopener' aria-disabled='true'>Take me to the cheapest</a>" +
      "<button type='button' class='cf-valbtn' id='cfValBtn' aria-expanded='false' aria-controls='cfVal'>Best value</button>" +
      "<div class='cf-val' id='cfVal' hidden>" +
        "<div class='cf-fg'>" +
          "<p class='cf-buy'><b id='cfBuyL'>50 L</b> <span id='cfBuyT'>to fill</span></p>" +
          "<input type='range' id='cfGauge' min='0' max='100' step='1' value='100' aria-label='How much of the tank you are filling'>" +
          "<div class='cf-gm'>" + [["0",0],["¼",.25],["½",.5],["¾",.75],["Full",1]].map(function (m) {
            return "<button type='button' data-lvl='" + m[1] + "' style='left:" + (m[1] * 100) + "%' aria-label='" + (m[0] === "0" ? "Nothing" : m[0] === "Full" ? "Full tank" : m[0] + " tank") + "'>" + m[0] + "</button>";
          }).join("") + "</div>" +
        "</div>" +
        "<div id='cfValOut'></div>" +
      "</div>" +
      "<button type='button' class='cf-mapbtn' id='cfMapBtn' disabled>View on map</button>" +
      "<div class='cf-find'><button type='button' id='cfLoc'>Use my location</button></div>" +
      "<div class='cf-pc'><input id='cfPc' type='text' inputmode='text' autocomplete='postal-code' spellcheck='false' placeholder='Or type a postcode' aria-label='Postcode'><button type='button' id='cfPcBtn'>Find</button></div>" +
      "<p class='cf-status' id='cfStatus'></p>" +
      "<details class='cf-more' id='cfMore' hidden><summary id='cfMoreSum'>More nearby</summary><div id='cfList'></div></details>" +
      "<div id='cfSheet' hidden role='dialog' aria-modal='true' aria-labelledby='cfSheetTitle'>" +
        "<div class='cf-sheet-bar'><p id='cfSheetTitle'>Nearby stations</p><button type='button' id='cfSheetClose'>Close</button></div>" +
        "<div id='cfMap' role='application' aria-label='Map of nearby stations'></div>" +
      "</div>";

    // Distance slider (1-30 miles): the label follows the thumb; the search runs once the thumb is let go.
    var rad = $("cfRad"), radT = null;
    rad.addEventListener("input", function () { setMiles(rad.value); });
    rad.addEventListener("change", function () {
      setMiles(rad.value);
      clearTimeout(radT);
      radT = setTimeout(function () { if (last) search(last.lat, last.lng, last.label); }, 120);
    });
    setMiles(state.miles);
    root.querySelectorAll("[data-brand]").forEach(function (b) {
      b.addEventListener("click", function () { pickBrand(b.getAttribute("data-brand")); });
    });
    root.querySelectorAll("[data-fuel]").forEach(function (b) {
      b.addEventListener("click", function () { pickFuel(b.getAttribute("data-fuel")); });
    });
    paintBrands();
    paintFuels();
    $("cfGo").addEventListener("click", takeMe);
    $("cfMapBtn").addEventListener("click", viewMap);
    $("cfValBtn").addEventListener("click", toggleValue);
    bindGauge();
    $("cfSheetClose").addEventListener("click", closeSheet);
    document.addEventListener("keydown", onKey);
    $("cfLoc").addEventListener("click", function () {
      say("Finding your location…");
      locate().then(function (p) { return search(p.lat, p.lng, p.label); }).catch(function (err) {
        say((err && err.message) || "Could not read your location.", "bad");
      });
    });
    $("cfPcBtn").addEventListener("click", function () {
      lookupPostcode($("cfPc").value).then(function (p) { return search(p.lat, p.lng, p.label); }).catch(function (err) {
        say((err && err.message) || "We could not find that postcode.", "bad");
      });
    });
    $("cfPc").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); $("cfPcBtn").click(); }
    });
    if (window.D3Fuel && D3Fuel.fetchAvg) {
      D3Fuel.fetchAvg().then(function (p) {
        window.__t3FuelAvg = p;
        var box = root.querySelector(".cf-fuels");
        if (!box) return;
        box.outerHTML = fuelBox();
        root.querySelectorAll("[data-fuel]").forEach(function (b) {
          b.addEventListener("click", function () { pickFuel(b.getAttribute("data-fuel")); });
        });
        paintFuels();
      }).catch(function () {});
    }
    // Home fuel shortcut (fuel.html?go=1): search straight away from here; if location is refused, use the postcode box.
    if (/[?&]go=1/.test(location.search)) {
      say("Finding your location…");
      locate().then(function (p) { return search(p.lat, p.lng, p.label); }).catch(function () {
        say("Location is off. Type a postcode to find cheap fuel nearby.");
        root.classList.add("cf-pcfirst");
        try { $("cfPc").focus(); } catch (e) {}
      });
    }
  }

  boot();
})();
