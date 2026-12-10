/* Trac3: hands journeys recorded by the phone (native TrackService: Bluetooth auto / manual / saved after Android closed
   Trac3) into the Drive diary store gt.driveLog. Pure ingest() for tests; the app shim calls D3JIngest.pull(TR).
   Two steps so nothing is lost: peekJourneys -> save to gt.driveLog -> ackJourneys(ids). Older apps: takeJourneys. */
(function (root) {
  var KEY = "gt.driveLog";
  function norm(p) { return String(p || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  /* list: current gt.driveLog; incoming: native journeys; plate: selected car (for untagged ones).
     Returns {list, ids (every incoming id now in the list), added}. Already-saved ids (also inside merged entries' ids[]) are skipped. */
  function ingest(list, incoming, plate) {
    list = Array.isArray(list) ? list.slice() : [];
    var have = {}, ids = [], added = 0;
    list.forEach(function (t) { if (!t) return; have[t.id] = 1; (t.ids || []).forEach(function (x) { have[x] = 1; }); });
    (incoming || []).forEach(function (j) {
      if (!j || !j.id || !(+j.when > 0)) return;
      ids.push(String(j.id));
      if (have[j.id]) return;
      var t = Object.assign({}, j);
      t.plate = norm(t.plate) || norm(plate) || "";
      if (!Array.isArray(t.pts)) t.pts = [];
      list.push(t); have[t.id] = 1; added++;
    });
    list.sort(function (a, b) { return ((b && b.when) || 0) - ((a && a.when) || 0); });
    return { list: list.slice(0, 500), ids: ids, added: added };
  }
  function curPlate(ls) { try { var g = JSON.parse(ls.getItem("gt.garage") || "null"); return norm(((g && g.cars && (g.cars[g.i] || g.cars[0])) || {}).plate); } catch (e) { return ""; } }
  async function pull(TR, ls) {
    ls = ls || root.localStorage;
    if (!TR) return 0;
    var two = typeof TR.peekJourneys === "function" && typeof TR.ackJourneys === "function";
    var r = await (two ? TR.peekJourneys() : TR.takeJourneys()), js = (r && r.journeys) || [];
    if (!js.length) return 0;
    var list = []; try { list = JSON.parse(ls.getItem(KEY) || "[]") || []; } catch (e) {}
    var out = ingest(list, js, curPlate(ls));
    ls.setItem(KEY, JSON.stringify(out.list));
    if (two && out.ids.length) await TR.ackJourneys({ ids: out.ids });
    return out.added;
  }
  var api = { ingest: ingest, pull: pull };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.D3JIngest = api;
})(typeof window !== "undefined" ? window : this);
