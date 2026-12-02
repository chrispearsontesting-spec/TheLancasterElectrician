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
  function paint(){ var b=$("bgOn"), t=$("btOn"), test=$("btTest"); if(!b||!t) return;
    b.checked=OK&&get().bg; t.checked=OK&&!!ST.bt; b.disabled=t.disabled=!OK;
    if(test) test.hidden=!(OK&&t.checked);
    if(!OK) return note("These work in the Trac3 Android app.");
    var msg="";
    if(t.checked){
      msg=ST.tapToStart?"When your car connects, journey tracking starts and you get a “Tap to start dashcam” alert. Android needs that one tap before the camera can record in the background.":"When your car connects, the dashcam and journey tracking start on their own.";
      if(ST.oemAutostart) msg+=' On Xiaomi / HyperOS, also allow Autostart for Trac3 and set battery usage to No restrictions, or the phone may ignore the car connecting when the app is closed.';
      if(ST.bluetooth===false) msg+=" Allow Nearby devices when asked, so Trac3 can see the car’s Bluetooth.";
    } else if(b.checked) msg="Press Start, then switch to Maps or Spotify. A “Dashcam recording” notification shows with a Stop button.";
    note(msg);
  }
  function init(){
    var b=$("bgOn"), t=$("btOn"), test=$("btTest"); if(!b||!t) return;
    b.onchange=function(){ set({bg:b.checked}); paint(); };
    t.onchange=async function(){ if(!OK) return paint();
      if(t.checked&&!ST.linked){ t.checked=false; note('Link your car’s Bluetooth on <a href="drive.html">Record journey</a> first.',true); return; }
      try{ ST=await T.dashConfigure({bt:t.checked}); }catch(e){} paint(); };
    if(test) test.onclick=async function(){
      if(!T||!T.testCarConnect) return;
      test.disabled=true; test.textContent="Starting…";
      try{ ST=await T.testCarConnect({connect:true}); note(ST&&ST.running?"Test: dashcam is starting. Check the recording notification.":(ST&&ST.err?ST.err:"Test: if nothing started, look for a “Tap to start dashcam” notification, or link the car on Record journey.")); }
      catch(e){ note((e&&e.message)||"Test failed. Link your car’s Bluetooth on Record journey first."); }
      test.disabled=false; test.textContent="Test auto-start";
    };
    status().then(paint); paint();
    (function saveVols(){
      var box=$("saveVols"), lab=$("saveLab"); if(!box||!T||!T.storageInfo){ if(lab) lab.hidden=true; return; }
      function fmt(n){ n=n/1e9; return (n>=10?n.toFixed(0):n.toFixed(1))+" GB free"; }
      function render(s){
        var vols=(s&&s.volumes)||[];
        box.hidden=!vols.length; if(lab) lab.hidden=!vols.length;
        box.innerHTML=vols.map(function(v){
          return '<button type="button" role="radio" data-vol="'+v.id+'" aria-checked="'+(v.current?"true":"false")+'"><b>'+v.label+'</b><small>'+fmt(v.free)+'</small></button>';
        }).join("");
      }
      T.storageInfo().then(render).catch(function(){ box.hidden=true; if(lab) lab.hidden=true; });
      box.addEventListener("click",function(e){ var b=e.target.closest("[data-vol]"); if(!b||!T.setSaveVol) return;
        T.setSaveVol({id:b.getAttribute("data-vol")}).then(render); });
    })();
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
