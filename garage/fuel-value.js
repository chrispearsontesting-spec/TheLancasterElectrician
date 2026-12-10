/* Trac3 "Best value" fuel stop: which nearby station is really worth driving to.
   net saving (£) = (reference price - candidate price) x litres / 100  -  extra trip fuel cost
   reference     = the nearest station in the results (you would fill up there anyway)
   extra miles   = 2 x (candidate road miles - reference road miles)   [there and back]
   road miles    = straight-line miles x 1.3 (typical UK road winding)
   trip fuel     = extra miles x 4.54609 / mpg  litres  x candidate price (p/L) / 100
   time          = road miles / average speed (22 mph under 5 mi, 30 mph under 15 mi, else 38 mph)
   No network calls, no keys. Prices are pence per litre. */
(function(root){
  var ROAD = 1.3, LITRE_PER_GALLON = 4.54609, DEFAULT_LITRES = 40;
  function haversine(aLat, aLng, bLat, bLng){
    var R = 3958.7613, r = function(d){ return d * Math.PI / 180; };
    var dLat = r(bLat - aLat), dLng = r(bLng - aLng);
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function roadMiles(s, from){
    var d = (from && s && isFinite(s.lat) && isFinite(s.lng) && s.lat != null && s.lng != null) ? haversine(from.lat, from.lng, +s.lat, +s.lng) : +(s && s.distance) || 0;
    return d * ROAD;
  }
  function minutes(miles){
    var mph = miles < 5 ? 22 : miles < 15 ? 30 : 38;
    return Math.max(1, Math.round(miles / mph * 60));
  }
  function defaultMpg(family){ return family === "diesel" ? 45 : 40; }
  function round2(n){ return Math.round(n * 100) / 100; }
  /* stations: [{price,lat,lng,distance,stale,...}], from: {lat,lng}, opts: {litres, mpg}
     returns {ref, best, net, worth, saving, tripCost, extraMiles, miles, mins, litres, mpg, all:[...]} or null */
  function best(stations, from, opts){
    opts = opts || {};
    var list = (stations || []).filter(function(s){ return s && +s.price > 0; });
    if (!list.length) return null;
    var litres = +opts.litres > 0 ? +opts.litres : DEFAULT_LITRES;
    var mpg = +opts.mpg > 0 ? +opts.mpg : defaultMpg(opts.family);
    var rows = list.map(function(s){ return { s: s, miles: roadMiles(s, from) }; });
    var ref = rows.slice().sort(function(a, b){ return a.miles - b.miles; })[0];
    rows.forEach(function(r){
      r.extraMiles = Math.max(0, 2 * (r.miles - ref.miles));
      r.saving = (+ref.s.price - +r.s.price) * litres / 100;
      r.tripCost = r.extraMiles * LITRE_PER_GALLON / mpg * (+r.s.price) / 100;
      r.net = r.saving - r.tripCost;
      r.mins = minutes(r.miles);
    });
    var fresh = rows.filter(function(r){ return !r.s.stale; });
    var pool = fresh.length ? fresh : rows;
    var top = pool.slice().sort(function(a, b){ return b.net - a.net || a.miles - b.miles; })[0];
    return {
      ref: ref.s, best: top.s, net: round2(top.net), worth: top !== ref && top.net > 0.005,
      saving: round2(top.saving), tripCost: round2(top.tripCost), extraMiles: Math.round(top.extraMiles * 10) / 10,
      miles: Math.round(top.miles * 10) / 10, mins: top.mins, litres: litres, mpg: mpg, isRef: top === ref
    };
  }
  /* ---- Tank size: no UK plate API returns it (DVLA VES and DVSA MOT history do not), so it is an optional field on the car.
     Unknown = 50 L. Asked once (tankAsked). Litres chosen on the gauge are remembered in gt.fuelLitres. ---- */
  var DEFAULT_TANK = 50;
  function tankOf(car){ var n = +(car && (car.tank || car.tankL || car.tankLitres || car.fuelTank)); return n >= 10 && n <= 200 ? Math.round(n) : 0; }
  /* No tank figure saved: a rough size from the engine (cc) and type, so the saving is close enough until it's set. */
  function tankGuess(car){
    if (!car) return 0;
    var cc = +(car.engine || car.cc || 0), f = String(car.fuel || "").toLowerCase(), t = String(car.vtype || car.type || car.bodyType || "").toLowerCase();
    if (/electric/.test(f)) return 0;
    if (/van|n1|pick/.test(t)) return 75;
    if (!(cc > 0)) return 0;
    return cc < 1100 ? 40 : cc < 1500 ? 45 : cc < 1900 ? 52 : cc < 2600 ? 60 : cc < 3600 ? 68 : 80;
  }
  function tankSize(car){ return tankOf(car) || tankGuess(car) || DEFAULT_TANK; }
  /* Fill slider: litres = fraction of the tank x tank size; saving (pounds) = litres x (comparison p/L - station p/L) / 100. */
  function fillLitres(frac, tank){ frac = Math.max(0, Math.min(1, +frac || 0)); return Math.round(frac * (+tank || 0)); }
  function fillSaving(litres, refPpl, stationPpl){ return Math.round((+litres || 0) * ((+refPpl || 0) - (+stationPpl || 0))) / 100; }
  function clampLitres(l, tank){ l = Math.round(+l); if (!(l >= 0)) l = 0; return Math.min(l, tank); }
  function garageStore(){ try { var g = JSON.parse(localStorage.getItem("gt.garage") || "null"); return g && g.cars ? g : null; } catch (e) { return null; } }
  function curCar(){ var g = garageStore(); return g ? (g.cars[g.i] || g.cars[0] || null) : null; }
  function patchCar(fn){
    var g = garageStore(); if (!g) return false;
    var c = g.cars[g.i] || g.cars[0]; if (!c) return false;
    fn(c); try { localStorage.setItem("gt.garage", JSON.stringify(g)); return true; } catch (e) { return false; }
  }
  function saveTank(n){ n = Math.round(+n); if (!(n >= 10 && n <= 200)) return false; return patchCar(function(c){ c.tank = String(n); c.tankAsked = 1; }); }
  function skipTank(){ return patchCar(function(c){ c.tankAsked = 1; }); }
  function readLitres(tank){ var v = 0; try { v = +localStorage.getItem("gt.fuelLitres") || 0; } catch (e) {} return v >= 1 ? clampLitres(v, tank) : tank; }
  function saveLitres(n){ try { localStorage.setItem("gt.fuelLitres", String(Math.round(n))); } catch (e) {} }
  function fracLabel(f){
    var t = [[0, "Empty"], [0.25, "\u00bc tank"], [0.5, "\u00bd tank"], [0.75, "\u00be tank"], [1, "Full tank"]];
    for (var i = 0; i < t.length; i++) if (Math.abs(f - t[i][0]) < 0.02) return t[i][1];
    return Math.round(f * 100) + "% of tank";
  }
  var api = { DEFAULT_TANK: DEFAULT_TANK, tankOf: tankOf, tankSize: tankSize, tankGuess: tankGuess, fillLitres: fillLitres, fillSaving: fillSaving, clampLitres: clampLitres, curCar: curCar, saveTank: saveTank, skipTank: skipTank, readLitres: readLitres, saveLitres: saveLitres, fracLabel: fracLabel, best: best, haversine: haversine, roadMiles: roadMiles, minutes: minutes, defaultMpg: defaultMpg, ROAD: ROAD, DEFAULT_LITRES: DEFAULT_LITRES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.D3FuelValue = api;
})(typeof window !== "undefined" ? window : this);
