var trackOnly=/track=1/.test(location.search);
if(trackOnly) document.body.classList.add("track");
function garage(){
  try{
    var s=JSON.parse(localStorage.getItem("gt.garage")||"null");
    return s&&s.cars&&(s.cars[s.i]||s.cars[0])||{};
  }catch(e){return {}}
}
function hav(a,b){
  var R=3958.8,dLat=(b.lat-a.lat)*Math.PI/180,dLon=(b.lon-a.lon)*Math.PI/180;
  var x=Math.sin(dLat/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(x)));
}
function idb(){
  return new Promise(function(res,rej){
    var r=indexedDB.open("dipstick",2);
    r.onupgradeneeded=function(){
      var d=r.result;
      if(!d.objectStoreNames.contains("files")) d.createObjectStore("files");
      if(!d.objectStoreNames.contains("clips")) d.createObjectStore("clips");
    };
    r.onsuccess=function(){res(r.result)};
    r.onerror=function(){rej(r.error)};
  });
}
async function putClip(id,blob){
  var d=await idb();
  return new Promise(function(res,rej){
    var t=d.transaction("clips","readwrite").objectStore("clips").put({blob:blob,when:Date.now()},id);
    t.onsuccess=function(){res()}; t.onerror=function(){rej(t.error)};
  });
}
async function purgeClips(){
  try{
    var keep=window.D3DashKeep?D3DashKeep.days():1; if(keep==null) return; // Keep forever
    var d=await idb(), cut=Date.now()-keep*24*60*60*1000;
    var store=d.transaction("clips","readwrite").objectStore("clips");
    store.openCursor().onsuccess=function(e){
      var c=e.target.result; if(!c)return;
      var v=c.value||{};
      if((v.when||0)<cut) c.delete();
      c.continue();
    };
    var list=[];
    try{list=JSON.parse(localStorage.getItem("gt.driveLog")||"[]")}catch(err){}
    // Keep every journey (miles/cost history); only the dashcam clip itself expires (gt.dashKeep: loop 24 h, save N days, or forever).
    localStorage.setItem("gt.driveLog",JSON.stringify(list.map(function(t){ if(t.hasClip&&(t.end||t.when||0)<=cut) t.hasClip=false; return t; })));
  }catch(e){}
}
async function placeName(pos){
  if(!pos) return "";
  try{
    var u="https://photon.komoot.io/reverse?lat="+pos.lat+"&lon="+pos.lon+"&lang=en";
    var j=await fetch(u).then(function(r){return r.json()});
    var p=j.features&&j.features[0]&&j.features[0].properties||{};
    return [p.name,p.street,p.city||p.town||p.village].filter(Boolean).slice(0,2).join(", ")||(pos.lat.toFixed(3)+", "+pos.lon.toFixed(3));
  }catch(e){return pos.lat.toFixed(3)+", "+pos.lon.toFixed(3)}
}
var watch=null,last=null,miles=0,wake=null,streams=[],rec=null,chunks=[],started=0,startPos=null;
var mpg=38,ppl=197.1,on=false;
if(window.D3CamFlip) D3CamFlip.boot("dashcam","environment",document.getElementById("rear"));
else document.getElementById("rear").style.transform="rotate(180deg)";
function tick(spd){
  var litres=miles/Math.max(mpg,1)*4.54609;
  document.getElementById("miles").textContent=miles.toFixed(2);
  document.getElementById("cost").textContent="\u00a3"+(litres*(ppl/100)).toFixed(2);
  if(spd!=null) document.getElementById("speed").textContent=Math.round(spd);
}
function costNow(){return miles/Math.max(mpg,1)*4.54609*(ppl/100)}
function nightNow(){
  var h=new Date().getHours();
  return h>=19 || h<7;
}
async function dashSettings(track){
  if(!track) return;
  var cap=track.getCapabilities?track.getCapabilities():{};
  var adv={};
  if(cap.zoom){ adv.zoom=cap.zoom.min!=null?cap.zoom.min:0; }
  if(cap.focusMode&&cap.focusMode.indexOf("continuous")>=0) adv.focusMode="continuous";
  if(cap.exposureMode&&cap.exposureMode.indexOf("continuous")>=0) adv.exposureMode="continuous";
  if(cap.whiteBalanceMode&&cap.whiteBalanceMode.indexOf("continuous")>=0) adv.whiteBalanceMode="continuous";
  if(cap.exposureCompensation){
    var mid=(cap.exposureCompensation.min+cap.exposureCompensation.max)/2;
    adv.exposureCompensation=nightNow()?Math.min(cap.exposureCompensation.max, mid+0.7):mid;
  }
  var want={width:{ideal:1920,min:1280},height:{ideal:1080,min:720},aspectRatio:{ideal:16/9},frameRate:{ideal:30,max:30}};
  if(Object.keys(adv).length) want.advanced=[adv];
  try{ await track.applyConstraints(want); }catch(e){
    try{ await track.applyConstraints({advanced:Object.keys(adv).length?[adv]:undefined}); }catch(e2){}
  }
}
function camScore(d, wantUser){
  var l=String(d.label||"").toLowerCase();
  var n=0;
  if(/ultra|uw\b|wide|0\.6|0\.5/.test(l)) n+=80; // widest back lens sees the whole road through the windscreen
  if(/back|rear|environment/.test(l)) n+=25;
  if(/tele|zoom|2x|3x/.test(l)) n-=50;
  if(wantUser){
    if(/front|face|user|selfie/.test(l)) n+=60;
    if(/back|rear/.test(l)) n-=40;
  }else if(/front|face|user|selfie/.test(l)) n-=60;
  return n;
}
async function pickDevice(wantUser){
  try{
    var list=await navigator.mediaDevices.enumerateDevices();
    var cams=list.filter(function(d){return d.kind==="videoinput"});
    if(!cams.length) return "";
    cams.sort(function(a,b){return camScore(b,wantUser)-camScore(a,wantUser)});
    return cams[0]&&cams[0].deviceId||"";
  }catch(e){return ""}
}
var camErr=null;
async function oneCam(mode,el){
  var wantUser=mode==="user";
  var base={facingMode:{ideal:wantUser?"user":"environment"},width:{ideal:1920},height:{ideal:1080},aspectRatio:{ideal:16/9},frameRate:{ideal:30}};
  async function open(video){
    var s=await navigator.mediaDevices.getUserMedia({video:video,audio:false});
    el.srcObject=s;streams.push(s);
    await dashSettings(s.getVideoTracks()[0]);
    return s;
  }
  try{
    var first=await open(base);
    var id=await pickDevice(wantUser);
    if(id){
      var cur=first.getVideoTracks()[0];
      var set=cur.getSettings?cur.getSettings():{};
      if(set.deviceId!==id){
        // Open the preferred lens FIRST; only release the working camera once the new one is live.
        // (Stopping first and then failing left a dead stream that looked like a live preview.)
        var sw=null;
        try{ sw=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:id},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}},audio:false}); }
        catch(e){
          // Most phones can't open a second camera while the first is open: release it, then try the preferred lens.
          first.getTracks().forEach(function(t){t.stop()});
          streams=streams.filter(function(x){return x!==first});
          try{ return await open({deviceId:{exact:id},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}}); }
          catch(e2){
            // Preferred lens failed: go back to the camera that worked.
            try{ return await open(base); }catch(e3){ try{ return await open({facingMode:{ideal:mode}}); }catch(e4){ try{ return await open(true); }catch(e5){ camErr=e5; return null; } } }
          }
        }
        first.getTracks().forEach(function(t){t.stop()});
        streams=streams.filter(function(x){return x!==first});
        el.srcObject=sw; streams.push(sw);
        await dashSettings(sw.getVideoTracks()[0]);
        return sw;
      }
    }
    return first;
  }catch(e){
    try{ return await open({facingMode:{ideal:mode}}); }
    catch(e2){ camErr=e2||e; return null; }
  }
}
function mime(){
  var opts=["video/webm;codecs=vp8","video/webm","video/mp4"];
  for(var i=0;i<opts.length;i++) if(window.MediaRecorder&&MediaRecorder.isTypeSupported(opts[i])) return opts[i];
  return "";
}
function startRec(stream){
  chunks=[];
  var type=mime();
  var opts=type?{mimeType:type,videoBitsPerSecond:8000000}:{videoBitsPerSecond:8000000};
  try{rec=new MediaRecorder(stream,opts)}
  catch(e){
    try{rec=type?new MediaRecorder(stream,{mimeType:type}):new MediaRecorder(stream)}
    catch(e2){document.getElementById("err").textContent="Video recording isn't available on this phone.";rec=null;return}
  }
  rec.ondataavailable=function(e){if(e.data&&e.data.size) chunks.push(e.data)};
  try{ rec.start(1000); }catch(e){ rec=null; document.getElementById("err").textContent="Couldn't start recording. Close and reopen Dashcam, then try again."; }
}
function startGps(){
  if(!navigator.geolocation){document.getElementById("err").textContent="No GPS.";return}
  var prev=null;
  watch=navigator.geolocation.watchPosition(function(p){
    var here={lat:p.coords.latitude,lon:p.coords.longitude};
    if(!startPos) startPos=here;
    var mph=p.coords.speed!=null&&p.coords.speed>=0?p.coords.speed*2.23694:null;
    if(prev && p.coords.accuracy<=45){
      var d=hav(prev,here);
      if(d>0.002 && d<2) miles+=d;
    }
    prev=here;last=here;tick(mph);
  },function(e){document.getElementById("err").textContent=e.message||"Location blocked";},{enableHighAccuracy:true,maximumAge:1000,timeout:15000});
}
/* Live preview: the road camera opens as soon as the page loads (no Start needed) and the same stream is recorded when Start is pressed. */
var pre=null,recTimer=null,previewing=null,bgMode=false,natJ=false;
var NAT=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()), NTR=NAT&&Capacitor.Plugins&&Capacitor.Plugins.Driv3Track;
function showCam(ok,msg){
  var v=document.getElementById("rear"), b=document.getElementById("allowCam");
  if(v) v.classList.toggle("live",!!ok);
  if(b) b.hidden=!!ok||trackOnly;
  if(!ok&&!trackOnly&&msg!==undefined) document.getElementById("err").textContent=msg||"";
}
function camAlive(){ return !!(pre&&pre.getVideoTracks().some(function(t){return t.readyState==="live"})); }
function preview(){
  if(trackOnly) return Promise.resolve(null);
  if(camAlive()) return Promise.resolve(pre);
  if(previewing) return previewing;
  previewing=(async function(){
    var el=document.getElementById("rear");
    camErr=null;
    var s=await oneCam("environment",el);
    previewing=null;
    if(s&&!s.getVideoTracks().some(function(t){return t.readyState==="live"})){ s=null; camErr=camErr||new Error("camera stopped"); }
    if(s){ pre=s; try{ el.play&&el.play().catch(function(){}); }catch(e){} showCam(true,""); return s; }
    var denied=camErr&&/NotAllowed|Permission|Security/i.test(String(camErr.name||camErr));
    showCam(false,denied?"Camera is off for Trac3. Tap Allow camera, or turn it on in your phone settings.":"Road camera not available.");
    return null;
  })();
  return previewing;
}
function releaseCam(){
  streams.forEach(function(s){s.getTracks().forEach(function(t){t.stop()})}); streams=[]; pre=null;
  var el=document.getElementById("rear"); if(el){ el.srcObject=null; el.classList.remove("live"); }
}
function tickTimer(){
  var s=Math.max(0,Math.floor((Date.now()-started)/1000)), h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60, p=function(n){return String(n).padStart(2,"0")};
  var t=document.getElementById("recT"); if(t) t.textContent=(h?p(h)+":":"")+p(m)+":"+p(x);
}
async function start(){
  document.getElementById("err").textContent="";
  await purgeClips();
  miles=0;last=null;startPos=null;chunks=[];started=Date.now();
  var g=garage();mpg=+g.mpg||38;
  try{
    var pr=await fetch("prices.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.json()});
    var fuel=String(g.fuel||"diesel").toLowerCase();
    ppl=fuel.indexOf("petrol")>=0?+pr.petrol_ppl:+pr.diesel_ppl;
  }catch(e){}
  if(navigator.wakeLock){try{wake=await navigator.wakeLock.request("screen")}catch(e){}}
  bgMode=false;
  if(!trackOnly&&window.D3DashBg&&D3DashBg.use()){
    // Record in background: the app's dashcam service takes the camera so it keeps going in Maps/Spotify or with Trac3 closed.
    releaseCam();
    bgMode=await D3DashBg.start();
    if(bgMode) document.getElementById("err").textContent="Recording in the background. You can leave Trac3; the camera view is off while it records.";
  }
  if(!trackOnly&&!bgMode){
    // Main rear-facing camera only, pointing out through the windscreen.
    var rear=await preview();
    if(!rear) document.getElementById("err").textContent="Road camera not available.";
    if(rear) startRec(rear);
  }
  startGps();
  if(NTR&&!bgMode){ try{ var ns=await NTR.status(); if(!ns.running){ await NTR.startJourney(); natJ=true; } }catch(e){} }
  on=true;
  document.getElementById("go").textContent="Stop";document.getElementById("go").classList.add("stop");
  document.getElementById("rec").textContent=trackOnly?"TRACKING":"REC";
  tickTimer(); clearInterval(recTimer); recTimer=setInterval(tickTimer,1000);
}
async function saveTrip(blob){
  var id="d"+started;
  var fromName=await placeName(startPos);
  var toName=await placeName(last);
  var trip={id:id,when:started,end:Date.now(),miles:+miles.toFixed(2),cost:+costNow().toFixed(2),mpg:mpg,ppl:ppl,from:fromName,to:toName,hasClip:!!(blob&&blob.size),trackOnly:trackOnly,plate:(window.D3Car?D3Car.curVrn():"")};
  var list=[];
  try{list=JSON.parse(localStorage.getItem("gt.driveLog")||"[]")}catch(e){}
  list.unshift(trip);
  localStorage.setItem("gt.driveLog",JSON.stringify(list.slice(0,500)));
  if(blob&&blob.size){
    var name="driv3-"+new Date(started).toISOString().slice(0,16).replace(/[:T]/g,"-")+".webm";
    // Website: also download a copy. In the app the clip stays in the app (the share sheet can't take a long video).
    if(!NAT) { var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=name; a.click(); }
    try{ await putClip(id,blob); }catch(e){
      trip.hasClip=false; try{ var l2=JSON.parse(localStorage.getItem("gt.driveLog")||"[]"); l2.forEach(function(x){ if(x.id===id) x.hasClip=false; }); localStorage.setItem("gt.driveLog",JSON.stringify(l2)); }catch(e2){}
      document.getElementById("err").textContent="The clip was too big to save on this phone.";
    }
  }
}
function stop(){
  on=false;
  if(natJ){ natJ=false; try{ NTR.stopJourney(); }catch(e){} setTimeout(function(){ if(window.driv3PullJourneys) window.driv3PullJourneys().then(function(){ if(window.D3JFix) D3JFix.run(); }); },2500); }
  if(watch!=null) navigator.geolocation.clearWatch(watch);
  watch=null;
  function finish(blob){
    saveTrip(blob).then(function(){
      // the live preview stays on after Stop (it is released when the page is hidden or closed)
      if(wake){try{wake.release()}catch(e){}}
      wake=null; clearInterval(recTimer); recTimer=null;
      document.getElementById("go").textContent="Start";document.getElementById("go").classList.remove("stop");
      document.getElementById("rec").textContent="Saved";
    });
  }
  if(bgMode){
    // The clip and the journey are saved by the app and appear in the Drive diary.
    bgMode=false; D3DashBg.stop();
    if(wake){try{wake.release()}catch(e){}}
    wake=null; clearInterval(recTimer); recTimer=null;
    document.getElementById("err").textContent="";
    document.getElementById("go").textContent="Start";document.getElementById("go").classList.remove("stop");
    document.getElementById("rec").textContent="Saved";
    preview(); return;
  }
  if(rec&&rec.state!=="inactive"){
    rec.onstop=function(){ finish(new Blob(chunks,{type:rec.mimeType||"video/webm"})); rec=null; };
    try{rec.stop()}catch(e){finish(null)}
  }else finish(null);
}
document.getElementById("go").onclick=function(){on?stop():start()};
document.getElementById("flip").onclick=function(){
  var el=document.getElementById("rear");
  if(window.D3CamFlip) D3CamFlip.toggle("dashcam","environment",el);
  else {
    var now=el&&el.style.transform&&/180/.test(el.style.transform)?0:180;
    el.style.transform="rotate("+now+"deg)";
  }
};
if(trackOnly) document.getElementById("rec").textContent="Track ready";
purgeClips();
(function(){
  var v=document.getElementById("rear"), b=document.getElementById("allowCam");
  if(v) v.addEventListener("playing",function(){ v.classList.add("live"); });
  if(b) b.onclick=function(){ preview(); };
  // Release the camera when the page goes away or is hidden (unless a journey is recording); reopen it on return.
  window.addEventListener("pagehide",function(){ if(on&&!bgMode&&!trackOnly){ try{ stop(); }catch(e){} } if(!on) releaseCam(); });
  document.addEventListener("freeze",function(){ if(on&&!bgMode&&!trackOnly){ try{ stop(); }catch(e){} } });
  document.addEventListener("visibilitychange",function(){ if(document.hidden){ if(!on) releaseCam(); } else if(!on) preview(); else if(bgMode) D3DashBg.status().then(function(s){ if(!s.running) stop(); }); });
  // Background dashcam already running (started earlier or by car Bluetooth): show it as recording.
  if(window.D3DashBg&&D3DashBg.available()) D3DashBg.status().then(function(s){ if(!s.running||on) return;
    releaseCam(); on=true; bgMode=true; started=s.dashStart||Date.now();
    document.getElementById("go").textContent="Stop";document.getElementById("go").classList.add("stop");
    document.getElementById("rec").textContent="REC"; document.getElementById("err").textContent="Recording in the background. You can leave Trac3; the camera view is off while it records.";
    tickTimer(); clearInterval(recTimer); recTimer=setInterval(tickTimer,1000); });
  preview();
})();
