/* Trac3 saved places: up to 5 places with a short label (e.g. Work, Home).
   Stored in gt.savedPlaces.v1 = [{"label":"Work","address":"..."}]. Typing a label in a Route costs From/To box shows the saved place
   at the top of the suggestions (place-suggest.js). Manage: small "Saved places" row in Settings (home), or "Save this place…" at the
   bottom of the Route costs suggestions. Off: gt.savedPlaces = "off". */
(function () {
  "use strict";
  var KEY = "gt.savedPlaces.v1", MAX = 5;
  function off() { try { return localStorage.getItem("gt.savedPlaces") === "off"; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function all() { try { var a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return x && x.label && x.address; }).slice(0, MAX) : []; } catch (e) { return []; } }
  function store(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX))); return true; } catch (e) { return false; } }
  function match(q) {
    q = String(q || "").trim().toLowerCase(); if (!q || off()) return [];
    var a = all(), starts = a.filter(function (s) { return String(s.label).toLowerCase().indexOf(q) === 0; });
    return starts;
  }
  function css() {
    if (document.getElementById("spCss")) return;
    var s = document.createElement("style"); s.id = "spCss";
    s.textContent =
      ".sp-hit .sp-addr{color:#9aa3b0;font-size:12px;display:block;margin-top:2px}" +
      ".sp-save{color:var(--accent,#7dd3fc) !important;font-size:13px !important;font-weight:650}" +
      ".spBack{position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:9999;display:flex;align-items:flex-end;justify-content:center;padding:14px}" +
      ".spPanel{width:100%;max-width:452px;max-height:88vh;overflow:auto;background:#141416;border:1px solid #2a2a2e;border-radius:18px;padding:14px;color:#f2f2f2;font-family:-apple-system,BlinkMacSystemFont,sans-serif;box-sizing:border-box}" +
      ".spPanel h3{margin:0 0 10px;font-size:17px}" +
      ".spRow{border-top:1px solid rgba(255,255,255,.1);padding:10px 0}.spRow:first-of-type{border-top:0}" +
      ".spRow .spTop{display:flex;align-items:center;gap:8px}.spRow b{font-size:15px}.spRow .spA{display:block;color:#9aa3b0;font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".spRow .spTop div{flex:1;min-width:0}" +
      ".spPanel button.spB{border:1px solid rgba(255,255,255,.14);background:#1c1c1e;color:#f2f2f2;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;font-weight:650}" +
      ".spPanel label{display:block;color:#9aa3b0;font-size:12px;margin:8px 0 4px}" +
      ".spPanel input{width:100%;box-sizing:border-box;background:#171a20;border:1px solid rgba(255,255,255,.12);color:#f2f2f2;border-radius:12px;padding:11px;font-size:16px}" +
      ".spActs{display:flex;gap:8px;margin-top:12px}.spActs button{flex:1}" +
      ".spPanel .spAdd{width:100%;margin-top:10px;color:var(--accent,#7dd3fc) !important}" +
      ".spPanel .spDone{width:100%;margin-top:8px}" +
      ".spErr{color:#e7b1a0;font-size:12px;margin:6px 0 0;min-height:14px}" +
      ".spSetRow{display:flex;align-items:center;justify-content:space-between;width:100%;background:none;border:0;border-top:1px solid rgba(255,255,255,.08);color:inherit;font:inherit;font-size:15px;padding:12px 2px;cursor:pointer;text-align:left}" +
      ".spSetRow span:last-child{color:#8b8b8b;font-size:13px}";
    document.head.appendChild(s);
  }
  function panel(html) {
    css();
    var back = document.createElement("div"); back.className = "spBack";
    back.innerHTML = "<div class='spPanel' role='dialog' aria-modal='true'>" + html + "</div>";
    document.body.appendChild(back);
    back.addEventListener("mousedown", function (e) { if (e.target === back) back.remove(); });
    return back;
  }
  function form(back, idx, presetAddr) {
    var a = all(), s = idx >= 0 ? a[idx] : { label: "", address: presetAddr || "" };
    back.querySelector(".spPanel").innerHTML = "<h3>" + (idx >= 0 ? "Edit place" : "Save a place") + "</h3>" +
      "<label for='spLabel'>Short name</label><input id='spLabel' maxlength='16' placeholder='e.g. Work' value='" + esc(s.label) + "'>" +
      "<label for='spAddr'>Address or place</label><input id='spAddr' maxlength='120' placeholder='Address or postcode' value='" + esc(s.address) + "'>" +
      "<p class='spErr' id='spErr'></p>" +
      "<div class='spActs'><button type='button' class='spB' id='spCancel'>Cancel</button><button type='button' class='spB' id='spOk'>Save</button></div>";
    back.querySelector("#spCancel").onclick = function () { if (back._manage) manage(back); else back.remove(); };
    back.querySelector("#spOk").onclick = function () {
      var l = back.querySelector("#spLabel").value.trim(), ad = back.querySelector("#spAddr").value.trim();
      if (!l || !ad) { back.querySelector("#spErr").textContent = "Add a short name and an address."; return; }
      var list = all(), dup = -1;
      list.forEach(function (x, i) { if (x.label.toLowerCase() === l.toLowerCase()) dup = i; });
      if (dup >= 0 && dup !== idx) list[dup] = { label: l, address: ad };
      else if (idx >= 0) list[idx] = { label: l, address: ad };
      else { if (list.length >= MAX) { back.querySelector("#spErr").textContent = "You can save up to " + MAX + " places."; return; } list.push({ label: l, address: ad }); }
      store(list);
      if (back._manage) manage(back); else back.remove();
    };
  }
  function manage(back) {
    back = back && back.isConnected ? back : panel("");
    back._manage = true;
    var a = all();
    back.querySelector(".spPanel").innerHTML = "<h3>Saved places</h3>" +
      (a.length ? a.map(function (s, i) {
        return "<div class='spRow'><div class='spTop'><div><b>" + esc(s.label) + "</b><span class='spA'>" + esc(s.address) + "</span></div>" +
          "<button type='button' class='spB' data-edit='" + i + "'>Edit</button><button type='button' class='spB' data-del='" + i + "' aria-label='Delete " + esc(s.label) + "'>Delete</button></div></div>";
      }).join("") : "<p class='spA' style='color:#9aa3b0;font-size:13px;margin:0'>None yet. Save places like Work or Home, then type the name in Route costs.</p>") +
      (a.length < MAX ? "<button type='button' class='spB spAdd' id='spAdd'>+ Add a place</button>" : "") +
      "<button type='button' class='spB spDone' id='spDone'>Done</button>";
    back.querySelector(".spPanel").onclick = function (e) {
      var ed = e.target.closest("[data-edit]"), dl = e.target.closest("[data-del]");
      if (ed) form(back, +ed.getAttribute("data-edit"));
      else if (dl) { var l = all(); l.splice(+dl.getAttribute("data-del"), 1); store(l); manage(back); }
    };
    var add = back.querySelector("#spAdd"); if (add) add.onclick = function () { form(back, -1); };
    back.querySelector("#spDone").onclick = function () { back.remove(); };
    refreshRow();
  }
  function saveDialog(addr) { var back = panel(""); back._manage = false; form(back, -1, addr); }
  function refreshRow() {
    var r = document.getElementById("spSetRow"); if (!r) return;
    var n = all().length; r.querySelector("span:last-child").textContent = n ? n + " saved" : "None yet";
  }
  function settingsRow() {
    var set = document.getElementById("settings"); if (!set || document.getElementById("spSetRow")) return;
    var panelEl = set.querySelector(".panel") || set, close = document.getElementById("setClose");
    css();
    var b = document.createElement("button"); b.type = "button"; b.className = "spSetRow"; b.id = "spSetRow";
    b.innerHTML = "<span>Saved places</span><span></span>";
    if (close && close.parentNode === panelEl) panelEl.insertBefore(b, close); else panelEl.appendChild(b);
    b.onclick = function () { manage(); };
    refreshRow();
  }
  window.T3SavedPlaces = { on: function () { return !off(); }, all: all, match: match, manage: manage, saveDialog: saveDialog, esc: esc, MAX: MAX };
  if (!off()) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", settingsRow); else settingsRow();
  }
})();
