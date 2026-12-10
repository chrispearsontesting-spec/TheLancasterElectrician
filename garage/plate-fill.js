/* DVLA vehicle record via the garage server's /ves route (free). One request per plate per minute, shared by the
   Add car lookup and Populate details. */
(function () {
  var memo = {};
  window.d3Ves = function (plate) {
    var raw = String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), p = String(window.MOT_PROXY || "").replace(/\/$/, "");
    if (!raw || !p) return Promise.resolve(null);
    var m = memo[raw];
    if (m && Date.now() - m.t < 60000) return m.p;
    var pr = fetch(p + "/ves?plate=" + encodeURIComponent(raw)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    memo[raw] = { t: Date.now(), p: pr };
    return pr;
  };
  function title(s) { s = String(s || "").trim(); return s.length <= 3 ? s.toUpperCase() : s.toLowerCase().replace(/(^|[\s-])([a-z])/g, function (a, b, c) { return b + c.toUpperCase(); }); }
  function fuelOf(f) { f = String(f || "").toLowerCase(); return /diesel/.test(f) ? "diesel" : /electric|bev/.test(f) ? "electric" : /hybrid|phev/.test(f) ? "hybrid" : /petrol|gasoline/.test(f) ? "petrol" : ""; }
  /* DVLA reply -> the same shape as the MOT lookup (no model: DVLA doesn't give it). */
  window.d3VesInfo = function (v, raw) {
    if (!v || !v.make) return null;
    var mk = title(v.make), mot = String(v.motExpiryDate || "").slice(0, 10);
    return { name: mk, make: mk, model: "", fuel: fuelOf(v.fuelType), year: +v.yearOfManufacture || null, mot: mot, plate: raw, engine: +v.engineCapacity || null, src: "dvla", odometer: "", odometerDate: "", odometerUnit: "mi" };
  };
})();
window.fillFromPlate = function (plate, done) {
  var raw = String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!raw || !window.fetchMotVehicle) {
    if (done) done(null);
    return;
  }
  window.fetchMotVehicle(raw).then(function (info) {
    if (!info || !info.ok || !info.name) {
      // Backup: the DVLA record (make, year, engine, fuel) when there's no MOT history yet or that lookup fails.
      window.d3Ves(raw).then(function (v) {
        var d = window.d3VesInfo(v, raw);
        if (done) done(d);
      });
      return;
    }
    var exp = "";
    var tests = info.tests || [];
    var i, t, e;
    for (i = 0; i < tests.length; i++) {
      t = tests[i];
      e = t.expiryDate || t.motTestExpiryDate || t.expirydate;
      if (e) {
        exp = String(e).slice(0, 10);
        break;
      }
    }
    var fuel = String(info.fuel || "").toLowerCase();
    if (/diesel/.test(fuel)) fuel = "diesel";
    else if (/electric|electricity|bev/.test(fuel)) fuel = "electric";
    else if (/hybrid|phev/.test(fuel)) fuel = "hybrid";
    else if (/petrol|gasoline/.test(fuel)) fuel = "petrol";
    else fuel = "";
    var latest=tests.slice().sort(function(a,b){return String(b.completedDate||"").localeCompare(String(a.completedDate||""))})[0]||{};
    if (done) done({
      name: info.name,
      fuel: fuel,
      year: info.year,
      mot: exp,
      plate: raw,
      engine: info.engine,
      make: info.make,
      model: info.model,
      odometer: latest.odometerValue||"",
      odometerDate: String(latest.completedDate||"").slice(0,10),
      odometerUnit: latest.odometerUnit||"mi"
    });
  });
};
window.applyPlateFields = function (info, ids) {
  if (!info) return;
  ids = ids || {};
  var nameEl = ids.name && document.getElementById(ids.name);
  var fuelEl = ids.fuel && document.getElementById(ids.fuel);
  var motEl = ids.mot && document.getElementById(ids.mot);
  var statusEl = ids.status && document.getElementById(ids.status);
  if (nameEl && info.name) nameEl.value = info.name;
  if (fuelEl && info.fuel) {
    var opt = fuelEl.querySelector('option[value="' + info.fuel + '"]');
    if (opt) fuelEl.value = info.fuel;
  }
  if (motEl && info.mot && !motEl.value) motEl.value = info.mot;
  if (statusEl && info.name) statusEl.textContent = info.name;
};
window.bindPlateField = function (ids) {
  var el = document.getElementById(ids.plate);
  if (!el) return;
  var t;
  function run() {
    window.fillFromPlate(el.value, function (info) {
      window.applyPlateFields(info, ids);
    });
  }
  el.addEventListener("blur", run);
  el.addEventListener("change", run);
  el.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      run();
    }
  });
  el.addEventListener("input", function () {
    clearTimeout(t);
    t = setTimeout(run, 600);
  });
};
