/* Route page "Fuel stop": cheapest fuel from about halfway on, a short detour off the route (maths in fuel-stop-lib.js).
   Free and keyless: Worker /fuel near sample points along the route line the planner already has (OSRM geometry),
   OSRM again for the exact detour of the best few. National average: /fuel-avg, else prices.json, else the stations found. */
(function () {
  "use strict";
  var FS = window.D3FuelStop, V = window.D3FuelValue;
  if (!FS || !V) return;
  var OSRM = "https://router.project-osrm.org/route/v1/driving/";
  var T = { trip: null, busy: false, marker: null };
  window.FuelStop = T;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function gbp(n) { return "\u00a3" + Math.abs(+n || 0).toFixed(2); }
  function proxy() { return (window.MOT_PROXY || "https://dipstick-mot.chris-pearson-testing.workers.dev").replace(/\/+$/, ""); }

  // Wrap the planner's route() once more to remember start, end and geometry for the trip on screen.
  var _route = window.route;
  if (typeof _route === "function") {
    window.route = async function (a, b) {
      var r = await _route.apply(this, arguments);
      T.trip = r && r.geo && r.geo.coordinates ? { a: a, b: b, coords: r.geo.coordinates, miles: r.miles, secs: r.secs } : null;
      clearOut();
      paintShell();
      return r;
    };
  }

  function carObj() { return V.curCar() || {}; }
  function family() {
    var f = String(carObj().fuel || (window.car && window.car.fuel) || "").toLowerCase();
    if (/electric|\bev\b/.test(f) && !/hybrid|phev/.test(f)) return "electric";
    return /diesel/.test(f) ? "diesel" : "petrol";
  }
  function grade() {
    var fam = family(), pref = "";
    try { pref = String(localStorage.getItem("gt.fuelPref") || ""); if (pref.charAt(0) === "{") pref = JSON.parse(pref).grade || ""; } catch (e) {}
    pref = pref.toLowerCase();
    var petrol = { e10: 1, e5: 1 }, diesel = { b7: 1, sdv: 1, b10: 1, hvo: 1 };
    if (fam === "petrol" && petrol[pref]) return pref;
    if (fam === "diesel" && diesel[pref]) return pref;
    return fam === "diesel" ? "b7" : "e10";
  }
  var LABEL = { e10: "unleaded", e5: "super unleaded", b7: "diesel", sdv: "premium diesel", b10: "B10 diesel", hvo: "HVO" };
  function mpg() {
    var o = parseFloat(($("mpgOverride") || {}).value), c = carObj();
    return o > 0 ? o : (+c.mpg > 0 ? +c.mpg : (window.car && +window.car.mpg > 0 ? +window.car.mpg : V.defaultMpg(family())));
  }
  function tripShown() {
    var t = window.lastTrip;
    return !!(T.trip && t && Math.abs((t.oneMiles || t.miles) - T.trip.miles) < 0.05);
  }

  function css() {
    if ($("fsCss")) return;
    var s = document.createElement("style"); s.id = "fsCss";
    s.textContent =
      "#fsCard{background:#141416;border:1px solid #2a2a2e;border-radius:18px;padding:14px;margin:0 0 12px}#fsCard.hide{display:none}" +
      "#fsBtn{display:block;width:100%;min-height:50px;border:1px solid var(--accent);border-radius:16px;background:rgba(var(--accent-rgb),.12);color:var(--accent);font:inherit;font-size:16px;font-weight:700;cursor:pointer}" +
      "#fsBtn[aria-busy='true']{opacity:.6}" +
      "#fsOut{margin-top:10px}#fsOut:empty{display:none}" +
      "#fsOut .fsh{margin:0 0 2px;font-size:28px;font-weight:800;line-height:1.1;color:var(--accent)}#fsOut .fsh.no{font-size:20px;color:#f2f2f2}" +
      "#fsOut .fss{margin:0;font-size:15px;font-weight:650;color:#f2f2f2}" +
      "#fsOut .fsm{margin:4px 0 0;font-size:14px;color:#c7c7cc}" +
      "#fsOut .fsf{margin:8px 0 0;font-size:12px;color:#8a8a8e}" +
      "#fsOut .fsg{display:block;width:100%;box-sizing:border-box;margin-top:12px;border-radius:16px;padding:14px 16px;font-size:16px;font-weight:700;background:#14532d;color:#fff;text-align:center;text-decoration:none}";
    document.head.appendChild(s);
  }
  function ensureCard() {
    if ($("fsCard")) return $("fsCard");
    var anchor = $("compareCard") || $("setFold"); if (!anchor) return null;
    css();
    var c = document.createElement("div"); c.id = "fsCard"; c.className = "hide";
    c.innerHTML = "<button type='button' id='fsBtn'>Fuel stop</button><div id='fsOut' aria-live='polite'></div>";
    anchor.parentNode.insertBefore(c, anchor);
    $("fsBtn").addEventListener("click", run);
    return c;
  }
  function paintShell() {
    var c = ensureCard(); if (!c) return;
    var res = $("result");
    if (res && res.parentNode && c.previousSibling !== res) res.parentNode.insertBefore(c, res.nextSibling); // straight under the route result
    c.className = (tripShown() && family() !== "electric") ? "" : "hide";
  }
  function clearOut() { var o = $("fsOut"); if (o) o.innerHTML = ""; if (T.marker) { try { T.marker.remove(); } catch (e) {} T.marker = null; } }
  function say(html) { $("fsOut").innerHTML = html; }

  async function fetchJSON(url, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 12000) : 0;
    try { var r = await fetch(url, ctl ? { signal: ctl.signal } : undefined); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    finally { if (t) clearTimeout(t); }
  }
  async function nationalAvg(g, stations) {
    var alias = { e10: "petrol_ppl", b7: "diesel_ppl" };
    function pick(j) { var v = +(j && (j[g + "_ppl"] || (alias[g] && j[alias[g]]))); return v > 0 ? v : 0; }
    try { var v = pick(await fetchJSON(proxy() + "/fuel-avg", 8000)); if (v) return { v: v, src: "UK average (gov daily)" }; } catch (e) {}
    try { var v2 = pick(await fetchJSON("prices.json?t=" + Date.now(), 8000)); if (v2) return { v: v2, src: "UK average (prices.json)" }; } catch (e) {}
    return { v: FS.mean(stations.map(function (s) { return s.price; })), src: "average of stations on this route" };
  }
  async function viaDetour(a, s, b, t) {
    try {
      var j = await fetchJSON(OSRM + a.lon + "," + a.lat + ";" + (+s.lng).toFixed(6) + "," + (+s.lat).toFixed(6) + ";" + b.lon + "," + b.lat + "?overview=false", 10000);
      var r = j && j.code === "Ok" && j.routes && j.routes[0]; if (!r) return null;
      return { miles: Math.max(0, r.distance / 1609.34 - t.miles), mins: Math.max(0, Math.round((r.duration - t.secs) / 60)) };
    } catch (e) { return null; }
  }

  async function run() {
    var t = T.trip; if (!t || T.busy) return;
    T.busy = true; var btn = $("fsBtn"); btn.setAttribute("aria-busy", "true"); btn.textContent = "Looking along the route\u2026";
    clearOut();
    try {
      var c = FS.cum(t.coords), total = c[c.length - 1];
      if (total < 5) { say("<p class='fsm'>Too short for a fuel stop.</p>"); return; }
      var g = grade(), sp = FS.samplePoints(t.coords, c);
      var got = await Promise.all(sp.points.map(function (p) {
        return fetchJSON(proxy() + "/fuel?lat=" + p.lat.toFixed(5) + "&lng=" + p.lng.toFixed(5) + "&miles=" + sp.radius + "&fuel=" + g, 15000)
          .then(function (j) { return (j && j.stations) || []; }).catch(function () { return null; });
      }));
      var ok = got.filter(function (x) { return x; });
      if (!ok.length) { say("<p class='fsm'>Could not reach the fuel prices. Try again.</p>"); return; }
      var all = [].concat.apply([], ok);
      var cands = FS.candidates(all, t.coords, c);
      if (!cands.length) { say("<p class='fsm'>No " + LABEL[g] + " stations within 2 miles of the route from halfway on.</p>"); return; }
      var avg = await nationalAvg(g, all);
      var tank = V.tankSize(carObj()), L = V.readLitres(tank), m = mpg();
      var ranked = FS.rank(cands, avg.v, L, m).slice(0, 3);
      // exact detour for the best few: start -> station -> end vs start -> end (same free OSRM router)
      var exact = await Promise.all(ranked.map(function (x) { return viaDetour(t.a, x.s, t.b, t); }));
      ranked.forEach(function (x, i) {
        var e = exact[i];
        x.detourMiles = e ? e.miles : x.detour; x.detourMins = e ? e.mins : Math.round(x.detour / 25 * 60); x.exact = !!e;
        var r = FS.score(+x.s.price, avg.v, L, m, x.detourMiles); x.saving = r.saving; x.detourCost = r.detourCost; x.net = r.net;
      });
      ranked.sort(function (a, b) { return b.net - a.net || a.s.price - b.s.price; });
      var best = ranked[0];
      if (!(best.net > 0.005)) {
        say("<p class='fsh no'>Not worth a stop</p><p class='fsm'>The detour costs more than you would save.</p><p class='fsf'>" + esc(LABEL[g]) + " \u00b7 " + avg.v.toFixed(1) + "p " + esc(avg.src) + "</p>");
        return;
      }
      var s = best.s, name = (String(s.brand || "Station").trim() || "Station") + (s.postcode ? ", " + s.postcode : "");
      var url = FS.mapsUrl(t.a, s, t.b);
      say("<p class='fsh'>Save " + gbp(best.net) + "</p>" +
        "<p class='fss'>" + esc(name) + " \u00b7 " + (+s.price).toFixed(1) + "p</p>" +
        "<p class='fsm'>" + Math.round(best.frac * 100) + "% of the way \u00b7 detour " + best.detourMiles.toFixed(1) + " mi, +" + best.detourMins + " min</p>" +
        "<a class='fsg' id='fsGo' href='" + esc(url) + "' target='_blank' rel='noopener'>Take me there</a>" +
        "<p class='fsf'>" + L + " L " + esc(LABEL[g]) + " vs " + avg.v.toFixed(1) + "p " + esc(avg.src) + ", after " + gbp(best.detourCost) + " detour fuel" + (best.exact ? "" : ". Detour estimated") + "</p>");
      try {
        if (window.map && window.maplibregl) {
          T.marker = new maplibregl.Marker({ color: "#14532d" }).setLngLat([+s.lng, +s.lat]).addTo(window.map);
        }
      } catch (e) {}
      T.last = { best: best, avg: avg, litres: L, grade: g, mpg: m, url: url, radius: sp.radius, queries: sp.points.length, candidates: cands.length };
    } catch (err) {
      say("<p class='fsm'>" + esc((err && err.message) || "Could not find a fuel stop.") + "</p>");
    } finally {
      T.busy = false; btn.removeAttribute("aria-busy"); btn.textContent = "Fuel stop";
    }
  }

  // Show the card once a route is on screen (and re-check after the page's own repaint, e.g. car or favourite changes).
  document.addEventListener("click", function () { setTimeout(paintShell, 60); });
  window.addEventListener("load", function () { ensureCard(); paintShell(); });
})();
