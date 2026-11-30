/* Trac3 Dashcam: "Record in background" and "Auto-start with car Bluetooth" (Android app only).
   gt.dashBg = {bg:true|false}. The car Bluetooth setting lives in the app (Driv3Track.dashConfigure) so it works with Trac3 closed.
   Background recording is done by the app's DashcamService; finished clips are copied into the "clips" store by native-shim.js. */
(function(){
  var KEY="gt.dashBg", C=window.Capacitor, NATIVE=!!(C&&C.isNativePlatform&&C.isNativePlatform()), T=NATIVE&&C.Plugins&&C.Plugins.Driv3Track;
  var OK=!!(T&&T.dashStart), $=function(id){ return document.getElementById(id); }, ST={};
  function get(){ var o={}; try{ o=JSON.parse(localStorage.getItem(KEY)||"{}")||{}; }catch(e){} return {bg:!!o.bg}; }
  function set(o){ localStorage.setItem(KEY,JSON.stringify(Object.assign(get(),o))); }
  function status(){ return OK?T.dashStatus().then(function(s){ ST=s||{}; return ST; }).catch(function(){ return {}; }):Promise.resolve({}); }
  function note(t,html){ var n=$("bgNote"); if(!n) return; if(html) n.innerHTML=t; else n.textContent=t||""; n.hidden=!t; }
  function paint(){ var b=$("bgOn"), t=$("btOn"); if(!b||!t) return;
    b.checked=OK&&get().bg; t.checked=OK&&!!ST.bt; b.disabled=t.disabled=!OK;
    if(!OK) return note("These work in the Trac3 Android app.");
    if(t.checked) note(ST.tapToStart?"When your car connects, journey tracking starts and you get a “Tap to start dashcam” alert. Android needs that one tap before the camera can record.":"When your car connects, the dashcam and journey tracking start on their own.");
    else if(b.checked) note("Press Start, then switch to Maps or Spotify. A “Dashcam recording” notification shows with a Stop button.");
    else note(""); }
  function init(){
    var b=$("bgOn"), t=$("btOn"); if(!b||!t) return;
    b.onchange=function(){ set({bg:b.checked}); paint(); };
    t.onchange=async function(){ if(!OK) return paint();
      if(t.checked&&!ST.linked){ t.checked=false; note('Link your car’s Bluetooth on <a href="drive.html">Record journey</a> first.',true); return; }
      try{ ST=await T.dashConfigure({bt:t.checked}); }catch(e){} paint(); };
    status().then(paint); paint();
  }
  // Used by drive-app.js
  window.D3DashBg={
    available:function(){ return OK; },
    use:function(){ return OK&&get().bg; },
    status:status,
    start:async function(){ try{ await T.dashStart(); try{ await T.startJourney(); }catch(e){} return true; }catch(e){ return false; } },
    stop:async function(){ try{ await T.dashStop(); }catch(e){} try{ await T.stopJourney(); }catch(e){}
      setTimeout(function(){ if(window.driv3PullClips) window.driv3PullClips(); },3000); }
  };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init();
})();
