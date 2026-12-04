/* Trac3 route "Fuel stop": cheapest station from about halfway along a route onwards, a short detour off the line.
   Pure maths, no network (route-fuelstop.js does the fetching). Geometry = GeoJSON coords [lon,lat] from OSRM.
   Detour estimate (before the exact OSRM check): 2 x distance off the route x 1.3 road factor.
   Saving vs UK average = (average - price) x litres / 100 - detour fuel (detour miles x 4.54609 / mpg x price / 100). */
(function(root){
  var R = 3958.7613, ROAD = 1.3, L_PER_GAL = 4.54609;
  function rad(d){ return d * Math.PI / 180; }
  function hav(aLat, aLng, bLat, bLng){
    var dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function cum(coords){
    var c = [0];
    for (var i = 1; i < coords.length; i++) c.push(c[i - 1] + hav(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]));
    return c;
  }
  function pointAt(coords, c, miles){
    var total = c[c.length - 1];
    if (miles <= 0) return { lat: coords[0][1], lng: coords[0][0] };
    if (miles >= total) { var e = coords[coords.length - 1]; return { lat: e[1], lng: e[0] }; }
    var i = 1; while (i < c.length - 1 && c[i] < miles) i++;
    var seg = c[i] - c[i - 1], t = seg > 0 ? (miles - c[i - 1]) / seg : 0;
    return { lat: coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t, lng: coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t };
  }
  /* Query points from halfway to just before the end. Spacing is kept so circles of radius r cover a corridor of half-width `corridor`:
     spacing <= 2 * sqrt(r^2 - corridor^2). Capped at maxSamples requests (the Worker allows 20 a minute), widening r on long trips. */
  function samplePoints(coords, c, o){
    o = o || {};
    var corridor = o.corridor || 2, maxN = o.maxSamples || 10, minSpace = o.minSpacing || 6;
    var total = c[c.length - 1], from = total * (o.from == null ? 0.5 : o.from), to = total * (o.to == null ? 0.97 : o.to);
    var span = Math.max(0, to - from);
    var n = Math.max(1, Math.min(maxN, Math.ceil(span / minSpace)));
    var spacing = span / n;
    var radius = Math.ceil(Math.sqrt(Math.pow(spacing / 2, 2) + corridor * corridor) * 2) / 2;
    radius = Math.max(3, Math.min(30, radius));
    var pts = [];
    for (var k = 0; k < n; k++) { var at = from + spacing * (k + 0.5); var p = pointAt(coords, c, at); p.at = at; pts.push(p); }
    return { points: pts, radius: radius, spacing: spacing };
  }
  /* Nearest point on the polyline to (lat,lng): {off: straight-line miles, at: miles along the route} */
  function nearest(coords, c, lat, lng){
    var best = { off: Infinity, at: 0 }, k = Math.cos(rad(lat));
    for (var i = 1; i < coords.length; i++) {
      var ax = (coords[i - 1][0] - lng) * k, ay = coords[i - 1][1] - lat, bx = (coords[i][0] - lng) * k, by = coords[i][1] - lat;
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
      var px = ax + dx * t, py = ay + dy * t, d = Math.sqrt(px * px + py * py) * 69.0933;
      if (d < best.off) best = { off: d, at: c[i - 1] + (c[i] - c[i - 1]) * t };
    }
    return best;
  }
  /* stations from all the sample queries -> unique, from `fromFrac` of the route onwards, within maxOff miles of the line */
  function candidates(stations, coords, c, o){
    o = o || {};
    var total = c[c.length - 1], seen = {}, out = [];
    (stations || []).forEach(function(s){
      if (!s || !(+s.price > 0) || s.lat == null || s.lng == null || s.stale) return;
      var key = s.id != null ? "i" + s.id : (+s.lat).toFixed(5) + "," + (+s.lng).toFixed(5);
      if (seen[key]) return; seen[key] = 1;
      var n = nearest(coords, c, +s.lat, +s.lng);
      var frac = total > 0 ? n.at / total : 0;
      if (frac < (o.fromFrac == null ? 0.5 : o.fromFrac) || n.off > (o.maxOff || 2)) return;
      out.push({ s: s, off: n.off, at: n.at, frac: frac, detour: 2 * n.off * ROAD });
    });
    return out;
  }
  function score(price, avg, litres, mpg, detourMiles){
    var saving = (avg - price) * litres / 100;
    var cost = Math.max(0, detourMiles) * L_PER_GAL / mpg * price / 100;
    return { saving: saving, detourCost: cost, net: saving - cost };
  }
  function rank(cands, avg, litres, mpg){
    cands.forEach(function(x){ var r = score(+x.s.price, avg, litres, mpg, x.detour); x.saving = r.saving; x.detourCost = r.detourCost; x.net = r.net; });
    return cands.slice().sort(function(a, b){ return b.net - a.net || a.s.price - b.s.price; });
  }
  function mapsUrl(start, stop, end){
    function ll(p){ return (+p.lat).toFixed(6) + "," + (+(p.lon != null ? p.lon : p.lng)).toFixed(6); }
    return "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(ll(start)) + "&destination=" + encodeURIComponent(ll(end)) +
      "&waypoints=" + encodeURIComponent(ll(stop)) + "&travelmode=driving";
  }
  function mean(list){ var s = 0; list.forEach(function(x){ s += +x; }); return list.length ? s / list.length : 0; }
  var api = { hav: hav, cum: cum, pointAt: pointAt, samplePoints: samplePoints, nearest: nearest, candidates: candidates, score: score, rank: rank, mapsUrl: mapsUrl, mean: mean, ROAD: ROAD };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.D3FuelStop = api;
})(typeof window !== "undefined" ? window : this);
