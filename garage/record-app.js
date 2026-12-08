/* Driv3 Record hub: auto (Bluetooth, Android app) + manual journey tracking, dashcam link, recent journeys.
   Journeys are saved to localStorage "gt.driveLog" (same store as the Drive diary). Settings: "gt.trackCfg". */
(function(){
  var C=window.Capacitor, NATIVE=!!(C&&C.isNativePlatform&&C.isNativePlatform()), T=NATIVE&&C.Plugins&&C.Plugins.Driv3Track;
  var $=function(id){return document.getElementById(id)};
  var L_PER_GAL=4.54609;
  function car(){try{var s=JSON.parse(localStorage.getItem("gt.garage")||"null");return s&&s.cars&&(s.cars[s.i]||s.cars[0])||{}}catch(e){return {}}}
  function cfg(){try{return JSON.parse(localStorage.getItem("gt.trackCfg")||"null")||{}}catch(e){return {}}}
  function setCfg(o){var c=Object.assign(cfg(),o);localStorage.setItem("gt.trackCfg",JSON.stringify(c));return c}
  function logs(){try{return JSON.parse(localStorage.getItem("gt.driveLog")||"[]")}catch(e){return []}}
  function money(x){return "£"+(+x||0).toFixed(2)}
  function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function dur(ms){var m=Math.max(0,Math.round(ms/60000));return m>=60?Math.floor(m/60)+"h "+(m%60)+"m":m+" min"}

  // --- mpg + LIVE price (fuel-live.js -> prices.json, same source as Route costs) ---
  var c0=cfg(), g=car(), LIVE=null;
  if(c0.v!==2){ // migrate: earlier version stored a manual price that blocked live updates
    delete c0.ppl; delete c0.pplSet; c0.useOwn=false; c0.v=2; localStorage.setItem("gt.trackCfg",JSON.stringify(c0));
  }
  var FO=window.D3Fuel?D3Fuel.fuelOf(g):{fuel:"petrol"}, ELEC=FO.fuel==="electric";
  if(ELEC){ $("mpgLab").textContent="Miles per kWh"; $("mpg").step="0.1"; $("mpg").min="1"; $("ownLab").textContent="Use my own price (p/kWh)"; }
  $("mpg").value=c0[ELEC?"mikwh":"mpg"]||(ELEC?(+g.mikwh||3.5):(g.mpg||38));
  $("useOwn").checked=!!c0.useOwn; $("ownBox").classList.toggle("hide",!c0.useOwn); if(c0.ownPrice) $("ppl").value=c0.ownPrice;
  function price(){ return $("useOwn").checked&&+$("ppl").value?+$("ppl").value:(LIVE&&LIVE.price||0); }
  function unit(){ return ELEC?"p/kWh":"p/litre"; }
  function cost(miles,eff,pr){ return ELEC?miles/Math.max(+eff||1,0.5)*((+pr||0)/100):miles/Math.max(+eff||1,1)*L_PER_GAL*((+pr||0)/100); }
  function fuelLine(){
    var lab=ELEC?"Electricity":(window.D3Fuel?D3Fuel.LABEL[FO.grade||FO.fuel]||D3Fuel.LABEL[FO.fuel]:FO.fuel), pr=price(), own=$("useOwn").checked;
    var hm=function(d){return new Date(d).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});};
    var asof=LIVE&&(LIVE.asOf||LIVE.date);
    var sub=own?"Your own price":LIVE?(LIVE.stale?"Last known UK average"+(asof?" · as of "+asof:""):(asof?"UK average as of "+asof:"Live UK average")):"Checking live price…";
    if(!FO.known) sub+=" · fuel guessed, set it in Edit car";
    $("fuelLine").innerHTML="<span class='fbig'>"+esc(lab)+" <b>"+(pr?pr.toFixed(1)+(ELEC?"p/kWh":"p/L"):"—")+"</b></span><span class='fsub'>"+esc(sub)+"</span>";
  }
  function costLine(){ var e=+$("mpg").value||(ELEC?3.5:38), pr=price(); fuelLine();
    $("costLine").textContent=pr?("About "+money(cost(1,e,pr))+" per mile"):""; }
  function pushNative(){ if(!T) return; var pr=price(); if(!pr) return; var r=D3Fuel.nativeRate(+$("mpg").value,pr,ELEC); r.fuel=FO.fuel; if(PL()) r.plate=PL(); T.configure(r).catch(function(){}); }
  $("mpg").addEventListener("change",function(){ var o={}; o[ELEC?"mikwh":"mpg"]=+this.value||null; setCfg(o); costLine(); pushNative(); });
  $("useOwn").addEventListener("change",function(){ $("ownBox").classList.toggle("hide",!this.checked); setCfg({useOwn:this.checked}); costLine(); pushNative(); });
  $("ppl").addEventListener("change",function(){ setCfg({ownPrice:+this.value||null}); costLine(); pushNative(); });
  if(window.D3Fuel) D3Fuel.live(g).then(function(l){ LIVE=l; costLine(); pushNative(); });
  costLine();

  // --- recent journeys ---
  function PL(){ return window.D3Car?D3Car.curVrn():""; }
  function mine(){ return logs().filter(function(t){ return !window.D3Car||D3Car.owns(t.plate); }); }
  function renderList(){
    if(!$("jList")) return;
    var list=mine().slice().sort(function(a,b){return (b.when||0)-(a.when||0)}).slice(0,12);
    $("jList").innerHTML=list.length?list.map(function(t){
      var d=new Date(t.when||0), when=d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})+" "+d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
      var how=t.auto?"🔵 Bluetooth":(t.hasClip||(!t.trackOnly&&t.trackOnly!==undefined)?"🎥 Dashcam":"📍 Manual");
      var route=(t.from||t.to)?esc((t.from||"Start")+" → "+(t.to||"Finish")):"";
      return "<div class='j'><div><div class='w'>"+esc(when)+"</div><div class='s'>"+how+" · "+(+t.miles||0).toFixed(1)+" mi · "+dur((t.end||t.when)-(t.when||0))+(route?" · "+route:"")+"</div></div><div class='c'>"+money(t.cost)+"</div></div>";
    }).join(""):"<p class='muted'>No journeys yet.</p>";
    var all=mine(), m=all.reduce(function(s,t){return s+(+t.miles||0)},0), c=all.reduce(function(s,t){return s+(+t.cost||0)},0);
    $("jTotal").textContent=all.length?(all.length+" journey"+(all.length>1?"s":"")+" · "+m.toFixed(1)+" mi · "+money(c)+" in total"):"";
  }
  function saveJourney(t){ if(!t.plate&&PL()) t.plate=PL(); var l=logs().filter(function(x){return x.id!==t.id}); l.unshift(t); localStorage.setItem("gt.driveLog",JSON.stringify(l.slice(0,500))); renderList(); }
  renderList();

  // --- manual journey (browser GPS, or native service in the app) ---
  var on=false, watch=null, prev=null, miles=0, started=0, timer=null, wake=null;
  function hav(a,b){var R=3958.8,dLat=(b.lat-a.lat)*Math.PI/180,dLon=(b.lon-a.lon)*Math.PI/180;var x=Math.sin(dLat/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(x)))}
  function showLive(m){ $("lvMiles").textContent=(+m||0).toFixed(2); $("lvCost").textContent=money(cost(m,$("mpg").value,price()));
    var s=Math.round((Date.now()-started)/1000); $("lvTime").textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0"); }
  function uiOn(v){ on=v; $("jBtn").textContent=v?"Stop journey":"Start journey"; $("jBtn").className="btn "+(v?"stop":"go"); $("live").classList.toggle("hide",!v); }
  async function startWeb(){
    if(!navigator.geolocation){ $("jErr").textContent="GPS isn't available on this phone."; return; }
    miles=0; prev=null; started=Date.now(); uiOn(true); if(price()) $("jErr").textContent="";
    if(navigator.wakeLock){ try{ wake=await navigator.wakeLock.request("screen"); }catch(e){} }
    watch=navigator.geolocation.watchPosition(function(p){
      var here={lat:p.coords.latitude,lon:p.coords.longitude};
      if(prev&&p.coords.accuracy<=45){ var d=hav(prev,here); if(d>0.002&&d<2) miles+=d; }
      prev=here; showLive(miles);
    },function(e){ if(on&&e.code===1) $("jErr").textContent="Location is off for Trac3 — allow it in your phone settings."; },{enableHighAccuracy:true,maximumAge:1000,timeout:15000});
    timer=setInterval(function(){ showLive(miles); },1000);
  }
  function stopWeb(){
    if(watch!=null) navigator.geolocation.clearWatch(watch); watch=null; clearInterval(timer);
    if(wake){ try{ wake.release(); }catch(e){} wake=null; }
    var mpg=+$("mpg").value||(ELEC?3.5:38), ppl=price();
    saveJourney({id:"m"+started,when:started,end:Date.now(),miles:+miles.toFixed(2),cost:+cost(miles,mpg,ppl).toFixed(2),mpg:ELEC?undefined:mpg,mikwh:ELEC?mpg:undefined,ppl:ppl,fuel:FO.fuel,from:"",to:"",trackOnly:true,source:"manual"});
    uiOn(false);
  }
  // App-style explanation shown once, right before each Android permission prompt.
  var WHY={location:"Trac3 uses your location while a journey is recording to measure the miles. It stays on this phone.",
    background:"Trac3 collects location data to enable automatic journey recording even when the app is closed or not in use.",
    bluetooth:"Trac3 needs Nearby devices to see when your phone connects to your car’s Bluetooth.",
    notifications:"Trac3 shows a notification while a journey records, and a summary of miles and cost when it ends.",
    battery:"So journeys can start in the background, allow Trac3 to run without battery restrictions on the next screen."};
  var RAW=T; if(T){ T={status:function(o){return RAW.status(o)},configure:function(o){return RAW.configure(o)},devices:function(){return RAW.devices()},startJourney:function(){return RAW.startJourney()},stopJourney:function(){return RAW.stopJourney()},takeJourneys:function(){return RAW.takeJourneys()}};
    var _ask=function(o){return RAW.ask(o)}; T.ask=function(o){ if(o&&o.what==="background") return bgAsk(); var k="driv3.why."+o.what; if(WHY[o.what]&&!localStorage.getItem(k)){ alert(WHY[o.what]); localStorage.setItem(k,"1"); } return _ask(o); }; }
  /* Play policy: a prominent in-app disclosure right before Android's "Allow all the time" (background location) screen.
     Shown every time background location is about to be requested, so it is always in the flow and in the review video. */
  function bgDisclose(){
    return new Promise(function(resolve){
      var old=document.getElementById("bgDisc"); if(old) old.remove();
      var bg=document.createElement("div"); bg.id="bgDisc";
      bg.setAttribute("role","dialog"); bg.setAttribute("aria-modal","true"); bg.setAttribute("aria-labelledby","bgDiscT");
      bg.style.cssText="position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.66);display:flex;align-items:flex-end;justify-content:center;padding:14px";
      bg.innerHTML='<div style="width:100%;max-width:440px;background:#161618;border:1px solid #2a2a2e;border-radius:20px;padding:18px 16px calc(14px + env(safe-area-inset-bottom))">'+
        '<h2 id="bgDiscT" style="margin:0 0 8px;font-size:18px;font-weight:650">Location when Trac3 is closed</h2>'+
        '<p style="margin:0 0 8px;color:#f2f2f2;font-size:15px;line-height:1.45">'+WHY.background+'</p>'+
        '<p style="margin:0 0 14px;color:#bdbdbd;font-size:14px;line-height:1.45">This lets auto journeys (and dashcam auto-start) record your miles and fuel cost when your car\u2019s Bluetooth connects, with Trac3 closed. Journeys are saved only on this phone. Your location is never sold or shared.</p>'+
        '<p style="margin:0 0 12px;color:#8b8b8b;font-size:13px;line-height:1.4">On the next screen, choose \u201cAllow all the time\u201d.</p>'+
        '<button type="button" class="btn go" id="bgDiscGo" style="margin-bottom:8px">Continue</button>'+
        '<button type="button" class="btn" id="bgDiscNo">Not now</button></div>';
      document.body.appendChild(bg);
      function done(ok){ bg.remove(); resolve(ok); }
      bg.querySelector("#bgDiscGo").onclick=function(){ done(true); };
      bg.querySelector("#bgDiscNo").onclick=function(){ done(false); };
    });
  }
  async function bgAsk(){
    var s=await RAW.status();
    if(s.background) return s;
    if(!(await bgDisclose())) return s;
    return RAW.ask({what:"background"});
  }
  async function ensureLoc(){ var s=await T.status(); if(!s.location) s=await T.ask({what:"location"}); if(!s.notifications) await T.ask({what:"notifications"}); return s.location; }
  /* Manual start: make sure a fuel price is loaded first, otherwise the £ figure would stay at £0.00. */
  async function ensurePrice(){
    if(price()||!window.D3Fuel) return;
    try{ var l=await D3Fuel.live(car()); if(l){ LIVE=l; costLine(); } }catch(e){}
    if(!price()){ $("jErr").textContent="No fuel price yet, so the cost can't be worked out. Add your own price under Trip cost."; var f=$("costFold"); if(f) f.open=true; }
  }
  $("jBtn").onclick=async function(){
    if(!on) await ensurePrice();
    if(T){
      try{
        if(on){ await T.stopJourney(); clearInterval(timer); uiOn(false); setTimeout(pull,1200); return; }
        if(!(await ensureLoc())){ $("jErr").textContent="Location permission is needed to measure the journey."; return; }
        pushNative(); await T.startJourney(); started=Date.now(); uiOn(true); timer=setInterval(nativeLive,2000);
      }catch(e){ $("jErr").textContent=String(e&&e.message||e); }
      return;
    }
    on?stopWeb():startWeb();
  };

  // --- automatic (Android app only) ---
  var ICO=function(k){ return (window.dipstickIcon&&window.dipstickIcon(k))||""; };
  if(!T){
    $("autoOn").checked=false;
    $("webSetup").classList.remove("hide");
    $("autoOn").onchange=function(){ this.checked=false; $("webNote").classList.remove("hide"); $("webNote").scrollIntoView({block:"nearest"}); $("webNote").style.outline="2px solid #f59e0b"; setTimeout(function(){ $("webNote").style.outline=""; },1500); };
    $("manNote").textContent="Manual start and stop. GPS distance.";
    return;
  }
  $("nativeBox").classList.remove("hide");
  $("manNote").textContent="Manual start and stop. Records with the screen off.";
  var ST={}, PAIRED=[], NEAR={}, LINK="", LINKNAME="", scanning=false;
  function say(t){ $("autoMsg").textContent=t||""; }
  var PERMS=[["location","Location"],["background","Location all the time"],["bluetooth","Nearby devices"],["notifications","Notifications"],["batteryOk","Battery unrestricted"]];
  function allOk(s){ return PERMS.every(function(r){ return !!s[r[0]]; }); }
  function permLine(s){
    LASTS=s; var ok=allOk(s);
    var all="<button type='button' class='ck all"+(ok?" on":"")+"' id='permAll' data-all='1' role='checkbox' aria-checked='"+ok+"'><span class='box'></span><span class='l'><b>"+(ok?"All allowed":"Select all")+"</b><small>"+(ok?"Auto journeys can run in the background":"Allow everything in one go")+"</small></span></button>";
    $("perms").innerHTML=all+PERMS.map(function(r){ var g=!!s[r[0]], ask=r[0]==="batteryOk"?"battery":r[0];
      return "<div class='ck'><span class='st"+(g?"":" no")+"'>"+(g?ICO("check"):"")+"</span><span class='l'>"+r[1]+"</span>"+(g?"":"<button type='button' data-ask='"+ask+"'>Allow</button>")+"</div>"; }).join("");
  }
  /* One tap: Android's single prompt for location + Bluetooth + notifications, then the two
     screens Android keeps separate (location all the time, battery). */
  async function allowAll(){
    var b=$("permAll"); if(b) b.disabled=true; say("");
    try{
      var s=RAW.askAll?await RAW.askAll():null;
      if(!s){ s=await RAW.ask({what:"location"}); s=await RAW.ask({what:"bluetooth"}); s=await RAW.ask({what:"notifications"}); }
      if(s.location&&!s.background) s=await bgAsk().catch(function(){ return s; });
      if(!s.batteryOk) await RAW.ask({what:"battery"}).catch(function(){});
    }catch(e){}
    if($("permAll")) $("permAll").disabled=false; setTimeout(refresh,600);
  }
  $("perms").onclick=async function(e){ var all=e.target.closest("[data-all]"); if(all){ if(!all.classList.contains("on")) allowAll(); return; }
    var b=e.target.closest("[data-ask]"); if(!b) return;
    var w=b.getAttribute("data-ask"); if(w==="background"){ var s=await T.status(); if(!s.location){ await T.ask({what:"location"}); }  }
    await T.ask({what:w}).catch(function(){}); setTimeout(refresh,600); };
  function isConn(mac){
    mac=String(mac||"").toUpperCase(); if(!mac) return false;
    if(ST.running&&String(ST.liveMac||"").toUpperCase()===mac) return true;
    return PAIRED.some(function(d){ return String(d.mac).toUpperCase()===mac&&d.connected; });
  }
  function row(d,near){
    var sel=String(d.mac).toUpperCase()===String(LINK).toUpperCase(), con=isConn(d.mac);
    var sub=con?"<span class='con'>Connected</span>":(near?(d.bonded?"Paired":"Tap to pair and use"):(sel?"Your car":"Tap to use as your car"));
    return "<button type='button' class='dv"+(sel?" sel":"")+"' data-mac='"+esc(d.mac)+"' data-name='"+esc(d.name)+"'"+(near&&!d.bonded?" data-pair='1'":"")+">"+
      "<span class='bi'>"+ICO("bluetooth")+"</span><span class='t'><b>"+esc(d.name)+"</b><span>"+sub+"</span></span><span class='pick'></span></button>";
  }
  /* Device order: the connected one pinned on top, then most used first (gt.btUse = {MAC: times chosen}), then the chosen car, then A-Z. */
  function useMap(){ try{ return JSON.parse(localStorage.getItem("gt.btUse")||"{}")||{}; }catch(e){ return {}; } }
  function bumpUse(mac){ mac=String(mac||"").toUpperCase(); if(!mac) return; var m=useMap(); m[mac]=(+m[mac]||0)+1; try{ localStorage.setItem("gt.btUse",JSON.stringify(m)); }catch(e){} }
  function ordered(list,tie){
    var u=useMap(), up=function(k){ return String(k).toUpperCase(); };
    return list.slice().sort(function(a,b){
      var ca=isConn(a.mac)?1:0, cb=isConn(b.mac)?1:0; if(ca!==cb) return cb-ca;
      var ua=+u[up(a.mac)]||0, ub=+u[up(b.mac)]||0; if(ua!==ub) return ub-ua;
      var sa=up(a.mac)===up(LINK)?1:0, sb=up(b.mac)===up(LINK)?1:0; if(sa!==sb) return sb-sa;
      return tie?tie(a,b):String(a.name||"").localeCompare(String(b.name||""));
    });
  }
  // The device lists scroll inside a box about 4½ rows tall (the half row shows there is more).
  function fitDevs(){ var f=document.querySelector(".devs .dv"); if(f&&f.offsetHeight) document.documentElement.style.setProperty("--devsH",Math.round(f.offsetHeight*4.5)+"px"); }
  $("autoSetup").addEventListener("toggle",fitDevs);
  function paint(){
    $("paired").innerHTML=PAIRED.length?ordered(PAIRED).map(function(d){ return row(d,false); }).join(""):"<p class='empty'>"+(ST.bluetooth?"No paired devices yet. Search below, or pair in your phone’s Bluetooth settings.":"Allow Nearby devices to see your car.")+"</p>";
    var pm={}; PAIRED.forEach(function(d){ pm[String(d.mac).toUpperCase()]=1; });
    var nl=Object.keys(NEAR).map(function(k){ return NEAR[k]; }).filter(function(d){ return !pm[String(d.mac).toUpperCase()]; })
    ;nl=ordered(nl,function(a,b){ return (b.rssi||-999)-(a.rssi||-999); });
    $("nearby").innerHTML=nl.length?nl.map(function(d){ return row(d,true); }).join(""):"<p class='empty'>"+(scanning?"Searching…":"Tap Search to find devices near you.")+"</p>";
    $("scanBtn").innerHTML=scanning?"<span class='spin'></span>Searching":"<span class='si' aria-hidden='true'>"+ICO("search")+"</span>Search";
    fitDevs();
    $("btOff").classList.toggle("hide",ST.bluetoothOn!==false||ST.hasBluetooth===false);
    // the chosen car, with a live Connected / Not connected badge
    var nm=LINKNAME||(PAIRED.filter(function(d){ return String(d.mac).toUpperCase()===String(LINK).toUpperCase(); })[0]||{}).name||"";
    $("carRow").classList.toggle("hide",!LINK);
    if(LINK){ var con=isConn(LINK); $("carName").textContent=nm||"Your car";
      $("carSub").textContent=ST.running&&con?"Recording this journey":(ST.on?"Auto journeys on":"Auto journeys off");
      $("carBadge").classList.toggle("on",con); $("carState").textContent=con?"Connected":"Not connected";
      $("carRow").classList.toggle("conn",con); var bi=$("carRow").querySelector(".btIco"), want=con?"btc":"bluetooth"; if(bi&&bi.getAttribute("data-k")!==want&&ICO(want)){ bi.innerHTML=ICO(want); bi.setAttribute("data-k",want); } }
  }
  async function loadDevices(){
    try{ var r=await T.devices(); PAIRED=r.devices||[]; if(r.bluetoothOn===false) ST.bluetoothOn=false; }catch(e){ PAIRED=[]; }
    paint();
  }
  function choose(mac,name){
    bumpUse(mac); LINK=mac; LINKNAME=name; paint();
    T.configure({plate:PL(),link:mac,name:name,mac:""}).then(function(){ pushNative(); refresh(); });
    var cf=cfg(), mp=cf.macs||{}; if(mac) mp[PL()]={mac:mac,name:name}; else delete mp[PL()]; setCfg({macs:mp,mac:"",name:""});
    say("");
  }
  async function pairThen(mac,name){
    say("Pairing with "+name+"… accept on your phone and in the car.");
    try{ var r=await RAW.pair({mac:mac}); if(r&&r.bonded){ say(""); } choose(mac,name); }catch(e){ say("Couldn’t pair. Try pairing in your phone’s Bluetooth settings."); }
  }
  function onPick(e){ var b=e.target.closest(".dv"); if(!b) return; var mac=b.getAttribute("data-mac"), nm=b.getAttribute("data-name");
    if(b.getAttribute("data-pair")) pairThen(mac,nm); else choose(mac,nm); }
  $("paired").onclick=onPick; $("nearby").onclick=onPick;
  $("scanBtn").onclick=async function(){
    if(scanning){ RAW.stopScan&&RAW.stopScan().catch(function(){}); scanning=false; paint(); return; }
    var s=await T.status();
    if(!s.scan||!s.bluetooth){ await allowAll(); s=await T.status(); if(!s.scan||!s.bluetooth) return; }
    try{ NEAR={}; scanning=true; paint(); await RAW.scan(); setTimeout(function(){ if(scanning){ scanning=false; paint(); } },15000); }
    catch(e){ scanning=false; paint(); say(/off/.test(String(e&&e.message||e))?"Turn Bluetooth on to search.":"Couldn’t search. Allow Nearby devices first."); }
  };
  $("btOn").onclick=function(){ RAW.enable&&RAW.enable().catch(function(){}); };
  if(RAW.addListener){
    RAW.addListener("btFound",function(d){ if(d&&d.mac){ NEAR[String(d.mac).toUpperCase()]=d; paint(); } });
    RAW.addListener("btScanDone",function(){ scanning=false; paint(); });
    RAW.addListener("btConnection",function(x){ if(x&&"bluetoothOn" in x) ST.bluetoothOn=x.bluetoothOn; loadDevices(); });
    RAW.addListener("btBond",function(x){ if(x&&x.bond===12) loadDevices(); });
  }
  async function refresh(){
    var s=await T.status(); ST=s; $("autoOn").checked=!!s.on; permLine(s); var mm=s.carmap||{}, mySel=""; Object.keys(mm).forEach(function(k){ if(mm[k]&&mm[k].plate===PL()){ mySel=k; LINKNAME=mm[k].name||""; } }); if(!mySel&&s.mac&&!Object.keys(mm).length&&PL()){ mySel=s.mac; LINKNAME=s.name||""; T.configure({plate:PL(),link:s.mac,name:s.name||"",mac:""}).then(pushNative).catch(function(){}); }
    LINK=mySel; await loadDevices();
    if(!LINK||!allOk(s)) $("autoSetup").open=true;
    if(s.running&&!on){ started=s.liveStart||Date.now(); uiOn(true); clearInterval(timer); timer=setInterval(nativeLive,2000); nativeLive(); }
    if(!s.running&&on){ clearInterval(timer); uiOn(false); }
  }
  async function nativeLive(){ try{ var s=await T.status(); if(!s.running){ clearInterval(timer); uiOn(false); pull(); return; } showLive(s.liveMiles); }catch(e){} }
  async function pull(){ if(window.driv3PullJourneys) await window.driv3PullJourneys(); renderList(); }
  $("autoOn").onchange=async function(){
    var want=this.checked;
    if(want){
      $("autoSetup").open=true;
      var s=await T.status();
      if(!s.location||!s.bluetooth||!s.notifications){ await allowAll(); s=await T.status(); }
      if(!s.location||!s.bluetooth){ this.checked=false; say("Allow Location and Nearby devices to track journeys automatically."); permLine(s); return; }
      if(!LINK){ say("Now choose your car’s Bluetooth below."); }
    }
    await T.configure({on:want}); pushNative(); setCfg({on:want}); refresh();
  };
  pushNative(); refresh(); pull();
  var LASTS=null; window.addEventListener("load",function(){ paint(); if(LASTS) permLine(LASTS); });
  document.addEventListener("visibilitychange",function(){ if(!document.hidden){ refresh(); pull(); } });
})();
