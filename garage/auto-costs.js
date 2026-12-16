/* Trac3 Maintenance planner: fills in Road tax and Insurance automatically.
   Road tax: yearly VED from the car's stored DVLA details (car.ves, car.co2, car.firstUsedDate, car.year, car.engine)
     using the existing calculator ved.js + the rate table in gov-rates.js (GOV.UK rates from 1 Apr 2026):
       https://www.gov.uk/vehicle-tax-rate-tables                                              (cars from 1 Apr 2017: standard £200, +£440 years 2-6 if list price over £40,000 / £50,000 electric; EVs pay VED from Apr 2025)
       https://www.gov.uk/vehicle-tax-rate-tables/rates-for-cars-registered-on-or-after-1-march-2001 (1 Mar 2001 - 31 Mar 2017: CO2 bands A-M, £20-£790)
       https://www.gov.uk/vehicle-tax-rate-tables/rates-for-cars-and-light-goods-vehicles-registered-before-1-march-2001 (engine size: £230 / £375)
     Monthly Direct Debit total = 12-month rate x 1.05 (GOV.UK: £200 -> £210, £325 -> £341.25).
   Insurance: annual premium read from the text of an insurance policy / schedule in the car's Wallet
     (doc.text if saved, otherwise PDF text or on-phone OCR of the file, read once and cached).
   New storage (added only): gt.autoCostCache {VRN:{ins:{amount,doc,at,monthly}}}
   Off: gt.autoCosts=off or ?autoCosts=off. A figure the user types (gt.renewAmt) always wins. */
