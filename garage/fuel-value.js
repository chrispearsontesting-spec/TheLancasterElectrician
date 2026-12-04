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
  var api = { best: best, haversine: haversine, roadMiles: roadMiles, minutes: minutes, defaultMpg: defaultMpg, ROAD: ROAD, DEFAULT_LITRES: DEFAULT_LITRES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.D3FuelValue = api;
})(typeof window !== "undefined" ? window : this);
