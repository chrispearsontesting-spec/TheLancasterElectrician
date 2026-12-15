function state(){
  try{
    var s=JSON.parse(localStorage.getItem("gt.garage")||"null");
    if(s&&s.cars&&s.cars.length){
      if(typeof s.i!=="number"||s.i<0||s.i>=s.cars.length) s.i=0;
      return s;
    }
  }catch(e){}
  return {i:0,cars:[]};
}
function save(s){
  if(s&&s.cars&&s.cars.length>20) s.cars=s.cars.slice(0,20);
  if(s&&s.i>=s.cars.length) s.i=s.cars.length-1;
  localStorage.setItem("gt.garage",JSON.stringify(s));
}
function car(){
  var s=state();
  if(!s.cars.length) return {};
  if(s.i<0||s.i>=s.cars.length) s.i=0;
  return s.cars[s.i];
}
function nice(iso){if(!iso)return "Set date";var d=new Date(iso+"T12:00:00");return d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}
function daysLeft(iso){
  if(!iso)return null;
  var end=new Date(iso+"T12:00:00"),now=new Date();now.setHours(12,0,0,0);
  return Math.round((end-now)/86400000);
}
function leftTxt(iso){
  var days=daysLeft(iso);
  if(days==null)return "Set in Edit";
  if(days===0)return "Due today";
  if(days<0)return Math.abs(days)+" days overdue";
  var m=Math.floor(days/30),d=days-m*30;
  return (m?m+(m===1?" month ":" months "):"")+d+(d===1?" day":" days")+" left";
}
function tone(iso){
  var d=daysLeft(iso);
  if(d==null)return "";
  if(d<0)return " cOver";
  if(d<=90)return " cAmber c6";
  if(d<=60)return " c6";
  if(d<=120)return " c5";
  if(d<=180)return " c4";
  if(d<=240)return " c3";
  if(d<=300)return " c2";
  return " c1";
}
function beltDue(c){
  if(!c.beltDate)return "";
  var d=new Date(c.beltDate+"T12:00:00");
  d.setFullYear(d.getFullYear()+(+(c.beltYears||5)));
  return d.toISOString().slice(0,10);
}
function tyreLeft(c){
  if(!c.tyreDate||!c.tyreLife||!c.miles)return null;
  var used=(new Date()-new Date(c.tyreDate+"T12:00:00"))/86400000/365*(+c.miles);
  return Math.max(0,Math.round(100*(1-used/+c.tyreLife)));
}
function plate(p){p=String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"");if(p.length>=7)return p.slice(0,4)+" "+p.slice(4);return p}
function esc(s){return encodeURIComponent(s||"")}
function mail(c,subject,body){
  if(!c.motEmail)return "#book";
  return "mailto:"+c.motEmail+"?subject="+esc(subject)+"&body="+esc(body);
}
function jobCopy(c,kind){
  var name=c.nick||c.name||"car";
  var pl=plate(c.plate)||name;
  var garage=c.motName||"the garage";
  var map={
    mot:{title:"Book MOT",subject:"MOT booking \u2014 "+pl,body:"Hi "+garage+",\n\nPlease could I book an MOT for my "+name+" ("+pl+").\n\nThanks"},
    service:{title:"Book full service",subject:"Full service booking \u2014 "+pl,body:"Hi "+garage+",\n\nPlease could I book a full service for my "+name+" ("+pl+").\n\nThanks"},
    belt:{title:"Book timing belt change",subject:"Timing belt change \u2014 "+pl,body:"Hi "+garage+",\n\nPlease could I book a timing belt change for my "+name+" ("+pl+").\n\nThanks"},
    tyre:{title:"Book tyre change",subject:"Tyre change \u2014 "+pl,body:"Hi "+garage+",\n\nPlease could I book new tyres for my "+name+" ("+pl+").\n\nThanks"}
  };
  return map[kind]||map.service;
}
function openBook(kind){
  var c=car(), j=jobCopy(c,kind);
  document.getElementById("cTitle").textContent=j.title;
  var who=c.motName?c.motName:"No garage saved yet";
  document.getElementById("cBody").textContent=who+(c.motPhone?" \u00b7 "+c.motPhone:"")+(c.motEmail?" \u00b7 "+c.motEmail:"");
  var booking=D3Rem.bookLink(c,kind),html=c.motEmail?"":"<a class='btn wide' href='"+booking+"'>Choose a date &amp; add comments</a>";
  if(c.motEmail) html+="<a class='btn wide' id='emailGarage' href='"+booking+"'>Email my garage</a>";
  if(c.motPhone) html+="<a class='btn wide' href='tel:"+String(c.motPhone).replace(/\s/g,"")+"'>Call</a>";
  var form="<div id='gForm' style='"+(c.motEmail?"display:none":"")+"'><p class='left'>"+(c.motEmail?"Edit your garage":"Add your garage first so we can email them")+"</p>"+
    "<input id='gName' placeholder='Garage name' value='"+String(c.motName||"").replace(/'/g,"&#39;")+"'/>"+
    "<input id='gEmail' type='email' placeholder='Garage email' value='"+String(c.motEmail||"").replace(/'/g,"&#39;")+"'/>"+
    "<input id='gPhone' type='tel' placeholder='Phone (optional)' value='"+String(c.motPhone||"").replace(/'/g,"&#39;")+"'/>"+
    "<button class='btn wide' type='button' id='gSave'>Save garage</button></div>";
  if(c.motEmail) html+="<button class='btn wide' type='button' id='gEdit' data-ico='edit'>Change my garage</button>";
  document.getElementById("cLinks").innerHTML=html+form;
  var ge=document.getElementById("gEdit");
  if(ge) ge.onclick=function(){document.getElementById("gForm").style.display="";ge.style.display="none"};
  document.getElementById("gSave").onclick=function(){
    var em=document.getElementById("gEmail").value.trim();
    if(em&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){alert("Please enter a valid email");return}
    var s=state(),cc=s.cars[s.i];
    cc.motName=document.getElementById("gName").value.trim();cc.motEmail=em;cc.motPhone=document.getElementById("gPhone").value.trim();
    save(s);openBook(kind);
  };
  document.getElementById("contact").className="sheet on";
}
function remindBanner(){
  if(!window.D3Rem) return;
  var box=document.getElementById("remBanner"), dues=document.getElementById("dues");
  if(!box){box=document.createElement("div");box.id="remBanner";var dt=document.getElementById("datesToggle")||dues;var anchor=(dt&&dt.closest&&dt.closest(".ddGroup"))||dt;anchor.parentNode.insertBefore(box,anchor);}
  var st=state(), all=D3Rem.active(st,D3Rem.load(),null,true), cur=st.cars[st.i]?st.i:0;
  var act=all.filter(function(a){return a.carIndex===cur}), oth=all.filter(function(a){return a.carIndex!==cur});
  var othHtml=oth.length?"<button type='button' class='remOther' style='display:block;width:100%;background:none;border:0;text-align:left;color:#ffd166;font:inherit;font-size:13px;padding:6px 4px;margin:2px 0' data-rgo='"+oth[0].type+"' data-rcar='"+oth[0].carIndex+"'>Also due on another car: "+oth.map(function(a){return a.label+" \u00b7 "+a.plate}).join(", ")+" \u203a</button>":"";
  if(!act.length&&!oth.length){box.innerHTML="";box.style.display="none";return}
  box.style.display="";
  box.innerHTML=act.map(function(a){
    var ico=(window.dipstickIconHtml&&window.dipstickIconHtml(a.icon))||a.icon||""; return "<div class='remB' style='border-left:4px solid "+a.color+"'><div style='flex:1'><b>"+ico+a.label+" \u00b7 "+a.plate+"</b><span>"+a.body.split(" Would you like to book")[0]+(a.emailOpened?" Booking email opened — awaiting garage confirmation.":"")+"</span></div>"+
      (a.book?"<a class='btn' href='"+a.bookLink+"'>Book with my garage</a>":"<button type='button' class='btn' data-rgo='"+a.type+"' data-rcar='"+a.carIndex+"'>View</button>")+"</div>";
  }).join("")+othHtml;
}
function remindGo(type,ci){
  var s=state(); if(ci!=null&&s.cars[ci]&&s.i!==ci){s.i=ci;save(s);paint();}
  var jobs={mot:"mot",service:"service",belt:"belt",tyres:"tyres"};
  if(jobs[type]) location.href=D3Rem.bookLink(s.cars[ci==null?s.i:ci],type);
  else{if(document.getElementById("dues").classList.contains("hide")){var tg=document.getElementById("datesToggle");if(tg)tg.click();}var el=document.querySelector("#dues [data-key='"+(type==="insurance"?"insurance":"tax")+"']");if(el){el.scrollIntoView({block:"center"});el.style.outline="2px solid #5aa9ff";setTimeout(function(){el.style.outline=""},2500)}}
}
document.addEventListener("click",function(e){
  var b=e.target.closest("[data-rjob],[data-rgo]"); if(!b) return;
  remindGo(b.getAttribute("data-rjob")||b.getAttribute("data-rgo"),+b.getAttribute("data-rcar"));
});
function remindHash(){
  var garageKey=/^#garage=(.+)/.exec(location.hash);
  if(garageKey){var gs=state(),gi=-1,gk;try{gk=decodeURIComponent(garageKey[1])}catch(e){return}
    gs.cars.forEach(function(c,i){if(c.id===gk||D3Rem.vrn(c.plate)===D3Rem.vrn(gk))gi=i});
    if(gi>=0){gs.i=gi;save(gs);paint();history.replaceState(null,"",location.pathname+location.search);setTimeout(function(){openSheet("edit");var grp=document.getElementById("gGarage");grp.open=true;grp.scrollIntoView({block:"start"})},150)}return;
  }
  var L=window.D3Rem&&D3Rem.parseLink(location.hash); if(!L) return;
  var s=state(),ci=-1; s.cars.forEach(function(c,i){if(D3Rem.vrn(c.plate)===L.car)ci=i});
  history.replaceState(null,"",location.pathname+location.search);
  setTimeout(function(){remindGo(L.type,ci>=0?ci:null)},300);
}
window.addEventListener("hashchange",remindHash);
document.addEventListener("d3openedit",function(e){
  openSheet("edit");
  var id=e&&e.detail&&e.detail.focus;
  if(id) setTimeout(function(){ var el=document.getElementById(id); if(el){ try{ el.scrollIntoView({block:"center"}); el.focus(); }catch(x){} } },200);
});
function btns(list){
  return "<div class='acts'>"+list.map(function(b){
    if(b.vedOpen) return "<button class='btn' type='button' data-iconed='1' data-ved-open='1'>"+b.lab+"</button>";
    if(b.taxRenew) return "<button class='btn' type='button' data-iconed='1' data-tax-renew='1'>"+b.lab+"</button>";
    if(b.job) return "<button class='btn' type='button' data-iconed='1' data-job='"+b.job+"'>"+b.lab+"</button>";
    if(b.copyPlate) return "<a class='btn' href='"+b.href+"' data-iconed='1' data-copy-plate='"+(b.href||"")+"' target='_blank' rel='noopener'>"+b.lab+"</a>";
    return "<a class='btn' href='"+b.href+"' data-iconed='1'"+(b.ext?" target='_blank' rel='noopener'":"")+">"+b.lab+"</a>";
  }).join("")+"</div>";
}
function IC(k){ return window.dipstickIcon?dipstickIcon(k):""; }
function mark(iso){
  var d=daysLeft(iso);
  if(d==null) return "";
  if(d<0) return "<span class='mark bad'>"+IC("close")+"</span>";
  if(d<=31) return "<span class='mark soon'>"+IC("excl")+"</span>";
  return "<span class='mark ok'>"+IC("done")+"</span>";
}
function row(title,iso,extra,buttons){
  var key = title.toLowerCase().replace(/\s+/g,"");
  var niceName = {"mot":"MOT","tax":"Tax","insurance":"Insurance","fullservice":"Full service","timingbelt":"Timing belt"}[key] || title;
  return "<div class='item"+tone(iso)+"' data-key='"+key+"'><div><h3>"+title+mark(iso)+"</h3><p class='when'><button type='button' class='dchip' data-date='"+key+"' data-name='"+niceName+"' aria-label='Change "+niceName+" date and reminder'>"+"<span class='dtxt'>"+(iso?nice(iso):"Add date")+"</span><span class='pen' aria-hidden='true'>"+IC("edit")+"</span></button></p><p class='left'>"+leftTxt(iso)+(extra?" \u00b7 "+extra:"")+"</p></div>"+btns(buttons)+"</div>";
}

function carLogoHtml(name){
  return name || "";
}

// Fit the car name between the arrow buttons: place the box in the real gap,
// step the font down until it fits (min 11px), then let CSS ellipsis take over.
function fitName(){
  var cap=document.getElementById("caption"), el=cap&&cap.querySelector(".carName");
  var row=cap&&cap.parentNode, pv=document.getElementById("prev"), nx=document.getElementById("next");
  if(!el||!row) return;
  if(pv&&nx){
    var rr=row.getBoundingClientRect(), pr=pv.getBoundingClientRect(), nr=nx.getBoundingClientRect();
    if(rr.width&&pr.width&&nr.width){
      var inset=Math.ceil(Math.max(pr.right-rr.left, rr.right-nr.left))+6;
      cap.style.left=inset+"px"; cap.style.right=inset+"px";
    }
  }
  var size=18;
  el.style.letterSpacing="0";
  el.style.fontSize=size+"px";
  while(size>11 && el.scrollWidth>el.clientWidth){
    size-=0.5;
    el.style.fontSize=size+"px";
    if(size<15) el.style.letterSpacing="-0.2px";
  }
}
var fitT;
function refit(){ clearTimeout(fitT); fitT=setTimeout(fitName,60); }
window.addEventListener("resize",refit);
window.addEventListener("orientationchange",refit);
if(document.fonts&&document.fonts.ready) document.fonts.ready.then(fitName).catch(function(){});

// The cog sits bottom right opposite the fuel icon; with no cars (no photo area) it stays in the top corner so Settings is always reachable
function dockGear(none){
  var g=document.getElementById("gear"),h=document.querySelector(none?"#pgLive .topRow":"#pgLive .heroWrap");
  if(g&&h&&g.parentNode!==h) h.appendChild(g);
}
function paint(){
  var s=state(),c=car(),hero=document.getElementById("hero");
  var none=!s.cars.length;
  document.body.classList.toggle("noCars",none);
  dockGear(none);
  if(none){ try{remindBanner()}catch(e){} if(window.driv3ShowChip) try{driv3ShowChip()}catch(e){} return; }
  var hint=c.photo?"":"<span class='hint'>Tap to add photo</span>";
  var img=c.photo?"<img alt='car' src='"+c.photo+"'/>":"";
  hero.style.backgroundImage=c.photo?"none":"";
  hero.innerHTML=img+hint+(window.D3Plate?D3Plate.html(c,hero):"");
  if(window.D3Plate) D3Plate.layout(hero,c);
  dockGear(false);
  var sub = "";
  var eng = c.engine;
  if(!eng && c.name){
    var n = String(c.name).toLowerCase();
    if(/xc60|d5/.test(n)) eng = "2401";
    else if(/s4|rs4|a4/.test(n) && /audi/.test(n)) eng = "1984";
  }
  if(eng || c.fuel){
    var bits = [];
    if(eng){
      var litres = (parseInt(eng,10)/1000).toFixed(1);
      bits.push(litres+"L");
    }
    if(c.fuel) bits.push(String(c.fuel).charAt(0).toUpperCase()+String(c.fuel).slice(1));
    sub = "<div class='sub'>"+bits.join(" ")+"</div>";
  }
  var nameText = carLogoHtml(c.nick||c.name||"Car");
  document.getElementById("caption").innerHTML = "<span class='carName'>"+nameText+"</span>"+sub;
  fitName();
  var dots=document.getElementById("dots");
  if(dots) dots.textContent=s.cars.length>1 ? ("Car "+(s.i+1)+" of "+s.cars.length) : "";
  var motUrl=c.plate?("mot.html?plate="+encodeURIComponent(String(c.plate).replace(/\s/g,""))+"#history"):"mot.html#history";
  var bd=beltDue(c), tl=tyreLeft(c);
  document.getElementById("dues").innerHTML=
    row("MOT",c.mot,"",[{lab:"View history",href:motUrl},{lab:"Book MOT",job:"mot"}])+
    row("Tax",c.tax,"",[{lab:"Renew",taxRenew:1},{lab:"Check tax",vedOpen:1}])+
    row("Insurance",c.ins,c.insName?String(c.insName).replace(/[<>&"']/g,""):"",[{lab:"Policy",href:"insurance.html?v=21"},{lab:"Renew",href:"insurance.html?v=21#renew"}])+
    row("Full service",c.oil,"",[{lab:"Book service",job:"service"}])+
    row("Timing belt",bd,bd?("fitted "+nice(c.beltDate)+", every "+(c.beltYears||5)+" yrs"):"",[{lab:"Book change",job:"belt"}])+
    "<div class='item"+(tl!=null&&tl<=0?" cOver":(tl!=null&&tl<=30?" cAmber":""))+"' data-key='tyres'><div><h3>Tyres"+(tl==null?"":(tl<=0?"<span class='mark bad'>"+IC("close")+"</span>":(tl<=15?"<span class='mark soon'>"+IC("excl")+"</span>":"<span class='mark ok'>"+IC("done")+"</span>")))+"</h3><p class='when'>"+(tl==null?"Set in Edit":(tl+"% tread life left"))+"</p><p class='left'><button type='button' class='dchip' data-date='tyres' data-name='Tyres' aria-label='Change tyre fitted date'>"+"<span class='dtxt'>"+(c.tyreDate?("Fitted "+nice(c.tyreDate)):"Add fitted date")+"</span><span class='pen' aria-hidden='true'>"+IC("edit")+"</span></button></p></div>"+btns([{lab:"Book change",job:"tyre"},{lab:"Compare tyres",href:"https://www.thetirelab.com/",ext:1,copyPlate:1}])+"</div>";
  try{remindBanner()}catch(e){}
  try{ if(window.D3Facts) D3Facts.render(); }catch(e){}
}
function heroFrameSize(){
  var hero=document.getElementById("hero");
  var r=hero&&hero.getBoundingClientRect();
  if(r&&r.width>20&&r.height>20) return {w:r.width,h:r.height};
  var vw=Math.min(440,window.innerWidth||360);
  return {w:Math.max(200,vw-24),h:150};
}
function loadImg(src){
  return new Promise(function(res,rej){
    var img=new Image();
    img.onload=function(){res(img)};
    img.onerror=function(){rej(new Error("Can't read that photo"))};
    img.src=src;
  });
}
function compressImg(img,maxEdge,quality){
  var w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
  var scale=Math.min(1,maxEdge/Math.max(w,h));
  var cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  var cv=document.createElement("canvas");
  cv.width=cw;cv.height=ch;
  cv.getContext("2d").drawImage(img,0,0,cw,ch);
  return cv.toDataURL("image/jpeg",quality||0.8);
}
function savePicGif(f){
  var r=new FileReader();
  r.onload=function(){
    var s=state();if(!s.cars.length)return;
    s.cars[s.i].photo=r.result;delete s.cars[s.i].photoFull;delete s.cars[s.i].photoPos;
    try{save(s)}catch(e){alert("Couldn't save that photo. Try a smaller picture.");return}
    paint();
  };
  r.readAsDataURL(f);
}
/* Car photo positioner (photo-pos.js): opens straight after picking a photo, and
   again from a tap on the hero. car.photo = the baked crop the hero shows;
   car.photoFull = the original (for re-positioning); car.photoPos = {v,z,x,y,r}. */
var photoSrcUrl="", photoNew=false;
function heroPlateHtml(){
  return window.D3Plate?D3Plate.posterHtml(car()):"";
}
function rememberHeroFrame(){
  var f=heroFrameSize(); try{ localStorage.setItem("d3.heroFrame",JSON.stringify({w:Math.round(f.w),h:Math.round(f.h)})); }catch(e){}
  return f;
}
function closePhotoPos(){
  if(window.D3PhotoPos) D3PhotoPos.close();
  if(photoSrcUrl){ try{URL.revokeObjectURL(photoSrcUrl)}catch(e){} photoSrcUrl=""; }
}
function savePositioned(res,isNew){
  var s=state();if(!s.cars.length)return;
  var c=s.cars[s.i];
  c.photo=res.photo;
  if(isNew||!c.photoFull) c.photoFull=compressImg(res.image,1280,0.8);
  c.photoPos=res.transform;
  try{save(s)}
  catch(e){
    delete c.photoFull; delete c.photoPos;
    try{save(s)}catch(e2){alert("Couldn't save that photo. Try a smaller picture.");return}
  }
  paint();
}
function openPhotoPos(src,transform,isNew){
  if(!window.D3PhotoPos) return;
  photoNew=!!isNew;
  D3PhotoPos.open({
    src:src, frame:rememberHeroFrame(), radius:"18px 18px 0 0", plate:heroPlateHtml(), plateOrigin:window.D3Plate?D3Plate.posterOrigin():"", transform:transform,
    onSet:function(res){ savePositioned(res,photoNew); closePhotoPos(); },
    onCancel:function(){ closePhotoPos(); },
    onChange:function(){ var p=document.getElementById("photoPick"); if(p) p.click(); }
  }).catch(function(){ alert("Can't open that photo."); closePhotoPos(); });
}
function startPhotoFile(f){
  if(!f)return;
  if(/gif/i.test(f.type)||/\.gif$/i.test(f.name)){closePhotoPos();savePicGif(f);return}
  if(photoSrcUrl){ try{URL.revokeObjectURL(photoSrcUrl)}catch(e){} }
  photoSrcUrl=URL.createObjectURL(f);
  openPhotoPos(photoSrcUrl,null,true);
}
function initPhotoPos(){}

var lastLooked = null;
function showFound(info){
  var found=document.getElementById("foundDetails");
  var hint=document.getElementById("plateHint");
  if(!info||!info.name){
    if(found){found.style.display="none";found.innerHTML="";}
    if(hint) hint.textContent="No details found for that plate.";
    if(window.D3CarProfile) try{ D3CarProfile.onFound(null); }catch(e){}
    lastLooked=null;
    return;
  }
  lastLooked=info;
  var nameEl=document.getElementById("fName");
  if(nameEl && !nameEl.value.trim()) nameEl.value=info.name;
  var bits=["<b>"+info.name+"</b>"];
  if(info.year) bits.push("Year: "+info.year);
  if(info.fuel) bits.push("Fuel: "+info.fuel);
  if(info.engine) bits.push("Engine: "+info.engine+" cc");
  if(info.mot) bits.push("MOT expires: "+info.mot);
  if(found){found.innerHTML=bits.join("<br>");found.style.display="block";}
  if(hint) hint.textContent="";
  window.applyPlateFields(info,{fuel:"fFuel",mot:"fMot"});
  if(window.D3CarProfile) try{ D3CarProfile.onFound(info); }catch(e){}
  if(info.src==="dvla"&&hint) hint.textContent="Found on the DVLA record. Add the model to Car name.";
  // Fill in the car's details straight away (no button). Anything you typed stays.
  if(window.D3CarFillUI) setTimeout(function(){ try{ D3CarFillUI.run({auto:true}); }catch(e){} },0);
}
function doLookup(){
  var plate=document.getElementById("fPlate").value;
  var hint=document.getElementById("plateHint");
  if(hint) hint.textContent="Looking up\u2026";
  if(!window.fillFromPlate){ if(hint) hint.textContent="Lookup not ready."; return; }
  window.fillFromPlate(plate,showFound);
  lookupTax(plate);
}
var taxAuto="";
function lookupTax(plate){
  var p=String(plate||"").toUpperCase().replace(/[^A-Z0-9]/g,""), f=document.getElementById("fTax"), h=document.getElementById("taxSorn");
  if(!p||!f||!window.D3Tax) return;
  if(h) h.hidden=true;
  window.D3Tax.fetch(p).then(function(r){
    if(!r||!r.ok) return;
    if(String(document.getElementById("fPlate").value||"").toUpperCase().replace(/[^A-Z0-9]/g,"")!==p) return;
    var mine=!f.value||f.value===taxAuto;
    if(r.due){ if(mine){ f.value=r.due; taxAuto=r.due; } }
    else if(/sorn/i.test(r.status||"")||/sorn/i.test(String((r.data||{}).raw||""))){ if(mine){ f.value=""; taxAuto=""; } if(h) h.hidden=false; }
  }).catch(function(){});
}
function extractPlate(text){
  var raw = String(text||"").toUpperCase();
  var fixes = {"O":"0","I":"1","L":"1","S":"5","B":"8","Z":"2","G":"6","Q":"0"};
  var clean = raw.replace(/[^A-Z0-9]/g,"");
  var patterns = [
    /[A-Z]{2}[0-9]{2}[A-Z]{3}/,
    /[A-Z][0-9]{1,3}[A-Z]{3}/,
    /[A-Z]{1,3}[0-9]{1,4}/,
    /[A-Z0-9]{7}/
  ];
  for(var p of patterns){
    var m = clean.match(p);
    if(m && m[0].length >= 6) return m[0];
  }
  var fixed = "";
  for(var i=0;i<clean.length;i++){
    fixed += fixes[clean[i]] || clean[i];
  }
  for(var p of patterns){
    var m = fixed.match(p);
    if(m && m[0].length >= 6) return m[0];
  }
  var seqs = clean.match(/[A-Z0-9]{6,8}/g);
  return (seqs && seqs[0]) || "";
}
function scanPlate(file){
  var hint=document.getElementById("plateHint");
  if(hint) hint.textContent="Scanning plate\u2026 (this can take a few seconds)";
  if(typeof Tesseract==="undefined"){
    var s=document.createElement("script"); s.src="./vendor/tesseract/tesseract.min.js?v=5.1.1";
    s.onload=function(){ scanPlate(file); };
    s.onerror=function(){ if(hint) hint.textContent="Plate reader could not load. Type the plate instead."; };
    document.head.appendChild(s); return;
  }
  var VB=new URL("vendor/tesseract/",location.href).href;
  var opts = {
    workerPath: VB+"worker.min.js", corePath: VB, langPath: VB.replace(/\/$/,""), gzip: true, workerBlobURL: false, cacheMethod: "none",
    logger: function(m){ if(m.status==="recognizing text" && hint) hint.textContent="Reading\u2026 "+Math.round((m.progress||0)*100)+"%"; },
    tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ",
    tessedit_pageseg_mode: "7"
  };
  Tesseract.recognize(file, "eng", opts).then(function(r){
    var raw = (r && r.data && r.data.text) || "";
    var found = extractPlate(raw);
    var plateEl = document.getElementById("fPlate");
    if(found && plateEl){
      plateEl.value = found; regCheck();
      if(hint) hint.textContent = "Plate found: " + found + " (raw: " + raw.replace(/\s+/g," ").slice(0,40) + ")";
      doLookup();
    }else{
      if(hint) hint.textContent = "Could not read a clear plate. Raw text: " + (raw.replace(/\s+/g," ").slice(0,60) || "(none)") + ". Try again or type it.";
    }
  }).catch(function(err){
    console.error(err);
    if(hint) hint.textContent = "Scan failed. Type the plate instead.";
  });
}
function openSheet(mode,opts){
  var c=mode==="add"?{}:car();
  document.getElementById("sheetTitle").textContent=mode==="add"?"Add car":"Edit car";
  // Change 22: optional Tyre size shown up front when adding a car; stays under Tyres when editing.
  (function(){ var f=document.getElementById("fTyreSize"), lab=f&&f.previousElementSibling, hint=document.getElementById("tyreSizeHint");
    if(!f||!lab) return;
    if(mode==="add"){ var m=document.getElementById("cpFields"); if(m){ m.insertAdjacentElement("afterend",lab); lab.insertAdjacentElement("afterend",f); if(hint) f.insertAdjacentElement("afterend",hint); } }
    else { var d=document.getElementById("fTyreDate"); if(d){ d.insertAdjacentElement("afterend",lab); lab.insertAdjacentElement("afterend",f); if(hint) f.insertAdjacentElement("afterend",hint); } }
  })();
  document.getElementById("fPlate").value=c.plate||"";
  document.getElementById("fName").value=mode==="add"?"":(c.nick||c.name||"");
  document.getElementById("fMot").value=c.mot||"";
  document.getElementById("fTax").value=c.tax||"";
  document.getElementById("fListPrice").value=c.listPrice||"";
  document.getElementById("fVedExempt").checked=c.vedExempt===true;
  document.getElementById("fIns").value=c.ins||"";
  document.getElementById("fOil").value=c.oil||"";
  document.getElementById("fBeltDate").value=c.beltDate||"";
  document.getElementById("fBeltYears").value=c.beltYears||"5";
  document.getElementById("fBeltMiles").value=c.beltMiles||"60000";
  document.getElementById("fTyreDate").value=c.tyreDate||"";
  document.getElementById("fTyreSize").value=c.tyreSize||"";
  document.getElementById("fTyreLife").value=c.tyreLife||"20000";
  document.getElementById("fMiles").value=c.miles||"12000";
  document.getElementById("fMpg").value=c.mpg||"";
  document.getElementById("fTank").value=c.tank||"";
  document.getElementById("fFuel").value=c.fuel||"petrol";
  if(window.D3CarFillUI) D3CarFillUI.onOpen(c,mode);
  document.getElementById("fGarage").value=c.motName||"";
  document.getElementById("fPhone").value=c.motPhone||"";
  document.getElementById("fEmail").value=c.motEmail||"";document.getElementById("fEmail").dataset.auto=c.motEmailAuto?"1":"";
  document.getElementById("fInsWeb").value=c.insWeb||"";
  document.getElementById("fInsName").value=c.insName||"";
  var _ph=document.getElementById("phoneHint");if(_ph)_ph.hidden=true;
  taxAuto="";var _ts=document.getElementById("taxSorn");if(_ts)_ts.hidden=true;
  var _wh=document.getElementById("webHint");if(_wh)_wh.hidden=true;delete document.getElementById("fGarage").dataset.web;var _ga=document.getElementById("garageAddr");if(_ga)_ga.hidden=true;var _gf=document.getElementById("fGarage");delete _gf.dataset.pc;var _es=document.getElementById("emailSearch");if(_es){_es.hidden=!c.motName;_es.href="https://www.google.com/search?q="+encodeURIComponent((c.motName||"")+" email")}delete document.getElementById("fEmail").dataset.found;
  if(mode!=="add"&&window.D3GarageContact&&!c.motEmail&&D3GarageContact.needs(c)){var _gname=c.motName;D3GarageContact.find(c).then(function(r){
    var em=document.getElementById("fEmail"),wh=document.getElementById("webHint");
    if(!r.email||document.getElementById("fGarage").value!==_gname||(em.value.trim()&&em.dataset.auto!=="1"))return;
    em.value=r.email;em.dataset.auto="1";em.dataset.found=r.email;if(wh){wh.textContent=D3GarageContact.hint(r.source);wh.hidden=false}
    var gf=document.getElementById("fGarage");if(r.postcode&&!gf.dataset.pc){gf.dataset.pc=r.postcode;gf.dataset.town=r.town||"";gf.dataset.pcFor=_gname}});}
  [["gService",[c.oil,c.beltDate]],["gTyres",[c.tyreDate]],["gGarage",[c.motName,c.motPhone,c.motEmail]]].forEach(function(g){var el=document.getElementById(g[0]);if(el)el.open=mode!=="add"&&g[1].some(function(v){return !!v});});
  document.getElementById("sheet").dataset.mode=mode;
  document.getElementById("sheet").className="sheet on";
  var found=document.getElementById("foundDetails");
  if(found){ found.style.display="none"; found.innerHTML=""; }
  var del=document.getElementById("btnDelete");
  if(del) del.style.display=mode==="add"?"none":"block";
  lastLooked=null;
  var hint=document.getElementById("plateHint");
  if(hint) hint.textContent="Enter the plate and press Search, or use the camera.";
  regCheck();
  if(window.D3CarProfile) try{ D3CarProfile.onOpen(c,mode); }catch(e){}
  if((opts&&opts.focusReg)||!regKey()) setTimeout(function(){ var f=document.getElementById("fPlate"); try{ f.scrollIntoView({block:"center"}); f.focus(); }catch(e){} },80);
}
// The registration is required: Save stays off until 2 to 8 letters/numbers are in (private and personal plates are fine)
function regKey(){ return String(document.getElementById("fPlate").value||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
function regCheck(){
  var k=regKey(), good=/^[A-Z0-9]{2,8}$/.test(k), b=document.getElementById("btnSave"), h=document.getElementById("regReq");
  if(b){ b.disabled=!good; b.setAttribute("aria-disabled",String(!good)); }
  if(h){ h.hidden=good; h.textContent=k.length>8?"A registration is 2 to 8 letters and numbers.":"Enter the registration to save."; }
  return good;
}
function step(dir){
  var s=state();
  if(!s.cars.length) return;
  s.i=(s.i+dir+s.cars.length)%s.cars.length;
  save(s);
  paint();
}
function on(id,fn){var el=document.getElementById(id); if(el) el.onclick=fn;}
initPhotoPos();
on("hero",function(e){
  if(e&&e.target&&e.target.closest&&e.target.closest("[data-addreg]")){ openSheet("edit",{focusReg:true}); return; }
  var c=car();
  if(c&&c.photo) openPhotoPos(c.photoFull||c.photo,c.photoFull?c.photoPos:null,false);
  else{var p=document.getElementById("photoPick");if(p)p.click()}
});
var pick=document.getElementById("photoPick");
if(pick) pick.onchange=function(){startPhotoFile(this.files&&this.files[0]);this.value=""};
on("prev",function(){step(-1)});
on("next",function(){step(1)});
on("btnAdd",function(){
  var s=state();
  if(s.cars.length>=20){ alert("Maximum 20 cars."); return; }
  openSheet("add");
});
on("btnEdit",function(){openSheet("edit")});
on("caption",function(){ if(car()) openSheet("edit"); });
(function(){ var cap=document.getElementById("caption"); if(!cap) return;
  cap.setAttribute("role","button"); cap.setAttribute("tabindex","0"); cap.setAttribute("title","Edit car"); cap.setAttribute("aria-label","Edit car");
  cap.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); if(car()) openSheet("edit"); } });
})();
on("btnLookup",doLookup);
var plateForm=document.getElementById("plateForm");
if(plateForm) plateForm.addEventListener("submit",function(e){e.preventDefault();doLookup();});
on("btnCam",function(){
  var cam=document.getElementById("plateCam");
  if(cam) cam.click();
});
var plateCam=document.getElementById("plateCam");
if(plateCam) plateCam.onchange=function(){
  var f=this.files&&this.files[0];
  if(f) scanPlate(f);
  this.value="";
};
var plateEl=document.getElementById("fPlate");
if(plateEl) plateEl.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();doLookup();}});
if(plateEl){
  plateEl.addEventListener("input",regCheck);
  plateEl.addEventListener("blur",function(){ var k=regKey(); if(k&&k.length<=8) plateEl.value=plate(k); regCheck(); });
}
var regReq=document.getElementById("regReq");
if(regReq) regReq.addEventListener("click",function(){ var f=document.getElementById("fPlate"); try{ f.scrollIntoView({block:"center"}); f.focus(); }catch(e){} });
var dues=document.getElementById("dues");
if(dues) dues.addEventListener("click",function(e){
  var b=e.target.closest("[data-job]");
  if(b){ openBook(b.getAttribute("data-job")); return; }
  var dateEl = e.target.closest("[data-date]");
  if(dateEl){
    var key = dateEl.getAttribute("data-date");
    var niceName = dateEl.getAttribute("data-name") || key;
    var s=state(), c=s.cars[s.i];
    var current = "";
    if(key==="mot") current=c.mot||"";
    else if(key==="tax") current=c.tax||"";
    else if(key==="insurance") current=c.ins||"";
    else if(key==="fullservice") current=c.oil||"";
    else if(key==="timingbelt") current=c.beltDate||"";
    else if(key==="tyres") current=c.tyreDate||"";
    var rType={mot:"mot",tax:"tax",insurance:"insurance",fullservice:"service",timingbelt:"belt",tyres:"tyres"}[key];
    var R=window.D3Rem&&rType?D3Rem.load():null, rt=R&&R.types[rType];
    var LEADS=[[1,"1 day"],[3,"3 days"],[7,"1 week"],[14,"2 weeks"],[21,"3 weeks"],[30,"1 month"]];
    var REP=[[1,"Daily"],[2,"Every other day"],[3,"Every 3 days"],[7,"Weekly"],[0,"Once only"]];
    var known=rt&&LEADS.some(function(l){return l[0]===rt.lead});
    var remHtml=rt?'<div class="remBox"><div class="remHead"><b>Reminder</b><label class="tg"><input type="checkbox" id="remOn"'+(rt.on?' checked':'')+'/><span></span></label></div>'+
      '<div id="remOpts"'+(rt.on?'':' style="opacity:.45"')+'><label>Start reminding</label><select id="remLead">'+LEADS.map(function(l){return '<option value="'+l[0]+'"'+(l[0]===rt.lead?' selected':'')+'>'+l[1]+' before</option>'}).join("")+'<option value="c"'+(known?'':' selected')+'>Custom…</option></select>'+
      '<div id="remCust"'+(known?' style="display:none"':'')+'><label>Days before</label><input type="number" min="0" max="365" inputmode="numeric" id="remDays" value="'+rt.lead+'"/></div>'+
      '<label>Repeat</label><select id="remEvery">'+REP.map(function(r){return '<option value="'+r[0]+'"'+(r[0]===rt.every?' selected':'')+'>'+r[1]+'</option>'}).join("")+'</select></div></div>':'';
    var sheet=document.createElement("div");
    sheet.className="sheet on";
    sheet.style.zIndex="30";
    var isBelt = key==="timingbelt";
    var lab = isBelt ? "Date the belt was fitted" : (key==="tyres" ? "Date the tyres were fitted" : "New expiry date");
    var note = isBelt ? '<p class="left" style="margin-top:8px">Next change: fitted date + '+(c.beltYears||5)+' years (set in Edit).</p>' : '';
    sheet.innerHTML='<div class="panel"><h2>Edit '+niceName+'</h2><label>'+lab+'</label><input type="date" id="dateCal" value="'+current+'" style="font-size:18px;padding:12px;width:100%"/>'+note+remHtml+'<div style="margin-top:14px"><button class="btn" id="dateOk" data-ico="save" style="background:var(--accent) !important;background-image:none !important;color:#0b0c0e !important">Save</button><button class="btn" id="dateCancel" data-ico="back">Back</button></div></div>';
    document.body.appendChild(sheet);
    if(rt){ sheet.querySelector("#remOn").onchange=function(){ sheet.querySelector("#remOpts").style.opacity=this.checked?"":".45"; };
      sheet.querySelector("#remLead").onchange=function(){ sheet.querySelector("#remCust").style.display=this.value==="c"?"":"none"; }; }
    sheet.querySelector("#dateCancel").onclick=function(){ sheet.remove(); };
    sheet.querySelector("#dateOk").onclick=function(){
      var newDate=sheet.querySelector("#dateCal").value;
      if(!newDate){ alert("Please pick a date."); return; }
      var before=JSON.parse(JSON.stringify(c));
      if(key==="mot") c.mot=newDate;
      else if(key==="tax") c.tax=newDate;
      else if(key==="insurance") c.ins=newDate;
      else if(key==="fullservice") c.oil=newDate;
      else if(key==="timingbelt") c.beltDate=newDate;
      else if(key==="tyres") c.tyreDate=newDate;
      if(rt){ var lv=sheet.querySelector("#remLead").value, ld=lv==="c"?parseInt(sheet.querySelector("#remDays").value,10):+lv;
        rt.on=sheet.querySelector("#remOn").checked; if(ld>=0&&ld<=365) rt.lead=ld; rt.every=+sheet.querySelector("#remEvery").value; delete rt.daily;
        D3Rem.save(R); }
      if(window.D3Diy) try{ D3Diy.onEdit(before,c); }catch(e){}
      save(s);
      paint();
      sheet.remove();
    };
    return;
  }
});
on("btnClose",function(){document.getElementById("sheet").className="sheet"});
on("btnCClose",function(){document.getElementById("contact").className="sheet"});
on("btnDelete",function(){
  var s=state();
  var c=car();
  var name=c.nick||c.name||c.plate||"this car";
  if(!confirm("Are you sure you want to delete "+name+" from your garage?")) return;
  s.cars.splice(s.i,1);
  if(s.i>=s.cars.length) s.i=Math.max(0,s.cars.length-1);
  save(s);
  paint();
  document.getElementById("sheet").className="sheet";
});
on("btnSave",function(){
  var s=state(),mode=document.getElementById("sheet").dataset.mode;
  if(mode==="add" && s.cars.length>=20){ alert("Maximum 20 cars."); return; }
  if(!regCheck()){ var _f=document.getElementById("fPlate"); try{ _f.focus(); }catch(e){} return; }
  var c=mode==="add"?{id:"c"+Math.random().toString(36).slice(2,8),photo:""}:s.cars[s.i];
  var before=mode==="add"?{}:JSON.parse(JSON.stringify(c));
  var looked = lastLooked || {};
  var plateNow=document.getElementById("fPlate").value.toUpperCase();
  var plateKey=plateNow.replace(/[^A-Z0-9]/g,"");
  if(looked.plate && looked.plate!==plateKey) looked={};
  var typed=document.getElementById("fName").value.trim();
  c.nick=typed || looked.name || c.nick || plate(plateNow) || "Car";
  c.name=c.nick;
  if(D3Rem.vrn(c.plate)!==plateKey)["make","model","modelFix","odometer","odometerDate","odometerUnit","garageBookings","garageBookingDrafts","year","co2","bhp","tq","s060","mph","kg","specSrc","ves","watch","firstUsedDate","firstUsedApprox","euro"].forEach(function(k){delete c[k]});
  if(looked.engine) c.engine = looked.engine;
  ["make","model","odometer","odometerDate","odometerUnit"].forEach(function(k){if(looked[k])c[k]=looked[k]});
  if(looked.plate){ c.motChecked = Date.now(); }
  c.plate=plateKey; // stored upper case with no spaces; shown with the standard spacing
  c.mot=document.getElementById("fMot").value;
  c.tax=document.getElementById("fTax").value;
  var _lp=parseInt(document.getElementById("fListPrice").value,10); if(_lp>0) c.listPrice=_lp; else delete c.listPrice;
  if(document.getElementById("fVedExempt").checked) c.vedExempt=true; else delete c.vedExempt;
  c.ins=document.getElementById("fIns").value;
  c.oil=document.getElementById("fOil").value;
  c.beltDate=document.getElementById("fBeltDate").value;
  c.beltYears=document.getElementById("fBeltYears").value||"5";
  c.beltMiles=document.getElementById("fBeltMiles").value||"60000";
  c.tyreDate=document.getElementById("fTyreDate").value;
  c.tyreLife=document.getElementById("fTyreLife").value||"20000";
  c.tyreSize=normTyreSize(document.getElementById("fTyreSize").value);
  c.miles=document.getElementById("fMiles").value||"12000";
  c.mpg=document.getElementById("fMpg").value;
  c.tank=document.getElementById("fTank").value;if(c.tank)c.tankAsked=1;
  if(window.D3CarFillUI) try{ D3CarFillUI.onSave(c,looked); }catch(e){}
  c.fuel=document.getElementById("fFuel").value;
  c.motName=document.getElementById("fGarage").value;
  c.motPhone=document.getElementById("fPhone").value;
  var _prevGarage=c.motName;
  c.motEmail=document.getElementById("fEmail").value;
  c.motEmailAuto=!!(c.motEmail.trim()&&document.getElementById("fEmail").dataset.auto==="1");
  var _gp=document.getElementById("fGarage");
  if(_gp.dataset.pc&&_gp.dataset.pcFor===_gp.value){c.motPostcode=_gp.dataset.pc;c.motTown=_gp.dataset.town||""}
  else if(_prevGarage!==undefined&&before&&before.motName!==c.motName){delete c.motPostcode;delete c.motTown}
  if(window.D3GarageRemember) try{ D3GarageRemember(); }catch(e){}
  var _gw=document.getElementById("fGarage");if(_gw.dataset.web&&_gw.dataset.webFor===_gw.value)c.motWeb=_gw.dataset.web;
  c.insWeb=document.getElementById("fInsWeb").value;
  c.insName=document.getElementById("fInsName").value.trim();
  if(mode==="add"){s.cars.push(c);s.i=s.cars.length-1}
  if(window.D3Diy) try{ D3Diy.onEdit(before,c); }catch(e){}
  save(s);paint();document.getElementById("sheet").className="sheet";
  if(typeof syncDates==="function") syncDates();
});
// Car swipe (anywhere on the screen) lives in swipe-cars.js + home-swipe.js
function goEmpty(){
  var v=document.getElementById("emptyPlate").value.trim();
  openSheet("add");
  if(v){ document.getElementById("fPlate").value=v; regCheck(); doLookup(); }
}
on("emptyGo",goEmpty);
var emptyForm=document.getElementById("emptyForm");
if(emptyForm) emptyForm.addEventListener("submit",function(e){ e.preventDefault(); goEmpty(); });
var ep=document.getElementById("emptyPlate");
if(ep) ep.addEventListener("keydown",function(e){ if(e.key==="Enter"){ e.preventDefault(); goEmpty(); } });
paint();
var dateSynced={}, taxSynced={};
var MOT_RECHECK_MS=7*86400000;
function plateKey(p){ return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
function findCarBy(s,plate){
  for(var k=0;k<s.cars.length;k++){ if(plateKey(s.cars[k].plate)===plate) return s.cars[k]; }
  return null;
}
function syncDates(){
  var c=car();
  var plate=plateKey(c.plate);
  if(!plate) return;
  // MOT expiry from the DVSA history.
  if(!dateSynced[plate] && window.fetchMotVehicle && !(c.motChecked && (Date.now()-c.motChecked) < MOT_RECHECK_MS)){
    dateSynced[plate]=1;
    window.fetchMotVehicle(plate).then(function(info){
      var s=state(), target=findCarBy(s,plate);
      if(!target) return;
      if(!info||!info.ok){
        // Not found or proxy down: back off for a day instead of retrying every load.
        target.motChecked=Date.now()-MOT_RECHECK_MS+86400000;
        save(s);
        return;
      }
      target.motChecked=Date.now();
      if(info.make)target.make=info.make;if(info.model)target.model=(target.modelFix&&String(info.model).toUpperCase()===String(target.modelFix.from).toUpperCase())?target.modelFix.to:info.model;
      var latest=(info.tests||[]).slice().sort(function(a,b){return String(b.completedDate||"").localeCompare(String(a.completedDate||""))})[0];
      if(latest&&latest.odometerValue){target.odometer=latest.odometerValue;target.odometerDate=String(latest.completedDate||"").slice(0,10);target.odometerUnit=latest.odometerUnit||"mi";}
      var exp="";
      var tests=(info&&info.tests)||[];
      for(var i=0;i<tests.length;i++){
        if(tests[i].expiryDate){exp=String(tests[i].expiryDate).slice(0,10);break;}
      }
      if(exp) target.mot=exp;
      save(s);
      if(exp) paint();
    }).catch(function(){});
  }
  // Tax renewal date from GOV.UK (same rules as tax.html).
  if(!taxSynced[plate] && window.D3Tax && !(c.taxChecked && (Date.now()-c.taxChecked) < MOT_RECHECK_MS)){
    taxSynced[plate]=1;
    window.D3Tax.fetch(plate).then(function(r){
      var s=state(), target=findCarBy(s,plate);
      if(!target) return;
      if(!r||!r.ok){
        target.taxChecked=Date.now()-MOT_RECHECK_MS+86400000;
        save(s);
        return;
      }
      target.taxChecked=Date.now();
      var changed=false;
      if(r.due && target.tax!==r.due){ target.tax=r.due; changed=true; }
      save(s);
      if(changed) paint();
    }).catch(function(){});
  }
}
syncDates();
if("serviceWorker" in navigator){navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"}).catch(function(){});}
remindHash();

/* Wallet on the website: show the phone's verification sheet (WebAuthn passkey, face /
   fingerprint / screen lock) from the tap itself, then open the Wallet already unlocked.
   In the Android app the Wallet page shows Android's own sheet as it opens instead. */
(function(){
  function init(){
  var L=window.D3WalletLock, sheet=false;
  var a=document.querySelector('a[href="wallet.html"]');
  if(!L||!a) return;
  var native=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  if(native) return;
  L.systemSheet().then(function(v){ sheet=!!v; }).catch(function(){});
  a.addEventListener("click",function(e){
    if(!sheet||L.unlocked()) return;
    e.preventDefault();
    sessionStorage.removeItem("d3.walletNoAuto");
    L.unlock().then(function(ok){
      if(!ok) sessionStorage.setItem("d3.walletNoAuto","1");
      location.href="wallet.html";
    },function(){ sessionStorage.setItem("d3.walletNoAuto","1"); location.href="wallet.html"; });
  });
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else setTimeout(init,0);
})();

/* Backup reminder 7 days after the first car (backup-remind.js): in-app card on open. */
(function(){ function go(){ if(window.D3BackupRemind){ D3BackupRemind.markFirstUse(); D3BackupRemind.check(); } } setTimeout(go,1200); })();

// Tyre size (optional, e.g. 225/45 R17): tidy the format on leaving the field; light check only, never blocks saving.
function normTyreSize(v){
  v=String(v||"").trim().toUpperCase().replace(/\s+/g," ");
  var m=v.replace(/\s/g,"").match(/^(\d{3})\/(\d{2})(Z?)R(\d{2}(?:\.\d)?C?)$/);
  return m?m[1]+"/"+m[2]+" "+m[3]+"R"+m[4]:v;
}
(function(){
  var f=document.getElementById("fTyreSize"),h=document.getElementById("tyreSizeHint");
  if(!f)return;
  f.addEventListener("blur",function(){
    f.value=normTyreSize(f.value);
    if(h)h.hidden=!f.value||/^\d{3}\/\d{2} Z?R?\d{2}(\.\d)?C?$/.test(f.value);
  });
})();
