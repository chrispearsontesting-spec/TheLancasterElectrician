/* Add documents (optional) on the Add car / Edit car sheet.
   One button expands into a short list; each row has the phone camera / Wallet-style
   scanner and an upload. Photos go to that car's Wallet (same store as wallet.html)
   and the Wallet OCR reads the key numbers. Scan VIN reads the 17-character VIN.
   Turn off (back to the previous sheet): localStorage "gt.setupDocs" = "off",
   or open home.html?setupDocs=off. */
(function(){
  "use strict";
  try{ var q=new URLSearchParams(location.search).get("setupDocs"); if(q==="off"||q==="on") localStorage.setItem("gt.setupDocs",q); }catch(e){}
  try{ if(localStorage.getItem("gt.setupDocs")==="off") return; }catch(e){}
  var Store=window.D3WalletStore;
  var sheet=document.getElementById("sheet"), saveBtn=document.getElementById("btnSave");
  if(!Store||!sheet||!saveBtn) return;

  var ROWS=[
    {k:"licence",slot:"licence",label:"Driving licence",ocr:"licence"},
    {k:"v5c",slot:"v5c",label:"Logbook (V5C)",ocr:"v5c",vin:true},
    {k:"insurance",slot:"insurance",label:"Insurance",ocr:"insurance"},
    {k:"mot",slot:"mot",label:"MOT certificate",ocr:"mot"},
    {k:"service",slot:"receipt",label:"Service history",ocr:"receipt"},
    {k:"other",slot:"other",label:"Other",ocr:""}
  ];
  var HINT={licence:"Line up the licence",v5c:"Line up the logbook",insurance:"Line up the policy",mot:"Line up the MOT certificate",service:"Line up the service record",other:"Line up the document",vin:"Line up the VIN in the box"};

  var pending={}, pendingVin="", vinPhoto=null, savedTicks={}, carVin="", busy=false;
  function $(id){ return document.getElementById(id); }
  function mode(){ return sheet.dataset.mode||""; }
  function isAdd(){ return mode()==="add"; }
  function curCar(){ try{ var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); return s&&s.cars&&s.cars.length?(s.cars[s.i]||s.cars[0]):null; }catch(e){ return null; } }
  function esc(s){ return String(s||"").replace(/[&<>"]/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function ico(n){ return '<span class="ico" data-ico="'+n+'"></span>'; }
  function icons(root){ try{ if(window.dipstickIcons) dipstickIcons(root); }catch(e){} }
  function intentPass(){ try{ if(window.Driv3Lock&&Driv3Lock.intentPass) Driv3Lock.intentPass(); }catch(e){} }

  /* ---------- UI ---------- */
  var wrap=document.createElement("section");
  wrap.className="fGroup sdDocs"; wrap.id="sdDocs";
  wrap.innerHTML='<button type="button" class="sdToggle" id="sdToggle" aria-expanded="false" aria-controls="sdList">'+ico("description")+'<span class="sdT">Add documents <small>(optional)</small></span><span class="sdChev" aria-hidden="true">'+ico("chevron")+'</span></button>'+
    '<div class="sdList" id="sdList"><div class="sdInner" id="sdInner"></div></div>';
  var anchor=$("gAccent");
  if(anchor) anchor.parentNode.insertBefore(wrap,anchor); else saveBtn.parentNode.insertBefore(wrap,saveBtn);

  var camIn=document.createElement("input"); camIn.type="file"; camIn.accept="image/*"; camIn.setAttribute("capture","environment"); camIn.hidden=true; camIn.id="sdCamPick";
  var upIn=document.createElement("input"); upIn.type="file"; upIn.accept="image/*,application/pdf"; upIn.hidden=true; upIn.id="sdUpPick";
  document.body.appendChild(camIn); document.body.appendChild(upIn);

  var cam=document.createElement("div"); cam.className="sdCam"; cam.id="sdCam"; cam.hidden=true;
  cam.innerHTML='<video id="sdVideo" autoplay playsinline muted></video>'+
    '<button class="sdCamClose" type="button" id="sdCamClose" aria-label="Close">'+ico("back")+'</button>'+
    '<p class="sdCamHint" id="sdCamHint"></p>'+
    '<div class="sdGuide" id="sdGuide"></div>'+
    '<div class="sdCamBar"><button class="sdShutter" type="button" id="sdShutter" aria-label="Take photo"></button></div>'+
    '<button class="sdCamFile" type="button" id="sdCamFile">Upload file</button>'+
    '<div class="sdCamBusy" id="sdCamBusy" hidden>Reading…</div>';
  document.body.appendChild(cam);

  function tickFor(r){
    if(pending[r.k]) return pending[r.k];
    if(!isAdd()&&savedTicks[r.slot]) return savedTicks[r.slot];
    return null;
  }
  function render(){
    var h=ROWS.map(function(r){
      var t=tickFor(r), sub="";
      if(t){ sub=t.pdf?"PDF saved":"Added to Wallet"; if(t.number) sub+=" · "+t.number; if(r.k==="v5c"&&(pendingVin||carVin)) sub+=" · VIN "+(pendingVin||carVin); }
      return '<div class="sdRow'+(t?" done":"")+'" data-k="'+r.k+'">'+
        '<span class="sdTick" aria-hidden="true">'+(t?ico("done"):"")+'</span>'+
        '<span class="sdLab">'+esc(r.label)+(sub?'<small>'+esc(sub)+'</small>':"")+'</span>'+
        '<button type="button" class="sdBtn" data-cam="'+r.k+'" aria-label="Take photo of '+esc(r.label)+'" title="Camera">'+ico("photo_camera")+'</button>'+
        '<button type="button" class="sdBtn" data-up="'+r.k+'" aria-label="Upload '+esc(r.label)+'" title="Upload">'+ico("upload_file")+'</button>'+
      '</div>'+(r.vin?'<div class="sdRow sdVin'+((pendingVin||carVin)?" done":"")+'" data-k="vin"><span class="sdTick" aria-hidden="true">'+((pendingVin||carVin)?ico("done"):"")+'</span><span class="sdLab">Scan VIN<small>'+((pendingVin||carVin)?"VIN "+esc(pendingVin||carVin):"From the windscreen or door frame")+'</small></span><button type="button" class="sdBtn" data-cam="vin" aria-label="Scan VIN" title="Scan VIN">'+ico("document_scanner")+'</button></div>':"");
    }).join("")+'<p class="sdNote" id="sdNote" role="status"></p>';
    $("sdInner").innerHTML=h;
    icons($("sdInner"));
  }
  function note(t){ var n=$("sdNote"); if(n) n.textContent=t||""; }

  $("sdToggle").onclick=function(){
    var open=this.getAttribute("aria-expanded")!=="true";
    this.setAttribute("aria-expanded",open?"true":"false");
    $("sdList").classList.toggle("open",open);
  };

  function reset(){
    pending={}; pendingVin=""; vinPhoto=null; savedTicks={}; carVin="";
    $("sdToggle").setAttribute("aria-expanded","false"); $("sdList").classList.remove("open");
    render();
    if(!isAdd()){
      var c=curCar(); if(!c) return;
      carVin=c.vin||"";
      Store.load(c).then(function(rec){
        (rec.docs||[]).forEach(function(d){ if(d&&!savedTicks[d.slot]) savedTicks[d.slot]={number:d.number||"",pdf:/pdf/i.test(d.type||"")}; });
        render();
      }).catch(function(){});
    }
  }
  new MutationObserver(function(){ if(sheet.classList.contains("on")) reset(); }).observe(sheet,{attributes:true,attributeFilter:["class"]});
  render(); icons(wrap);

  /* ---------- capture entry points ---------- */
  var target=null; // row key or "vin"
  function rowOf(k){ return ROWS.filter(function(r){ return r.k===k; })[0]; }
  $("sdInner").addEventListener("click",function(e){
    var b=e.target.closest("button"); if(!b||busy) return;
    if(b.dataset.cam){ target=b.dataset.cam; openCam(target); }
    else if(b.dataset.up){ target=b.dataset.up; intentPass(); upIn.click(); }
  });
  upIn.onchange=function(){ var f=this.files&&this.files[0]; this.value=""; if(f) handleFile(target,f); };
  camIn.onchange=function(){ var f=this.files&&this.files[0]; this.value=""; if(f) handleFile(target,f); };

  /* ---------- camera (same look as the Wallet scanner) ---------- */
  var stream=null;
  async function openCam(k){
    intentPass();
    $("sdCamHint").textContent=HINT[k]||HINT.other;
    $("sdGuide").className="sdGuide"+(k==="vin"?" vin":"");
    $("sdCamBusy").hidden=true;
    cam.hidden=false;
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ cam.hidden=true; camIn.click(); return; }
    try{
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
      $("sdVideo").srcObject=stream; await $("sdVideo").play().catch(function(){});
    }catch(e){ stopCam(); cam.hidden=true; camIn.click(); }
  }
  function stopCam(){ if(stream){ stream.getTracks().forEach(function(t){ t.stop(); }); stream=null; } var v=$("sdVideo"); if(v) v.srcObject=null; }
  function closeCam(){ stopCam(); cam.hidden=true; }
  $("sdCamClose").onclick=closeCam;
  $("sdCamFile").onclick=function(){ closeCam(); intentPass(); upIn.click(); };
  $("sdShutter").onclick=async function(){
    var v=$("sdVideo"); if(!v.videoWidth) return;
    var c=document.createElement("canvas"); c.width=v.videoWidth; c.height=v.videoHeight;
    c.getContext("2d").drawImage(v,0,0);
    $("sdCamBusy").hidden=false;
    try{ await process(target,c,null); }catch(e){}
    $("sdCamBusy").hidden=true; closeCam();
  };

  function loadImage(f){
    return new Promise(function(res,rej){
      var u=URL.createObjectURL(f), im=new Image();
      im.onload=function(){ URL.revokeObjectURL(u); res(im); };
      im.onerror=function(){ URL.revokeObjectURL(u); rej(new Error("Can't read that file")); };
      im.src=u;
    });
  }
  async function handleFile(k,f){
    if(/pdf$/i.test(f.type||f.name||"")){
      if(k==="vin"){ note("Use a photo for the VIN"); return; }
      var r=rowOf(k); if(!r) return;
      await keep(r,{blob:new Blob([await f.arrayBuffer()],{type:"application/pdf"}),type:"application/pdf",name:f.name||"document.pdf",pdf:true,number:""});
      return;
    }
    note("Reading…");
    try{ var im=await loadImage(f); var c=document.createElement("canvas"); c.width=im.naturalWidth||im.width; c.height=im.naturalHeight||im.height; c.getContext("2d").drawImage(im,0,0); await process(k,c,null); }
    catch(e){ note("Can't read that file"); }
  }
  function compress(c,max,q){
    var s=Math.min(1,max/Math.max(c.width,c.height));
    var o=c; if(s<1){ o=document.createElement("canvas"); o.width=Math.round(c.width*s); o.height=Math.round(c.height*s); o.getContext("2d").drawImage(c,0,0,o.width,o.height); }
    return new Promise(function(res){ o.toBlob(function(b){ res(b); },"image/jpeg",q); });
  }

  /* ---------- OCR (Wallet's own OCR, loaded only when needed) ---------- */
  var ocrLoad=null;
  function loadScript(src){ return new Promise(function(res,rej){ var s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=rej; document.head.appendChild(s); }); }
  function getOcr(){
    if(window.D3WalletOcr) return Promise.resolve(window.D3WalletOcr);
    if(!ocrLoad) ocrLoad=(window.D3TaxRenew?Promise.resolve():loadScript("./tax-renew.js?v=2")).catch(function(){}).then(function(){ return loadScript("./wallet-ocr.js?v=3"); }).then(function(){ return window.D3WalletOcr; });
    return ocrLoad;
  }
  function fixVinChar(ch){ return ch==="O"||ch==="Q"?"0":ch==="I"?"1":ch; }
  function extractVin(text){
    var lines=String(text||"").toUpperCase().split(/\n/);
    var cands=[];
    function scan(s,near){
      var t=s.replace(/[^A-Z0-9]/g,"");
      for(var i=0;i+17<=t.length;i++){
        var w=t.slice(i,i+17).split("").map(fixVinChar).join("");
        if(/^[A-HJ-NPR-Z0-9]{17}$/.test(w)&&/[A-Z]/.test(w)&&/\d/.test(w)&&(w.match(/\d/g)||[]).length>=4) cands.push({v:w,near:near});
      }
    }
    lines.forEach(function(l,i){
      var near=/\bVIN\b|CHASSIS|VEHICLE IDENTIFICATION|^\s*E[\s.:]/.test(l)||(i>0&&/\bVIN\b|CHASSIS/.test(lines[i-1]));
      scan(l,near);
    });
    if(!cands.length) scan(lines.join(" "),false);
    cands.sort(function(a,b){ return (b.near?1:0)-(a.near?1:0); });
    return cands.length?cands[0].v:"";
  }
  var MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
  function iso(y,m,d){ y=+y; if(y<100) y+=2000; if(m<1||m>12||d<1||d>31||y<2000||y>2100) return ""; return y+"-"+String(m).padStart(2,"0")+"-"+String(+d).padStart(2,"0"); }
  function datesIn(s){
    var out=[], m, re=/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g;
    while((m=re.exec(s))){ var v=iso(m[3],+m[2],+m[1]); if(v) out.push(v); }
    re=/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{2,4})\b/gi;
    while((m=re.exec(s))){ var v2=iso(m[3],MON[m[2].toLowerCase()],+m[1]); if(v2) out.push(v2); }
    return out;
  }
  function findDate(text,labels){
    var t=String(text||"");
    for(var i=0;i<labels.length;i++){
      var re=new RegExp(labels[i]+"[^\\n]{0,40}","ig"), m;
      while((m=re.exec(t))){ var d=datesIn(m[0]+" "+(t.slice(re.lastIndex).split("\n")[0]||"")); if(d.length) return d[d.length-1]; }
    }
    return "";
  }
  async function readText(c,slot){
    try{
      var O=await getOcr(); if(!O) return "";
      var text=await O.withTimeout(O.ocrCanvas(c,{whitelist:"",psm:"6",prep:"stretch"}),45000,"slow");
      return text||"";
    }catch(e){ return ""; }
  }

  async function process(k,c){
    busy=true;
    var blob=await compress(c,1600,0.82);
    var text="";
    try{
      if(k==="vin"){
        text=await readText(c,"");
        var v=extractVin(text);
        if(v){ pendingVin=v; vinPhoto=null; note("VIN found"); if(!isAdd()) saveVinNow(v); }
        else note("Couldn't read the VIN. Try again in better light.");
        return;
      }
      var r=rowOf(k); if(!r) return;
      var number="";
      if(r.ocr){
        try{
          var O=await getOcr();
          if(O){ var res=await O.readRegion(c,r.ocr); number=res&&res.number||""; text=res&&res.text||""; }
        }catch(e){}
        if(r.k==="insurance"||r.k==="mot"||r.k==="v5c"||(r.k==="insurance"&&!number)) text+="\n"+await readText(c,"");
        if(r.k==="insurance"&&window.D3WalletOcr){ var p=D3WalletOcr.extractPolicy(text); if(p) number=p; }
      }
      if(r.k==="receipt"&&number&&/^£/.test(number)) number="";
      await keep(r,{blob:blob,type:"image/jpeg",name:r.slot+".jpg",number:number||"",text:r.k==="insurance"?text:""});
      if(r.k==="v5c"){ var vin=extractVin(text); if(vin){ pendingVin=vin; if(!isAdd()) saveVinNow(vin); } }
      if(r.k==="insurance"){ var di=findDate(text,["renewal date","renews","expiry date","expires","valid until","period of insurance to","to"]); fillDate("fIns",di); }
      if(r.k==="mot"){ var dm=findDate(text,["expiry date","expires","valid until"]); fillDate("fMot",dm); }
      note("");
    } finally { busy=false; render(); }
  }
  function fillDate(id,iso){ var f=$(id); if(f&&iso&&!f.value){ f.value=iso; } }

  /* ---------- save to Wallet ---------- */
  function docFor(r,d){
    var doc={id:Store.newId(),slot:r.slot,title:r.k==="service"?"Service history":r.k==="other"?(d.name&&d.pdf?d.name:"Other document"):undefined,number:d.number||"",type:d.type,blob:d.blob,name:d.name,at:Date.now()};
    if(!doc.title) delete doc.title;
    if(d.number) doc.numberAuto=true;
    if(d.text) doc.text=String(d.text).slice(0,20000);
    return doc;
  }
  async function keep(r,d){
    pending[r.k]=d;
    if(!isAdd()){ var c=curCar(); if(c){ try{ var dd=await Store.putDoc(c,docFor(r,d)); if(d.text&&window.T3AutoCosts) T3AutoCosts.notePolicy(c,d.text,dd&&dd.id); savedTicks[r.slot]={number:d.number||"",pdf:!!d.pdf}; delete pending[r.k]; }catch(e){} } }
    render();
  }
  function saveVinNow(v){ try{ var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); if(s&&s.cars&&s.cars.length){ (s.cars[s.i]||s.cars[0]).vin=v; localStorage.setItem("gt.garage",JSON.stringify(s)); carVin=v; } }catch(e){} }

  /* After a successful Add car save the sheet closes; attach the held documents to the new car. */
  var beforeIds=null;
  saveBtn.addEventListener("click",function(){
    beforeIds=null;
    if(!isAdd()) return;
    try{ var s=JSON.parse(localStorage.getItem("gt.garage")||"null"); beforeIds=((s&&s.cars)||[]).map(function(c){ return c.id; }); }catch(e){ beforeIds=[]; }
  },true);
  saveBtn.addEventListener("click",function(){
    if(beforeIds===null) return;
    setTimeout(function(){
      if(sheet.classList.contains("on")) return;
      var s; try{ s=JSON.parse(localStorage.getItem("gt.garage")||"null"); }catch(e){ return; }
      var fresh=((s&&s.cars)||[]).filter(function(c){ return beforeIds.indexOf(c.id)<0; })[0];
      if(!fresh) return;
      if(pendingVin){ fresh.vin=pendingVin; try{ localStorage.setItem("gt.garage",JSON.stringify(s)); }catch(e){} }
      var keys=Object.keys(pending), insText=(pending.insurance&&pending.insurance.text)||"";
      keys.reduce(function(p,k){ return p.then(function(){ return Store.putDoc(fresh,docFor(rowOf(k),pending[k])); }); },Promise.resolve()).then(function(){ pending={}; pendingVin=""; if(insText&&window.T3AutoCosts) T3AutoCosts.notePolicy(fresh,insText); }).catch(function(){});
    },0);
  });

  window.Trac3SetupDocs={extractVin:extractVin,findDate:findDate};
})();
