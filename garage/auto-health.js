/* Trac3 Record journey: "Make auto-start reliable" checklist + "Auto-start log" (Android app only).
   Reads Driv3Track.autoHealth(): permissions, battery, Xiaomi/HyperOS Autostart, companion car link, alert channel and the
   last 20 auto-start events logged on the phone (car connected, started, blocked + reason). */
(function(){
  var C=window.Capacitor, T=C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.Driv3Track;
  if(!T||!T.autoHealth) return;
  var host=document.getElementById("nativeBox")||document.getElementById("autoCard"); if(!host) return;
  var box=document.createElement("div"); box.id="autoHealth";
  box.innerHTML="<div class='sh'><h3>Make auto-start reliable</h3></div><div class='checks' id='ahList'></div>"+
    "<p class='ahDiag' id='ahDiag'></p><details class='fold' id='ahLogBox'><summary>Auto-start log</summary><div id='ahLog' class='ahLog'></div><button type='button' class='mini' id='ahClear'>Clear log</button></details>";
  var perms=document.getElementById("perms"); if(perms&&perms.parentNode===host) host.insertBefore(box,perms.nextSibling); else host.appendChild(box);
  var st=document.createElement("style"); st.textContent="#autoHealth .ck small{display:block;color:#8b8b8b;font-size:12px;margin-top:2px}.ahLog{margin:8px 0;font-size:12.5px;line-height:1.5;color:#cfcfcf}.ahLog p{margin:0;padding:5px 0;border-top:1px solid #1f1f23}.ahLog p:first-child{border-top:0}.ahDiag{margin:8px 0 4px;font-size:12px;line-height:1.45;color:#9a9a9a;word-break:break-word}.ahLog time{color:#8b8b8b;margin-right:6px;font-variant-numeric:tabular-nums}";
  document.head.appendChild(st);
  function esc(x){ return String(x==null?"":x).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function when(t){ var d=new Date(t), today=new Date().toDateString()===d.toDateString();
    return (today?"":d.toLocaleDateString("en-GB",{day:"numeric",month:"short"})+" ")+d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}); }
  var ACT={
    bluetooth:function(){ return T.ask({what:"bluetooth"}); },
    background:function(){ return T.ask({what:"location"}).then(function(){ return T.ask({what:"background"}); }); },
    notif:function(){ return T.ask({what:"notifications"}).then(function(r){ if(r&&r.notifications===false) return T.openSetting({what:"app"}); }); },
    alerts:function(){ return T.openSetting({what:"alerts"}); },
    battery:function(h){ return h.xiaomi?T.openSetting({what:"battery"}):T.ask({what:"battery"}); },
    autostart:function(){ return T.openSetting({what:"autostart"}); },
    companion:function(){ return T.linkCar(); }
  };
  async function paint(){
    var h; try{ h=await T.autoHealth(); }catch(e){ return; }
    var rows=[];
    if(!h.linkedCar) rows.push(["","Choose your car below first","Tap your car in Paired devices.",""]);
    if(!h.bluetooth) rows.push(["bluetooth","Allow Nearby devices","Lets Trac3 see your car connect.","Allow"]);
    if(!h.background) rows.push(["background","Location: Allow all the time","Needed to track with Trac3 closed.","Allow"]);
    if(!h.notifOn) rows.push(["notif","Turn on notifications","For the journey and “Tap to start dashcam” alerts.","Turn on"]);
    else if(!h.alertPopup) rows.push(["alerts","Let car alerts pop up","Set “Dashcam start” to pop up on screen.","Open"]);
    if(!h.batteryOk) rows.push(["battery",h.xiaomi?"Battery saver: No restrictions":"Battery: Unrestricted",h.xiaomi?"Tap Open, then choose No restrictions.":"Stops Android pausing Trac3.","Open"]);
    if(h.xiaomi&&!h.autostartDone) rows.push(["autostart","Turn on Autostart","Tap Open, then switch on Trac3. Without it HyperOS won’t wake Trac3 when the car connects.","Open"]);
    if(h.companionNeeded&&h.linkedCar&&!h.companion) rows.push(["companion","Link your car with Android","Android then wakes Trac3 when the car connects. Tap Link, then choose your car.","Link"]);
    var list=document.getElementById("ahList");
    list.innerHTML=rows.length?rows.map(function(r){ return "<div class='ck'><span class='st no'></span><span class='l'>"+esc(r[1])+"<small>"+esc(r[2])+"</small></span>"+(r[3]?"<button type='button' data-ah='"+r[0]+"'>"+esc(r[3])+"</button>":"")+"</div>"; }).join("")
      :"<div class='ck'><span class='st'>"+(window.dipstickIcon?dipstickIcon("check"):"✓")+"</span><span class='l'>All set<small>Auto-start has everything it needs on this phone."+(h.xiaomi?" Keep Autostart on for Trac3.":"")+"</small></span></div>";
    list.querySelectorAll("[data-ah]").forEach(function(b){ b.onclick=function(){ var f=ACT[b.getAttribute("data-ah")]; if(f) Promise.resolve(f(h)).catch(function(){}).then(function(){ setTimeout(paint,800); }); }; });
    var dg=document.getElementById("ahDiag"); if(dg){ var t=String(h.diag||""); dg.textContent=t?"Last Bluetooth event: "+t.replace(/ @(\d+)/,function(_,n){ return " · "+when(+n); }):""; }
    var lg=(h.log||[]).slice().reverse();
    document.getElementById("ahLog").innerHTML=lg.length?lg.map(function(e){ return "<p><time>"+esc(when(e.t))+"</time>"+esc(e.m)+"</p>"; }).join(""):"<p>Nothing yet. Connect to your car and this shows what happened.</p>";
  }
  document.getElementById("ahClear").onclick=function(){ T.clearAutoLog().then(paint); };
  document.addEventListener("visibilitychange",function(){ if(!document.hidden) setTimeout(paint,500); });
  paint();
})();
