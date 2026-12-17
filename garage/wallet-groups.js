/* Trac3 Wallet, grouped layout: My information / Financial / My car as long buttons (home
   Trac3-dropdown style), each opening home-style round buttons with counts. Receipts and
   Invoices open a month-grouped timeline; an entry opens its receipt page (photo, read details,
   sanity check, Looks right / Edit, and for fuel "Journeys on this tank" from gt.driveLog).
   Financial also has Tax export (wallet-tax.js).
   On by default. Old Wallet: wallet.html?mockWallet=off (kept in localStorage "gt.mockWallet").
   Mechanic "Invoice / paperwork" uploads (file name starts "trac3-paperwork-", or any PDF)
   are filed into Financial > Invoices with the mechanic's title and date.
   New keys: gt.mockWallet.gone (deleted mechanic invoices), gt.journeyTags (Business/Personal + purpose). */
(function(){
  "use strict";
  var LS="gt.mockWallet", GONE="gt.mockWallet.gone", TAGS="gt.journeyTags", PFX="trac3-paperwork-";
  try{ var q=new URLSearchParams(location.search).get("mockWallet"); if(q==="off"||q==="on") localStorage.setItem(LS,q); }catch(e){}
  function on(){ try{ return localStorage.getItem(LS)!=="off"; }catch(e){ return true; } }
  if(!on()) return;
  document.documentElement.classList.add("mwOn");
  var Store=window.D3WalletStore, R=window.D3Receipts;
  var GROUPS=[
    {k:"info",name:"My information",slots:["licence"]},
    {k:"fin",name:"Financial",slots:["receipt","invoice","fuel","tax"]},
    {k:"car",name:"My car",slots:["v5c","insurance","mot","noclaims","breakdown","wheelnut","other"]}
  ];
  var LABEL={receipt:"Receipts",invoice:"Invoices",fuel:"Fuel card",tax:"Tax export",licence:"Driving licence",v5c:"V5C logbook",
    insurance:"Insurance",mot:"MOT certificate",noclaims:"No claims",breakdown:"Breakdown cover",wheelnut:"Wheel nut code",other:"Other"};
  var ICO={receipt:"receipt_long",invoice:"description",fuel:"local_gas_station",tax:"gbp",licence:"id_card",v5c:"description",
    insurance:"verified_user",mot:"fact_check",noclaims:"shield",breakdown:"car_crash",wheelnut:"hexagon",other:"local_parking"};
  var KNOWN={receipt:1,invoice:1,fuel:1,licence:1,v5c:1,insurance:1,mot:1,noclaims:1,breakdown:1,wheelnut:1};
  var openKey=null, root=null, page=null, rec={docs:[]}, hooks={}, sub=null, urls=[], busy=false, curId=null;

  function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]}); }
  function ico(k){ return (window.dipstickIconHtml&&dipstickIconHtml(k,"ico"))||""; }
  function money(v){ var n=R.num(v); return n==null?"":"£"+n.toFixed(2); }
  function fmtDay(ms,opt){ return ms?new Date(ms).toLocaleDateString("en-GB",opt||{day:"numeric",month:"short",year:"numeric"}):"No date"; }
  function rd(k,def){ try{ var v=JSON.parse(localStorage.getItem(k)||"null"); return v==null?def:v; }catch(e){ return def; } }
  function car(){ return hooks.car||Store.currentCar(); }
  function docsOf(slot){
    var docs=rec.docs||[];
    if(slot==="other") return docs.filter(function(d){ return !KNOWN[d.slot||"other"]; });
    return docs.filter(function(d){ return d.slot===slot; });
  }
  function money2(d){ return d.total!=null&&d.total!==""?money(d.total):""; }

  /* ---------- groups ---------- */
  function build(){
    if(root) return;
    var sum=document.getElementById("wSum"); if(!sum) return;
    root=document.createElement("div"); root.id="mwGroups";
    root.innerHTML=GROUPS.map(function(g){
      return '<div class="mwGroup" data-g="'+g.k+'">'+
        '<button class="btn wide dd mwBtn" type="button" aria-expanded="false" aria-controls="mw-'+g.k+'">'+
        '<span class="mwName">'+g.name+'</span><span class="mwCnt"></span><span class="chev" aria-hidden="true" data-ico="chevron"></span></button>'+
        '<div class="mwPanel" id="mw-'+g.k+'" hidden><div class="mwApps"></div></div></div>';
    }).join("");
    sum.parentNode.insertBefore(root, sum.nextSibling);
    root.addEventListener("click",function(e){
      var b=e.target.closest(".mwBtn");
      if(b){ var k=b.parentNode.getAttribute("data-g"); openKey=(openKey===k)?null:k; toggleGroups(); return; }
      var s=e.target.closest(".mwSlot"); if(!s) return;
      var slot=s.getAttribute("data-slot");
      if(slot==="receipt"||slot==="invoice") go({view:"list",slot:slot});
      else if(slot==="tax") go({view:"tax"});
      else openSlot(slot);
    });
    page=document.createElement("main"); page.className="page"; page.id="wgPage";
    document.body.appendChild(page);
    page.addEventListener("click",onPageClick);
    /* Never leave receipt details on screen once the Wallet locks. */
    new MutationObserver(function(){ if(document.body.getAttribute("data-view")==="locked"&&sub) go(null); })
      .observe(document.body,{attributes:true,attributeFilter:["data-view"]});
  }
  function slotBtn(slot){
    var n=slot==="tax"?0:docsOf(slot).length;
    return '<button class="app mwSlot" type="button" data-slot="'+slot+'"><span class="ring">'+ico(ICO[slot])+'</span>'+
      '<span class="al">'+esc(LABEL[slot])+'</span>'+(n?'<span class="mwChip">'+n+'</span>':'')+'</button>';
  }
  function paintGroups(){
    GROUPS.forEach(function(g){
      var box=root.querySelector('.mwGroup[data-g="'+g.k+'"]');
      box.querySelector(".mwApps").innerHTML=g.slots.map(slotBtn).join("");
      var saved=0; g.slots.forEach(function(sl){ if(sl!=="tax") saved+=docsOf(sl).length; });
      box.querySelector(".mwCnt").textContent=saved?(saved+" saved"):"";
    });
    toggleGroups();
  }
  function toggleGroups(){
    GROUPS.forEach(function(g){
      var box=root.querySelector('.mwGroup[data-g="'+g.k+'"]'), isOpen=openKey===g.k;
      box.classList.toggle("is-open",isOpen);
      box.querySelector(".mwBtn").setAttribute("aria-expanded",isOpen?"true":"false");
      box.querySelector(".mwPanel").hidden=!isOpen;
    });
  }
  /* Other kinds reuse the existing (hidden) tiles: open the saved item, or start adding one. */
  function oldTiles(){ var t=[]; ["docGrid","cardGrid","otherGrid"].forEach(function(id){ var g=document.getElementById(id); if(g) t.push.apply(t,g.children); }); return t; }
  function openSlot(slot){
    var ids={}; docsOf(slot).forEach(function(d){ ids[d.id]=1; });
    var tiles=oldTiles(), hit=tiles.filter(function(t){ return ids[t.getAttribute("data-open")]; })[0]||
      tiles.filter(function(t){ return t.getAttribute("data-add")===slot; })[0];
    if(hit) hit.click(); else if(hooks.addDoc) hooks.addDoc(slot);
  }

  /* ---------- sub pages ---------- */
  function go(s){
    sub=s; document.body.classList.toggle("wgSub",!!s);
    render(); window.scrollTo(0,0);
  }
  /* Android back button (native-shim.js): step back one page instead of leaving the Wallet. */
  window.__trac3PageBack=function(){
    if(!sub||!page||!page.getClientRects().length) return false;
    go(sub.view==="doc"?{view:"list",slot:sub.slot}:null); return true;
  };
  function head(title){ return '<div class="topRow"><h1 class="pageTitle">'+esc(title)+'</h1><img class="brandLogo" src="./header-logo.svg" alt="Trac3" width="71" height="20"></div>'; }
  function foot(){ return '<div class="foot"><button class="btn backBtn" type="button" data-wg="back" data-ico="back">Back</button></div>'; }
  function render(){
    urls.forEach(function(u){ try{ URL.revokeObjectURL(u); }catch(e){} }); urls=[];
    if(!page) return;
    if(!sub){ page.innerHTML=""; return; }
    var h="";
    if(sub.view==="list") h=listHtml(sub.slot);
    else if(sub.view==="doc"){ var d=findDoc(sub.id); if(!d){ sub={view:"list",slot:sub.slot}; h=listHtml(sub.slot); } else h=docHtml(d); }
    else if(sub.view==="tax") h=window.D3WalletTax?D3WalletTax.html(api):"";
    page.innerHTML=h+foot();
    if(window.dipstickIcons) dipstickIcons(page);
    if(sub.view==="tax"&&window.D3WalletTax&&D3WalletTax.bind) D3WalletTax.bind(page,api);
  }
  function findDoc(id){ return (rec.docs||[]).filter(function(x){ return x.id===id; })[0]||null; }
  function sorted(slot){ return docsOf(slot).slice().sort(function(a,b){ return R.whenOf(b)-R.whenOf(a); }); }
  function listHtml(slot){
    var l=sorted(slot), h=head(LABEL[slot]), month="";
    if(!l.length) h+='<p class="wgEmpty">Nothing saved yet.</p>';
    else{
      h+='<div class="wgTl">';
      l.forEach(function(d){
        var w=R.whenOf(d), m=w?fmtDay(w,{month:"long",year:"numeric"}):"No date";
        if(m!==month){ h+='<h2 class="wgMonth">'+esc(m)+'</h2>'; month=m; }
        var seller=d.supplier||d.garage||(slot==="invoice"?d.title:"")||"Receipt";
        h+='<button class="wgEv" type="button" data-id="'+esc(d.id)+'"><span class="wgDot" aria-hidden="true"></span>'+
          '<span class="wgEvMain"><span class="wgEvTop"><b>'+esc(fmtDay(w))+(d.time?", "+esc(d.time):"")+'</b><b>'+money2(d)+'</b></span>'+
          '<span class="wgEvSub">'+esc(seller)+' · '+esc(R.categoryOf(d))+'</span>'+
          (d.vatNo?'<span class="wgEvSub">VAT '+esc(R.cleanVatNo(d.vatNo))+'</span>':'')+'</span>'+
          '<span class="wgMark '+(d.checked?"ok":"todo")+'">'+(d.checked?"✓ Checked":"Check")+'</span></button>';
      });
      h+='</div>';
    }
    return h+'<button class="btn wide wgAdd" type="button" data-wg="add" data-ico="add">Add '+(slot==="invoice"?"invoice":"receipt")+'</button>';
  }
  function row(k,v){ return '<div class="wgRow"><span>'+esc(k)+'</span><b>'+esc(v==null||v===""?"–":v)+'</b></div>'; }
  function statusHtml(d){
    if(d.checked) return '<p class="wgStatus ok">✓ Checked</p>';
    var c=R.check(d);
    return c.ok?'<p class="wgStatus ok">✓ Analysed — looks good</p>'
      :'<p class="wgStatus warn">Check numbers / Retake photo<span>'+c.issues.map(esc).join(" · ")+'</span></p>';
  }
  function docHtml(d){
    var fuel=R.isFuel(d), u="";
    if(d.blob&&/^image\//.test(d.type||d.blob.type||"")){ try{ u=URL.createObjectURL(d.blob); urls.push(u); }catch(e){} }
    var h=head(d.slot==="invoice"?"Invoice":(fuel?"Fuel receipt":"Receipt"));
    h+=statusHtml(d)+'<div class="wgDet"><button class="wgThumb" type="button" data-wg="full" aria-label="View full size">'+
      (u?'<img alt="" src="'+u+'"/>':'<span class="wgPdf">'+(d.blob?"PDF":"No photo")+'</span>')+'<span class="wgZoom">Tap to view</span></button><div class="wgInfo">'+
      row("Category",R.categoryOf(d))+row("Date",d.dateISO?fmtDay(R.whenOf(d))+(d.time?", "+d.time:""):"")+
      row(d.slot==="invoice"?"Garage":"Seller",d.supplier||d.garage||"")+(d.slot==="invoice"&&d.title?row("Title",d.title):"")+
      row("VAT number",R.cleanVatNo(d.vatNo))+row("Total",money(d.total))+row("VAT",money(d.vat));
    if(fuel) h+=row("Litres",R.num(d.litres)==null?"":R.num(d.litres).toFixed(2))+row("Price per litre",R.num(d.ppl)==null?"":R.num(d.ppl).toFixed(1)+"p");
    h+='</div></div><div class="wgActs">'+(d.checked?'':'<button class="btn wide wgOk" type="button" data-wg="ok" data-ico="check">Looks right</button>')+
      '<button class="btn wide" type="button" data-wg="edit" data-ico="edit">Edit</button></div>'+
      '<p class="wgLinks"><a href="#" data-wg="retake">Retake photo</a><a href="#" data-wg="more">Share or delete</a></p>';
    if(fuel) h+=tankHtml(d);
    return h;
  }
  function tankHtml(d){
    var fuelDocs=(rec.docs||[]).filter(function(x){ return (x.slot==="receipt"||x.slot==="invoice")&&R.isFuel(x)&&x.dateISO; });
    var w=R.tankWindow(d,fuelDocs,Date.now()), c=car();
    var js=d.dateISO?R.journeysBetween(rd("gt.driveLog",[]),w.from,w.to,c&&c.plate):[], tags=rd(TAGS,{}), tot=0, biz=0;
    var h='<section class="wgTank"><h2 class="wgMonth">Journeys on this tank</h2>';
    if(!js.length) h+='<p class="wgEmpty">No recorded journeys on this tank yet</p>';
    js.forEach(function(j){
      var m=+j.miles||0, t=tags[j.id]||{}; tot+=m; if(t.biz) biz+=m;
      h+='<button class="wgJr" type="button" data-jid="'+esc(j.id)+'"><span class="wgJd">'+esc(fmtDay(j.when,{day:"numeric",month:"short"}))+'</span>'+
        '<span class="wgJf">'+esc((j.from||"Start")+" → "+(j.to||"End"))+(t.purpose?'<small>'+esc(t.purpose)+'</small>':'')+'</span>'+
        '<span class="wgJm"><b>'+m.toFixed(1)+' mi</b>'+(t.biz!=null?'<small class="'+(t.biz?"biz":"")+'">'+(t.biz?"Business":"Personal")+'</small>':'')+'</span></button>';
    });
    if(js.length) h+='<div class="wgJr wgJt"><span>Total</span><b>'+tot.toFixed(1)+' mi'+(biz?' · '+biz.toFixed(1)+' business':'')+'</b></div>';
    if(!d.time) h+='<p class="wgNote">Add the fill-up time for an exact match.</p>';
    return h+'</section>';
  }
  /* Business / Personal + purpose for one journey. */
  function journeySheet(id){
    var j=rd("gt.driveLog",[]).filter(function(x){ return String(x.id)===String(id); })[0]; if(!j) return;
    var tags=rd(TAGS,{}), t=tags[j.id]||{}, biz=!!t.biz;
    var sh=document.createElement("div"); sh.className="wSheet on"; sh.id="wgJSheet";
    sh.innerHTML='<div class="panel"><h2>Journey</h2><p class="wgNote">'+esc(fmtDay(j.when))+' · '+esc((j.from||"Start")+" → "+(j.to||"End"))+' · '+(+j.miles||0).toFixed(1)+' mi</p>'+
      '<div class="wgSeg" role="radiogroup"><button type="button" role="radio" data-b="1">Business</button><button type="button" role="radio" data-b="0">Personal</button></div>'+
      '<label for="wgPurpose">Purpose</label><input id="wgPurpose" type="text" maxlength="60" placeholder="e.g. Client visit" value="'+esc(t.purpose||"")+'"/>'+
      '<button class="btn wide" type="button" data-s="save" data-ico="save">Save</button><button class="btn backBtn" type="button" data-s="cancel" data-ico="close">Cancel</button></div>';
    document.body.appendChild(sh);
    function seg(){ sh.querySelectorAll("[data-b]").forEach(function(b){ b.setAttribute("aria-checked",String((b.getAttribute("data-b")==="1")===biz)); }); }
    seg();
    sh.addEventListener("click",function(e){
      var b=e.target.closest("[data-b]"); if(b){ biz=b.getAttribute("data-b")==="1"; seg(); return; }
      var s=e.target.closest("[data-s]"); if(!s) return;
      if(s.getAttribute("data-s")==="save"){
        var all=rd(TAGS,{}); all[j.id]={biz:biz,purpose:sh.querySelector("#wgPurpose").value.trim().slice(0,60)};
        try{ localStorage.setItem(TAGS,JSON.stringify(all)); }catch(x){}
        render();
      }
      sh.remove();
    });
    if(window.dipstickIcons) dipstickIcons(sh);
  }
  async function confirmDoc(d){
    var x=Object.assign({},d,{checked:1});
    try{ await Store.putDoc(car(),x); }catch(e){ return; }
    if(hooks.reload) hooks.reload(); else { d.checked=1; render(); }
  }
  function onPageClick(e){
    var j=e.target.closest("[data-jid]"); if(j){ journeySheet(j.getAttribute("data-jid")); return; }
    var ev=e.target.closest(".wgEv"); if(ev){ go({view:"doc",id:ev.getAttribute("data-id"),slot:sub.slot}); return; }
    var a=e.target.closest("[data-wg]"); if(!a) return;
    var act=a.getAttribute("data-wg"), d=sub&&sub.view==="doc"?findDoc(sub.id):null;
    if(a.tagName==="A") e.preventDefault();
    if(act==="back") go(sub&&sub.view==="doc"?{view:"list",slot:sub.slot}:null);
    else if(act==="add"&&hooks.addDoc) hooks.addDoc(sub.slot);
    else if(act==="ok"&&d) confirmDoc(d);
    else if(act==="edit"&&d&&hooks.editReceipt) hooks.editReceipt(d);
    else if(act==="retake"&&d&&hooks.retake) hooks.retake(d);
    else if(act==="more"&&d&&hooks.open) hooks.open(d);
    else if(act==="full"&&d&&d.blob&&window.D3DocView) D3DocView.open({blob:d.blob,name:d.name,type:d.type,title:d.title||"Receipt"});
  }

  /* ---------- mechanic paperwork -> Financial > Invoices ---------- */
  function gone(){ return rd(GONE,[]); }
  function idb(){
    return new Promise(function(res,rej){ var r=indexedDB.open("dipstick-uploads",1);
      r.onupgradeneeded=function(){ var d=r.result; if(!d.objectStoreNames.contains("jobs")){ var j=d.createObjectStore("jobs",{keyPath:"id"}); j.createIndex("up","up"); } if(!d.objectStoreNames.contains("files")) d.createObjectStore("files"); };
      r.onsuccess=function(){res(r.result)}; r.onerror=function(){rej(r.error)}; });
  }
  function rq(r){ return new Promise(function(res,rej){ r.onsuccess=function(){res(r.result)}; r.onerror=function(){rej(r.error)}; }); }
  function isPaper(f){ return /^trac3-paperwork-/i.test(f.name||"")||f.type==="application/pdf"; }
  async function filePaperwork(){
    var c=car(); if(!c) return false;
    var db, jobs=[];
    try{ db=await idb(); jobs=await rq(db.transaction("jobs").objectStore("jobs").getAll()); }catch(e){ return false; }
    var plate=Store.vrn(c);
    jobs=jobs.filter(function(j){ return (c.upId&&j.up===c.upId)||(plate&&j.plate===plate); });
    if(!jobs.length) return false;
    var r2=await Store.load(c), g=gone(), changed=false;
    for(var i=0;i<jobs.length;i++){
      var j=jobs[i];
      for(var k=0;k<(j.files||[]).length;k++){
        var f=j.files[k]; if(!isPaper(f)) continue;
        var mid=j.id+"/"+f.key;
        if(g.indexOf(mid)>=0||r2.docs.some(function(x){ return x.mechId===mid; })) continue;
        var fr=null; try{ fr=await rq(db.transaction("files").objectStore("files").get(mid)); }catch(e){}
        if(!fr||!fr.blob) continue;
        var nm=String(f.name||"invoice").replace(new RegExp("^"+PFX,"i"),"");
        var dt=new Date(j.created||Date.now());
        r2.docs.push({id:Store.newId(),slot:"invoice",title:String(f.title||"").trim()||nm.replace(/\.[a-z0-9]+$/i,"")||"Invoice",name:nm,
          type:f.type||fr.blob.type,blob:fr.blob,at:j.created||Date.now(),docDate:j.created||Date.now(),
          dateISO:dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"),
          garage:j.garage||j.mechanic||"",category:"Servicing & repairs",mechId:mid,number:""});
        changed=true;
      }
    }
    if(changed) await Store.save(c,r2);
    return changed;
  }
  /* A mechanic invoice deleted from the Wallet is not filed again. */
  document.addEventListener("click",function(e){
    if(!(e.target.closest&&e.target.closest("#savedDelete"))||!curId) return;
    var d=findDoc(curId);
    if(d&&d.mechId){ var g=gone(); if(g.indexOf(d.mechId)<0){ g.push(d.mechId); try{ localStorage.setItem(GONE,JSON.stringify(g)); }catch(x){} } }
  },true);

  var api={esc:esc,head:head,money:money,fmtDay:fmtDay,rd:rd,car:car,docs:function(){ return rec.docs||[]; },docsOf:docsOf,rerender:function(){ render(); }};
  window.D3WalletGroups={
    on:on, api:api,
    afterPaint:function(r,h){
      rec=r||{docs:[]}; hooks=h||{};
      build(); if(!root) return;
      paintGroups();
      if(sub) render();
      if(!busy){ busy=true; filePaperwork().then(function(ch){ busy=false; if(ch&&hooks.reload) hooks.reload(); }).catch(function(){ busy=false; }); }
    },
    setCurrent:function(d){ curId=d&&d.id; },
    /* After the receipt sheet saves: stay in the grouped pages when the user came from them. */
    afterReceiptSave:function(d){
      if(!sub||!d) return false;
      sub={view:"doc",id:d.id,slot:d.slot==="invoice"?"invoice":"receipt"};
      document.body.classList.add("wgSub");
      return true;
    }
  };
})();