(function(root){
  "use strict";
  function rd(k,d){try{var v=JSON.parse(localStorage.getItem(k)||"null");return v==null?d:v}catch(e){return d}}
  function wr(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
  function off(){ try{ if(localStorage.getItem("gt.autoCosts")==="off") return true; }catch(e){} return /[?&]autoCosts=off/.test(location.search); }
  function vrnOf(c){ return String((c&&c.plate)||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
  function money(n){ n=+n; return "£"+(Math.round(n*100)/100).toLocaleString("en-GB",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2}); }

  /* ---------- road tax ---------- */
  /* Same mapping as car-watch.js info(): DVLA facts first, then what's typed in. */
  function vedInfo(c){
    c=c||{}; var v=c.ves||{};
    var fd=String(c.firstUsedDate||c.regDate||c.firstUsed||"").slice(0,10), approx=false;
    if(!fd&&v.reg){ fd=v.reg+"-01"; approx=true; }
    return {plate:c.plate, make:c.make, model:c.model, name:c.name, nick:c.nick, body:c.body,
      fuel:v.fuel||c.fuel||"", euro:v.euro||c.euro||"", co2:v.co2!=null?v.co2:(c.co2!=null?c.co2:null),
      engine:v.cc||c.engine||null, firstUsedDate:fd, firstUsedApprox:approx, year:c.year||v.year||null,
      typeApproval:v.ta||c.typeApproval||"", wheelplan:v.wp||"", revenueWeight:v.rw||null, rde:v.rde||"", taxStatus:v.st||"",
      listPrice:c.listPrice||null, exempt:c.vedExempt===true};
  }
  /* -> {amount, dd, note, extra} or null when it can't be worked out (planner keeps the empty box). */
  function tax(c){
    if(off()||!root.vedAnnual||!c) return null;
    var i=vedInfo(c), v;
    try{ v=root.vedAnnual(i); }catch(e){ return null; }
    if(!v||!v.ok) return null;
    var amount=v.amount, extra="";
    if(v.free) return {amount:0,dd:0,note:"Estimated from DVLA details · exempt",extra:""};
    if(amount==null) return null;
    /* First 12 months of a car registered from Apr 2017 are taxed by CO2, not the standard rate. */
    if(/First-year rate applies now/.test(v.extra||"")){
      var R=root.T3Rates&&root.T3Rates.ved, co2=i.co2!=null&&i.co2!==""?+i.co2:null, fy=null;
      if(R&&co2!=null&&!(co2===0&&!/elec/.test(i.fuel))){ for(var k=0;k<R.firstYear.length;k++) if(co2<=R.firstYear[k][0]){ fy=R.firstYear[k]; break; } }
      if(!fy) return null;
      var diesel=/diesel/i.test(i.fuel)&&i.rde&&!/2/.test(i.rde);
      amount=diesel?fy[2]:fy[1]; extra="First-year rate";
    } else if(v.askPrice){
      var lim=/elec/.test(String(i.fuel).toLowerCase())&&!/hybrid/.test(String(i.fuel).toLowerCase())?50000:40000;
      extra="May be higher if new price was over "+money(lim);
    }
    return {amount:amount, dd:Math.round(amount*1.05*100)/100, note:"Estimated from DVLA details"+(v.band&&!v.askPrice?" · "+v.band:""), extra:extra};
  }

  /* ---------- insurance premium from policy text ---------- */
  var NUM="£?\\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\\.[0-9]{1,2})?|[0-9]+(?:\\.[0-9]{1,2})?)";
  function num(s){ var n=parseFloat(String(s).replace(/,/g,"")); return isNaN(n)?null:n; }
  function okAnnual(n){ return n!=null&&n>=50&&n<=20000; }
  function find(t,labels){
    for(var i=0;i<labels.length;i++){
      var re=new RegExp(labels[i]+"[^0-9£\\n]{0,30}"+NUM,"ig"), m;
      while((m=re.exec(t))){ var n=num(m[1]); if(n!=null) return n; }
    }
    return null;
  }
  var ANNUAL=["total\\s+annual\\s+(?:premium|cost|price|amount)","annual\\s+premium","total\\s+premium(?:\\s+payable)?","total\\s+amount\\s+payable",
    "total\\s+(?:cost|price|charge)\\s+(?:of|for)\\s+(?:your\\s+)?(?:policy|insurance|cover)","total\\s+cost","total\\s+price","total\\s+payable",
    "amount\\s+payable\\s+for\\s+the\\s+year","premium\\s+for\\s+the\\s+(?:year|period)","yearly\\s+(?:premium|cost|price)","annual\\s+(?:cost|price|payment)"];
  var MONTHLY=["monthly\\s+(?:premium|payment|instal?ments?|amount|cost|price)","(?:each|per)\\s+month(?:ly)?\\s+(?:payment|instal?ment)","instal?ments?\\s+of","payments?\\s+of"];
  function premiumFromText(text){
    var t=String(text||"").replace(/\u00a0/g," ");
    if(!t.trim()) return null;
    var a=find(t,ANNUAL);
    if(okAnnual(a)) return {amount:Math.round(a*100)/100,monthly:false};
    /* Monthly only: deposit + the monthly payments (12 unless the policy says how many). */
    var mo=null, mm;
    for(var i=0;i<MONTHLY.length&&mo==null;i++){
      var re=new RegExp(MONTHLY[i]+"[^0-9£\\n]{0,20}"+NUM+"(?![^\\n]{0,12}(?:a|per)\\s+year)","ig");
      while((mm=re.exec(t))){ var n=num(mm[1]); if(n!=null&&n>=5&&n<=2000){ mo=n; break; } }
    }
    if(mo==null){ var pm=new RegExp(NUM+"\\s*(?:a|per|each|/)\\s*month","i").exec(t); if(pm){ var p=num(pm[1]); if(p>=5&&p<=2000) mo=p; } }
    if(mo==null) return null;
    var dep=find(t,["deposit","initial\\s+payment","first\\s+payment"])||0; if(dep>2000) dep=0;
    var cnt=/\b(10|11|12)\s+(?:monthly\s+)?(?:payments|instal?ments)\b/i.exec(t), n2=cnt?+cnt[1]:(dep?11:12);
    if(dep&&cnt&&n2===12) n2=11;
    var tot=dep+mo*n2;
    return okAnnual(tot)?{amount:Math.round(tot*100)/100,monthly:true}:null;
  }

  /* ---------- Wallet documents ---------- */
  function idbGet(k){
    return new Promise(function(res){
      try{
        var r=indexedDB.open("dipstick");
        r.onsuccess=function(){ var d=r.result; if(!d.objectStoreNames.contains("files")){ d.close(); return res(null); }
          var t=d.transaction("files").objectStore("files").get(k); t.onsuccess=function(){ res(t.result||null); d.close(); }; t.onerror=function(){ res(null); d.close(); }; };
        r.onerror=function(){ res(null); };
      }catch(e){ res(null); }
    });
  }
  function loadScript(src){ return new Promise(function(ok,bad){ var s=document.createElement("script"); s.src=src; s.onload=ok; s.onerror=bad; document.head.appendChild(s); }); }
  var libs=null;
  function getLibs(){
    if(libs) return libs;
    libs=(root.D3DocView?Promise.resolve():loadScript("./doc-view.js?v=3")).then(function(){ return root.D3WalletOcr?null:loadScript("./wallet-ocr.js?v=3").catch(function(){}); });
    return libs;
  }
  async function insDocs(c){
    var id=(c&&c.id)||vrnOf(c)||"none", rec=await idbGet("gt.wallet."+id), list=await idbGet("gt.insDocs."+(vrnOf(c)||"none"));
    var docs=((rec&&rec.docs)||[]).filter(function(d){ return d&&d.slot==="insurance"; });
    (Array.isArray(list)?list:[]).forEach(function(d){ if(d&&d.blob&&!docs.some(function(x){ return x.insId===d.id||(x.name===d.name&&x.at===d.at); })) docs.push(d); });
    return docs.sort(function(a,b){ return (b.at||0)-(a.at||0); });
  }
  function cached(c){ var o=rd("gt.autoCostCache",{}); return (o[vrnOf(c)]||{}).ins||null; }
  function setCache(c,ins){ var o=rd("gt.autoCostCache",{}), k=vrnOf(c); o[k]=o[k]||{}; if(ins) o[k].ins=ins; else delete o[k].ins; wr("gt.autoCostCache",o); }
  /* -> Promise<{amount,monthly}|null>. Reads the newest policy first. */
  async function insurance(c){
    if(off()||!c) return null;
    var docs=await insDocs(c);
    if(!docs.length){ if(cached(c)) setCache(c,null); return null; }
    var hit=cached(c);
    if(hit&&(hit.doc?docs.some(function(d){ return d.id===hit.doc; }):(docs[0].at||0)<=(hit.at||0))) return hit.amount?hit:null;
    for(var i=0;i<docs.length;i++){
      var d=docs[i], text=d.text||"";
      if(!text&&d.blob){ try{ await getLibs(); if(root.D3DocView&&root.D3DocView.textOf) text=await root.D3DocView.textOf(d.blob,d.name); }catch(e){ text=""; } }
      var p=premiumFromText(text);
      if(p){ p.doc=d.id; p.at=Date.now(); setCache(c,p); return p; }
    }
    setCache(c,{amount:0,doc:docs[0].id,at:Date.now()}); /* nothing readable: don't OCR again until a new policy is added */
    return null;
  }
  /* Called when a policy is newly scanned or uploaded and its text is known. */
  function notePolicy(c,text,docId){
    if(off()||!c) return null;
    var p=premiumFromText(text);
    if(p){ p.doc=docId||""; p.at=Date.now(); if(!docId){ p.doc=""; } setCache(c,p); }
    return p;
  }
  root.T3AutoCosts={off:off,tax:tax,insurance:insurance,premiumFromText:premiumFromText,notePolicy:notePolicy,vedInfo:vedInfo};
})(window);
