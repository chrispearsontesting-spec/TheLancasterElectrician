/* Tax and MOT watch + DVLA facts for each saved car (window.D3Watch; CommonJS for tests).
   - Once a week per car (checked when Trac3 opens or comes back to the front) it asks the Worker's /ves lookup (DVLA) for tax, MOT and car facts.
   - Saves the facts on the car (car.ves) and a snapshot (car.watch) so the next check can see what changed. Storage key gt.garage is unchanged.
   - Changes become alerts (gt.watchAlerts, shown on Home) and a phone notification. The first check only records a baseline.
   - Android app: a notification shows while Trac3 is open or resumes. Waking up in the background needs the native CarWatchWorker (see notes). */
(function(root){
  "use strict";
  var WEEK=7*864e5, DAY=864e5, GAP=700;
  function vrn(p){ return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
  function iso10(s){ s=String(s||"").slice(0,10); return /^\d{4}-\d\d-\d\d$/.test(s)?s:""; }
  function nice(s){ var m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||""); if(!m) return ""; return (+m[3])+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m[2]-1]+" "+m[1]; }
  /* DVLA VES answer -> small clean record. */
  function normalise(d){
    d=d||{};
    var ts=String(d.taxStatus||""), vs=String(d.vehicleStatus||"");
    var sorn=/sorn|not taxed for on road/i.test(ts)||/sorn|not taxed for on road/i.test(vs);
    var tax=!ts&&!vs?"Unknown":sorn?"SORN":/untaxed/i.test(ts)?"Untaxed":/taxed/i.test(ts)?"Taxed":"Unknown";
    var ms=String(d.motStatus||""), mexp=iso10(d.motExpiryDate||d.motExpiry);
    var mot=/not valid/i.test(ms)?"Expired":/valid/i.test(ms)?"Valid":/no details|no results|exempt/i.test(ms)?"None":"Unknown";
    var reg=/^(\d{4})-(\d\d)/.exec(String(d.monthOfFirstRegistration||""));
    return {tax:tax, taxDue:tax==="Taxed"?iso10(d.taxDueDate):"", mot:mot, motExp:mexp,
      fuel:String(d.fuelType||""), euro:String(d.euroStatus||""), co2:d.co2Emissions==null||d.co2Emissions===""?null:+d.co2Emissions,
      cc:d.engineCapacity?+d.engineCapacity:null, reg:reg?reg[1]+"-"+reg[2]:"", year:d.yearOfManufacture?+d.yearOfManufacture:null,
      exported:d.markedForExport===true, v5c:iso10(d.dateOfLastV5CIssued),
      ta:String(d.typeApproval||""), wp:String(d.wheelplan||d.wheelPlan||""), rw:d.revenueWeight?+d.revenueWeight:null, rde:String(d.realDrivingEmissions||""), st:ts};
  }
  /* Compare the last snapshot with a new one. Returns [{id,kind,title,body}] (title and body are plain, short). */
  function changes(prev,now,label){
    var out=[]; if(!prev||!now) return out; label=label||"Your car";
    function add(kind,val,title,body){ out.push({id:kind+"|"+val,kind:kind,title:title,body:body}); }
    if(now.tax!=="Unknown"&&prev.tax!==now.tax&&prev.tax!=="Unknown"){
      if(now.tax==="Untaxed") add("untaxed",now.tax,"Tax ran out",label+" is untaxed. Renew it before you drive.");
      else if(now.tax==="SORN") add("sorn",now.tax,"Now on SORN",label+" is showing as SORN with the DVLA.");
      else if(now.tax==="Taxed") add("taxed",now.taxDue||now.tax,"Tax renewed",label+" is taxed"+(now.taxDue?" until "+nice(now.taxDue):"")+".");
    }else if(now.tax==="Taxed"&&prev.tax==="Taxed"&&now.taxDue&&prev.taxDue&&now.taxDue!==prev.taxDue){
      add("taxdate",now.taxDue,"Tax date changed",label+" tax now runs to "+nice(now.taxDue)+".");
    }
    if(now.mot==="Expired"&&prev.mot==="Valid") add("motout",now.motExp||"x","MOT has run out",label+" has no valid MOT. Book one before you drive.");
    else if(now.motExp&&prev.motExp&&now.motExp!==prev.motExp&&now.mot!=="Expired") add("motdate",now.motExp,"MOT date changed",label+" MOT now runs to "+nice(now.motExp)+".");
    if(now.exported&&!prev.exported) add("export","1","Marked for export",label+" is now marked for export with the DVLA. Check this is right.");
    return out;
  }
  function readGarage(){ try{ var g=JSON.parse(localStorage.getItem("gt.garage")||"null"); return g&&g.cars?g:null; }catch(e){ return null; } }
  function writeGarage(g){ try{ localStorage.setItem("gt.garage",JSON.stringify(g)); return true; }catch(e){ return false; } }
  function alerts(){ try{ var a=JSON.parse(localStorage.getItem("gt.watchAlerts")||"[]"); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function saveAlerts(a){ try{ localStorage.setItem("gt.watchAlerts",JSON.stringify(a.slice(0,30))); }catch(e){} }
  function dismiss(id){ saveAlerts(alerts().filter(function(a){ return a.id!==id; })); try{ document.dispatchEvent(new Event("d3watchchanged")); }catch(e){} }
  /* The car as the tax / clean air helpers want it: DVLA facts first, then what's typed in. */
  function info(c){
    c=c||{}; var v=c.ves||{};
    var fd=String(c.firstUsedDate||c.regDate||c.firstUsed||"").slice(0,10), approx=false;
    if(!fd&&v.reg){ fd=v.reg+"-01"; approx=true; } /* DVLA only gives the month of first registration */
    return {plate:c.plate, make:c.make, model:c.model, name:c.name, nick:c.nick, body:c.body,
      fuel:v.fuel||c.fuel||"", euro:v.euro||c.euro||"", co2:v.co2!=null?v.co2:(c.co2!=null?c.co2:null),
      engine:v.cc||c.engine||null, firstUsedDate:fd, firstUsedApprox:approx, year:c.year||v.year||null,
      typeApproval:v.ta||c.typeApproval||"", wheelplan:v.wp||"", revenueWeight:v.rw||null, rde:v.rde||"", taxStatus:v.st||"",
      listPrice:c.listPrice||null, exempt:c.vedExempt===true};
  }
  function fetchVes(plate){
    var proxy=String(root.MOT_PROXY||"").replace(/\/$/,""); plate=vrn(plate);
    if(!proxy||!plate||!root.fetch) return Promise.resolve({ok:false});
    return root.fetch(proxy+"/ves?plate="+encodeURIComponent(plate)).then(function(r){
      if(r.status===404) return {ok:false,gone:true};
      if(!r.ok) throw 0;
      return r.json().then(function(j){ return {ok:true,data:normalise(j)}; });
    }).catch(function(){
      /* /ves not available: the older tax lookup still gives tax status and date. */
      if(!root.D3Tax) return {ok:false};
      return root.D3Tax.fetch(plate).then(function(t){
        if(!t||!t.ok||!/^(Taxed|Untaxed|SORN)$/.test(t.status||"")) return {ok:false};
        return {ok:true,partial:true,data:{tax:t.status,taxDue:t.status==="Taxed"?(t.due||""):"",mot:"Unknown",motExp:"",fuel:"",euro:"",co2:null,cc:null,reg:"",year:null,exported:false,v5c:""}};
      }).catch(function(){ return {ok:false}; });
    });
  }
  function notify(list,vr){
    list.forEach(function(a,i){
      var title=a.title+" · "+vr;
      try{
        var C=root.Capacitor, LN=C&&C.Plugins&&C.Plugins.LocalNotifications;
        if(C&&C.isNativePlatform&&C.isNativePlatform()&&LN){
          LN.checkPermissions().then(function(p){ if(p.display!=="granted") return;
            return LN.schedule({notifications:[{id:Math.floor(Math.random()*1e9)+i,title:title,body:a.body,channelId:"reminders",smallIcon:"ic_stat_driv3",iconColor:"#c9a227",extra:{watch:1,car:vr}}]}); }).catch(function(){});
          return;
        }
        if(root.Notification&&root.Notification.permission==="granted"&&root.navigator&&root.navigator.serviceWorker)
          root.navigator.serviceWorker.getRegistration().then(function(reg){ if(reg&&reg.active) reg.showNotification(title,{body:a.body,tag:"d3watch-"+vr+"-"+a.kind,icon:"./icon-192.png",data:{watch:1,car:vr}}); }).catch(function(){});
      }catch(e){}
    });
  }
  /* Check one car now. Resolves {checked,alerts}. */
  function checkCar(plate){
    plate=vrn(plate);
    return fetchVes(plate).then(function(r){
      var g=readGarage(); if(!g) return {checked:false,alerts:[]};
      var c=null; for(var k=0;k<g.cars.length;k++) if(vrn(g.cars[k].plate)===plate){ c=g.cars[k]; break; }
      if(!c) return {checked:false,alerts:[]};
      var now=Date.now();
      if(!r.ok){ c.watch=Object.assign({},c.watch||{},{tried:now}); writeGarage(g); try{ document.dispatchEvent(new Event("d3watchchanged")); }catch(e){} return {checked:false,alerts:[]}; }
      var d=r.data, label=String(c.nick||c.name||"").trim()||"Your car", prev=c.watch&&c.watch.snap;
      var found=changes(prev,d,label);
      if(!r.partial){
        c.ves={fuel:d.fuel,euro:d.euro,co2:d.co2,cc:d.cc,reg:d.reg,year:d.year,exported:d.exported,ta:d.ta,wp:d.wp,rw:d.rw,rde:d.rde,st:d.st,at:now};
        if(d.motExp&&d.mot!=="Expired") c.mot=d.motExp; else if(d.motExp&&!c.mot) c.mot=d.motExp;
      }
      if(d.tax==="Taxed"&&d.taxDue) c.tax=d.taxDue;
      var snap=r.partial&&prev?Object.assign({},prev,{tax:d.tax,taxDue:d.taxDue}):d;
      c.watch={at:now,snap:snap};
      if(found.length){
        var list=alerts(), have={}; list.forEach(function(a){ have[a.id]=1; });
        var fresh=[]; found.forEach(function(a){ var id=plate+"|"+a.id; if(have[id]) return; fresh.push(a); list.unshift({id:id,plate:plate,car:label,kind:a.kind,title:a.title,body:a.body,at:now}); });
        saveAlerts(list); found=fresh;
      }
      writeGarage(g);
      if(found.length) notify(found,String(c.plate||"").toUpperCase().replace(/^(.{4})(.+)$/,"$1 $2"));
      try{ document.dispatchEvent(new Event("d3watchchanged")); }catch(e){}
      return {checked:true,alerts:found};
    });
  }
  /* Android app: the native CarWatchWorker checks weekly while Trac3 is closed. It gets the cars + snapshots from here,
     and hands back what it found (alerts, newer snapshots) so Home shows them and nothing is notified twice. */
  function nativeW(){ var C=root.Capacitor, W=C&&C.Plugins&&C.Plugins.Driv3Widget; return C&&C.isNativePlatform&&C.isNativePlatform()&&W&&W.setWatchList?W:null; }
  function handOff(){
    var W=nativeW(), g=readGarage(); if(!W||!g) return;
    try{ W.setWatchList({cars:g.cars.filter(function(c){ return vrn(c.plate); }).map(function(c){ var w=c.watch||{};
      return {plate:vrn(c.plate),label:String(c.nick||c.name||"").trim()||"Your car",snap:w.snap||null,at:w.at||0}; })}).catch(function(){}); }catch(e){}
  }
  function takeNative(){
    var W=nativeW(); if(!W||!W.takeWatchAlerts) return Promise.resolve();
    return W.takeWatchAlerts().then(function(o){
      o=o||{}; var g=readGarage(); if(!g) return; var snaps=o.snaps||{}, changed=false;
      g.cars.forEach(function(c){ var s=snaps[vrn(c.plate)]; if(!s||!s.snap) return; var w=c.watch||{};
        if(!w.at||s.at>w.at){ c.watch={at:s.at,snap:Object.assign({},w.snap||{},s.snap)}; if(s.snap.tax==="Taxed"&&s.snap.taxDue) c.tax=s.snap.taxDue; if(s.snap.motExp&&s.snap.mot!=="Expired") c.mot=s.snap.motExp; changed=true; } });
      if(changed) writeGarage(g);
      var al=(o.alerts||[]).filter(function(a){ return a&&a.id; });
      if(al.length){ var list=alerts(), have={}; list.forEach(function(a){ have[a.id]=1; }); al.forEach(function(a){ if(!have[a.id]) list.unshift(a); }); saveAlerts(list); }
      if(changed||al.length){ try{ document.dispatchEvent(new Event("d3watchchanged")); }catch(e){} }
    }).catch(function(){});
  }
  var running=null;
  /* Check every saved car that hasn't been checked in the last week (or all, if force). */
  function run(force){
    if(running) return running;
    if(nativeW()){ running=takeNative().then(function(){ running=null; return runWeb(force); }).then(function(n){ handOff(); return n; },function(){ running=null; handOff(); return 0; }); return running; }
    return runWeb(force);
  }
  function runWeb(force){
    var g=readGarage(); if(!g) return Promise.resolve(0);
    var now=Date.now(), due=g.cars.filter(function(c){
      if(!vrn(c.plate)) return false; var w=c.watch||{};
      if(force) return true;
      if(w.tried&&now-w.tried<DAY&&(!w.at||w.tried>w.at)) return false;
      return !w.at||now-w.at>=WEEK;
    }).map(function(c){ return vrn(c.plate); });
    if(!due.length) return Promise.resolve(0);
    var n=0;
    running=due.reduce(function(p,pl){ return p.then(function(){ return checkCar(pl).then(function(r){ if(r.checked) n++; }).then(function(){ return new Promise(function(ok){ setTimeout(ok,GAP); }); }); }); },Promise.resolve())
      .then(function(){ running=null; return n; },function(){ running=null; return n; });
    return running;
  }
  function lastChecked(c){ return c&&c.watch&&c.watch.at||0; }
  var api={normalise:normalise,changes:changes,info:info,alerts:alerts,dismiss:dismiss,run:run,checkCar:checkCar,lastChecked:lastChecked,nice:nice,WEEK:WEEK};
  if(typeof module!=="undefined"&&module.exports) module.exports=api; else root.D3Watch=api;
  if(root.document&&root.addEventListener&&!(typeof module!=="undefined"&&module.exports)){
    var go=function(){ setTimeout(function(){ run(false); },2500); };
    if(document.readyState==="complete") go(); else root.addEventListener("load",go);
    document.addEventListener("visibilitychange",function(){ if(!document.hidden) setTimeout(function(){ run(false); },1500); });
  }
})(typeof window!=="undefined"?window:globalThis);
