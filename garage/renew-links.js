/* Trac3 renewal links (helpful, never pushy): small partner link + "Trac3 may earn a small fee" next to the matching item only.
   - Insurance: home dues "Insurance" row, planner "Insurance" row, Insurance page renewal date card -> Go.Compare.
   - Breakdown cover: new optional car.breakdown (renews on) in Edit car "Renewal dates"; home row "Breakdown cover" shown once a date is set -> RAC.
   - Book a garage: planner MOT test, Full service, Timing belt and MOT advisory repair rows -> BookMyGarage.
   - Get a free valuation: "Share for sale" page -> Motorway.
   Links come from data/renew-links.js. Nothing existing is removed.
   Turn off (back to the previous look): localStorage "gt.renewLinks" = "off", or open any page with ?renewLinks=off.
   New car field: car.breakdown (ISO date). New key: gt.renewLinks. Nothing renamed. */
(function(){
  "use strict";
  try{ var q=new URLSearchParams(location.search).get("renewLinks"); if(q==="off"||q==="on") localStorage.setItem("gt.renewLinks",q); }catch(e){}
  try{ if(localStorage.getItem("gt.renewLinks")==="off") return; }catch(e){}
  var D=window.T3RenewLinkData; if(!D) return;
  var FEE="Trac3 may earn a small fee";
  function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function rd(k,d){try{var v=JSON.parse(localStorage.getItem(k)||"null");return v==null?d:v}catch(e){return d}}
  function state(){var s=rd("gt.garage",null);return s&&s.cars&&s.cars.length?s:null}
  function ci(s){return s&&typeof s.i==="number"&&s.cars[s.i]?s.i:0}
  function car(){var s=state();return s?s.cars[ci(s)]:{}}
  function nice(iso){var d=new Date(iso+"T12:00:00");return isNaN(d)?"":d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}
  function days(iso){var n=new Date();n.setHours(12,0,0,0);return Math.round((new Date(iso+"T12:00:00")-n)/86400000)}
  function leftTxt(iso){var d=days(iso);return d<0?-d+" days overdue":d===0?"Due today":d+" days left"}
  function tone(iso){if(!iso)return "";var d=days(iso);return d<0?" cOver":d<=30?" cAmber":""}

  function link(kind,small){
    var L=D[kind]; if(!L) return "";
    return "<div class='rlSlot' data-rl='"+kind+"'><span class='rlTxt'>"+(small?"<small>"+esc(small)+"</small>":"")+esc(L.partner)+"</span>"+
      "<a class='rlGo' href='"+esc(L.url)+"' target='_blank' rel='noopener sponsored' data-rl-open='"+esc(L.url)+"'>"+esc(L.label)+"</a></div><p class='rlFee'>"+FEE+"</p>";
  }
  function put(el,html,where){ if(!el) return; var t=document.createElement("template"); t.innerHTML=html; var f=t.content; if(where==="after") el.after(f); else el.appendChild(f); }

  /* ---------- home: Insurance row + Breakdown cover row ---------- */
  function home(){
    var dues=document.getElementById("dues"); if(!dues) return;
    var ins=dues.querySelector(".item[data-key='insurance']");
    if(ins&&!ins.querySelector(".rlWrap")) put(ins,"<div class='rlWrap'>"+link("insurance","Check your renewal price")+"</div>");
    var c=car(), old=dues.querySelector(".rlItem");
    if(!c.breakdown){ if(old) old.remove(); return; }
    var html="<div><h3>Breakdown cover</h3><p class='when'><button type='button' class='dchip' data-rlbd='1' aria-label='Change Breakdown cover date'>"+
      "<span class='dtxt'>"+esc(nice(c.breakdown))+"</span></button></p><p class='left'>"+leftTxt(c.breakdown)+"</p></div>"+
      "<div class='rlWrap'>"+link("breakdown","Renews "+esc(nice(c.breakdown)))+"</div>";
    if(old){ if(old.dataset.bd!==c.breakdown){ old.className="item rlItem"+tone(c.breakdown); old.dataset.bd=c.breakdown; old.innerHTML=html; } return; }
    var row=document.createElement("div"); row.className="item rlItem"+tone(c.breakdown); row.dataset.key="breakdown"; row.dataset.bd=c.breakdown; row.innerHTML=html;
    if(ins) ins.after(row); else dues.appendChild(row);
  }
  /* breakdown date: own small sheet (same look as Edit date) */
  function bdSheet(){
    var c=car(), sheet=document.createElement("div"); sheet.className="sheet on"; sheet.style.zIndex="30";
    sheet.innerHTML="<div class='panel'><h2>Edit Breakdown cover</h2><label>Breakdown cover renews on</label><input type='date' id='rlBdCal' value='"+esc(c.breakdown||"")+"' style='font-size:18px;padding:12px;width:100%'/>"+
      "<div style='margin-top:14px'><button class='btn' id='rlBdOk'>Save</button><button class='btn' id='rlBdClear'>Clear date</button> <button class='btn' id='rlBdBack'>Back</button></div></div>";
    document.body.appendChild(sheet);
    function set(v){ var s=state(); if(!s) return; var cc=s.cars[ci(s)]; if(v) cc.breakdown=v; else delete cc.breakdown; localStorage.setItem("gt.garage",JSON.stringify(s)); sheet.remove(); home(); }
    sheet.querySelector("#rlBdBack").onclick=function(){ sheet.remove(); };
    sheet.querySelector("#rlBdClear").onclick=function(){ set(""); };
    sheet.querySelector("#rlBdOk").onclick=function(){ var v=sheet.querySelector("#rlBdCal").value; if(!v){ alert("Please pick a date."); return; } set(v); };
  }

  /* ---------- Edit car: optional "Breakdown cover renews on" after insurer website ---------- */
  var bdDirty=false, bdFor=null;
  function form(){
    var w=document.getElementById("fInsWeb"); if(!w||document.getElementById("fBreakdown")) return;
    var lab=document.createElement("label"); lab.htmlFor="fBreakdown"; lab.textContent="Breakdown cover renews on (optional)";
    var inp=document.createElement("input"); inp.id="fBreakdown"; inp.type="date";
    var anchor=w.nextElementSibling&&w.nextElementSibling.classList.contains("fHint")?w.nextElementSibling:w;
    anchor.after(lab); lab.after(inp);
    inp.addEventListener("input",function(){ bdDirty=true; });
  }
  function fillForm(){
    var inp=document.getElementById("fBreakdown"), sh=document.getElementById("sheet"); if(!inp) return;
    var add=sh&&sh.dataset.mode==="add"; bdFor=add?null:car().breakdown||""; inp.value=bdFor||""; bdDirty=false;
  }
  function saveForm(){
    var inp=document.getElementById("fBreakdown"); if(!inp||!bdDirty) return;
    var s=state(); if(!s) return; var c=s.cars[ci(s)], v=inp.value;
    if(v) c.breakdown=v; else delete c.breakdown;
    localStorage.setItem("gt.garage",JSON.stringify(s)); bdDirty=false; home();
  }

  /* ---------- Insurance page: under the renewal date ---------- */
  function insurance(){
    var exp=document.getElementById("exp"); if(!exp) return; var card=exp.closest(".card");
    /* The small Go.Compare pill here repeated the "Compare quotes" button under Renew, so it is no longer added (Chris, 16 Dec 2026). */
  }

  /* ---------- Maintenance planner ---------- */
  var GARAGE=/^(MOT test|Full service|Timing belt \+ water pump)$/;
  function plan(){
    var pl=document.getElementById("planList");
    if(pl) Array.prototype.forEach.call(pl.querySelectorAll(".pRow"),function(r){
      if(r.querySelector(".rlSlot")) return; var b=r.querySelector(".pTop b"), n=b?b.textContent.trim():"";
      if(GARAGE.test(n)) put(r,link("garage","Compare local garages"));
      else if(n==="Insurance") put(r,link("insurance","Check your renewal price"));
    });
    var ml=document.getElementById("motList");
    if(ml) Array.prototype.forEach.call(ml.querySelectorAll(".pRow"),function(r){
      if(r.querySelector(".rlSlot")||r.classList.contains("isDone")) return;
      var done=r.querySelector(".pDone");
      var t=document.createElement("template"); t.innerHTML=link("garage","Get repair quotes");
      if(done) done.before(t.content); else r.appendChild(t.content);
    });
  }

  /* ---------- Share for sale: Motorway ---------- */
  function share(){
    var b=document.getElementById("builder"); if(!b||document.querySelector(".rlSell")) return;
    var card=document.createElement("div"); card.className="card rlSell"; card.innerHTML=link("sell","Selling your car?");
    b.parentNode.insertBefore(card,b);
  }

  function all(){ try{ home(); insurance(); plan(); share(); }catch(e){} }
  function start(){
    form(); all();
    var mo=new MutationObserver(function(){ all(); });
    ["dues","planList","motList"].forEach(function(id){ var el=document.getElementById(id); if(el) mo.observe(el,{childList:true}); });
    var sh=document.getElementById("sheet");
    if(sh){ var was=sh.classList.contains("on"); new MutationObserver(function(){ var on=sh.classList.contains("on"); if(on&&!was) fillForm(); was=on; }).observe(sh,{attributes:true,attributeFilter:["class"]}); }
    var sv=document.getElementById("btnSave"); if(sv) sv.addEventListener("click",function(){ setTimeout(saveForm,0); });
    document.addEventListener("click",function(e){
      var bd=e.target.closest&&e.target.closest("[data-rlbd]"); if(bd){ e.preventDefault(); bdSheet(); return; }
      var a=e.target.closest&&e.target.closest("a[data-rl-open]");
      if(a&&window.driv3OpenExternal){ e.preventDefault(); try{ window.driv3OpenExternal(a.getAttribute("data-rl-open")); }catch(x){} }
    });
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
})();
