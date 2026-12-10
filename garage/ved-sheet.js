/* Road tax sheet: opens from "Check tax" under Reminders. Yearly cost, band and the reason (from ved.js), then the official check.
   Android back button: this is a .sheet with a Close button, so native-shim.js closes it first. */
(function(){
  "use strict";
  function $(i){ return document.getElementById(i); }
  function garage(){ try{ var g=JSON.parse(localStorage.getItem("gt.garage")||"null"); return g&&g.cars&&g.cars.length?g:null; }catch(e){ return null; } }
  function cur(){ var g=garage(); return g?g.cars[g.i>=0&&g.i<g.cars.length?g.i:0]:null; }
  function vrn(p){ return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
  function isOpen(){ var s=$("vedSheet"); return !!(s&&s.classList.contains("on")); }
  function show(el,on){ if(el) el.hidden=!on; }
  function paint(){
    var c=cur(), s=$("vedSheet"); if(!c||!s) return;
    var W=window.D3Watch, v=window.vedAnnual&&W?window.vedAnnual(W.info(c)):null;
    $("vedBig").textContent=v?v.headline:"Check on GOV.UK";
    $("vedBand").textContent=v&&v.band?v.band:"";
    $("vedBand").hidden=!(v&&v.band);
    $("vedWhy").textContent=v?v.why:"We could not work this out.";
    var ex=$("vedExtra"), et=v?(v.extra||v.extraLine):""; ex.textContent=et||""; ex.hidden=!et;
    var ed=$("vedEdit");
    if(v&&v.askPrice){ ed.textContent="Add the new price in Edit"; ed.setAttribute("data-focus","fListPrice"); show(ed,true); }
    else if(v&&v.needs==="co2"){ ed.textContent="Add CO₂ in Edit"; ed.setAttribute("data-focus","btnPopulate"); show(ed,true); }
    else if(v&&v.needs==="cc"){ ed.textContent="Add engine size in Edit"; ed.setAttribute("data-focus","btnPopulate"); show(ed,true); }
    else show(ed,false);
    show($("vedGov"),!!(v&&(v.check||!v.ok)));
    $("vedCheck").href="tax.html?plate="+encodeURIComponent(vrn(c.plate));
    $("vedCheck").hidden=!vrn(c.plate);
  }
  function open(){
    var s=$("vedSheet"); if(!s) return;
    paint();
    s.classList.add("on"); s.setAttribute("data-state","open");
    /* Older saved cars lack the vehicle type fields: fetch them once from DVLA, then repaint. */
    var c=cur(), W=window.D3Watch;
    if(c&&W&&W.checkCar&&vrn(c.plate)&&(!c.ves||c.ves.ta===undefined)&&!(c.watch&&c.watch.tried&&Date.now()-c.watch.tried<864e5)){
      W.checkCar(vrn(c.plate)).then(function(){ if(isOpen()) paint(); },function(){});
    }
  }
  function close(){ var s=$("vedSheet"); if(!s) return; s.classList.remove("on"); s.setAttribute("data-state","closed"); }
  document.addEventListener("click",function(e){
    var t=e.target&&e.target.closest?e.target:null; if(!t) return;
    if(t.closest("[data-ved-open]")){ e.preventDefault(); open(); return; }
    if(t.closest("#vedClose")){ close(); return; }
    var ed=t.closest("#vedEdit");
    if(ed){ close(); try{ document.dispatchEvent(new CustomEvent("d3openedit",{detail:{focus:ed.getAttribute("data-focus")}})); }catch(x){} return; }
    var s=$("vedSheet"); if(s&&e.target===s) close();
  });
  document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&isOpen()){ e.preventDefault(); close(); } });
  document.addEventListener("d3watchchanged",function(){ if(isOpen()) paint(); });
  window.D3VedSheet={open:open,close:close,paint:paint};
})();
