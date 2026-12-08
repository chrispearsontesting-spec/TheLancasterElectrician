/* Trac3 journeys (gt.driveLog): one entry per trip, sane miles and cost.
   - merge(): a Bluetooth/auto journey and a dashcam/manual journey that overlap in time become ONE entry
     (place-name title, earliest start, latest end, best distance; clips kept via clipIds; old ids kept in ids[] so links still open).
   - fix(): when the GPS track was patchy (phone throttled GPS) the miles are re-estimated from the OSRM road route through
     the start, the recorded points and the end, flagged est:true. Cost = miles / MPG x 4.54609 x fuel price.
   Runs once per page load in the Drive diary / journey pages and after the app hands over new journeys. */
(function(){
  var KEY="gt.driveLog", SLACK=3*60000;
  function rd(){ try{ var l=JSON.parse(localStorage.getItem(KEY)||"[]"); return Array.isArray(l)?l:[]; }catch(e){ return []; } }
  function wr(l){ localStorage.setItem(KEY,JSON.stringify(l.slice(0,500))); }
  function hav(a,b){ var R=3958.8,r=Math.PI/180,dLat=(b[0]-a[0])*r,dLon=(b[1]-a[1])*r,x=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dLon/2)*Math.sin(dLon/2); return 2*R*Math.asin(Math.min(1,Math.sqrt(x))); }
  function placeOk(s){ return !!(s&&!/^(start|finish)$/i.test(String(s).trim())); }
  function isJ(t){ return t&&t.type!=="run"&&t.when; }
  function endOf(t){ return +t.end||+t.when; }
  function plateOk(a,b){ return !a.plate||!b.plate||String(a.plate).toUpperCase()===String(b.plate).toUpperCase(); }
  function cost(t){ var mpg=+t.mpg, ppl=+t.ppl||0; if(t.mikwh!=null&&t.mpg==null) return +(((+t.miles||0)/Math.max(+t.mikwh||1,0.1))*(ppl/100)).toFixed(2);
    return +((+t.miles||0)/Math.max(mpg||1,1)*4.54609*(ppl/100)).toFixed(2); }
  function carMpg(t){ try{ var g=JSON.parse(localStorage.getItem("gt.garage")||"null")||{}, cs=g.cars||[], p=String(t.plate||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
    var c=cs.filter(function(c){ return String(c.plate||"").toUpperCase().replace(/[^A-Z0-9]/g,"")===p; })[0]||cs[g.i]||cs[0]; return c&&+c.mpg||0; }catch(e){ return 0; } }
  function combine(a,b){ // a, b overlap
    var keepId=(a.hasClip?a:b.hasClip?b:placeOk(a.from)?a:b).id, m=Object.assign({},b,a);
    var named=placeOk(a.from)||placeOk(a.to)?a:b, coords=a.startLat!=null?a:b;
    m.id=keepId; m.ids=[].concat(a.ids||[a.id],b.ids||[b.id]).filter(function(x,i,s){ return x&&s.indexOf(x)===i; });
    m.clipIds=[].concat(a.clipIds||(a.hasClip?[a.id]:[]),b.clipIds||(b.hasClip?[b.id]:[])).filter(function(x,i,s){ return s.indexOf(x)===i; });
    m.hasClip=m.clipIds.length>0; m.when=Math.min(+a.when,+b.when); m.end=Math.max(endOf(a),endOf(b));
    m.from=named.from||a.from||b.from||""; m.to=named.to||a.to||b.to||"";
    ["startLat","startLon","endLat","endLon","pts","gapMi","fixes"].forEach(function(k){ if(coords[k]!=null) m[k]=coords[k]; else delete m[k]; });
    m.miles=Math.max(+a.miles||0,+b.miles||0); m.est=(+a.miles||0)>=(+b.miles||0)?!!a.est:!!b.est;
    var ed=a.mpgEdited?a:b.mpgEdited?b:null; if(ed){ m.mpg=ed.mpg; m.mpgEdited=true; }
    m.ppl=+a.ppl||+b.ppl||m.ppl; m.auto=!!(a.auto||b.auto); m.trackOnly=!!(a.trackOnly&&b.trackOnly); m.plate=a.plate||b.plate||"";
    m.merged=true; delete m.distChecked; m.cost=cost(m); return m; }
  function merge(list){
    var js=list.filter(isJ).sort(function(a,b){ return a.when-b.when; }), other=list.filter(function(t){ return !isJ(t); }), out=[], changed=false;
    js.forEach(function(t){ var p=out[out.length-1];
      if(p&&plateOk(p,t)&&+t.when<=endOf(p)+SLACK&&+p.when<=endOf(t)+SLACK){ out[out.length-1]=combine(p,t); changed=true; } else out.push(t); });
    return {list:out.concat(other).sort(function(a,b){ return (b.when||0)-(a.when||0); }),changed:changed}; }
  async function geocode(q){ if(!placeOk(q)) return null; try{ var ac=window.AbortController?new AbortController():null,tm=ac?setTimeout(function(){ac.abort()},8000):0; var j=await fetch("https://photon.komoot.io/api/?limit=1&lat=54&lon=-2&q="+encodeURIComponent(q),ac?{signal:ac.signal}:{}).finally(function(){clearTimeout(tm)}).then(function(r){ return r.json(); });
    var c=j.features&&j.features[0]&&j.features[0].geometry.coordinates; return c?[c[1],c[0]]:null; }catch(e){ return null; } }
  async function road(points){ var u="https://router.project-osrm.org/route/v1/driving/"+points.map(function(p){ return p[1].toFixed(5)+","+p[0].toFixed(5); }).join(";")+"?overview=false";
    var j=await fetch(u).then(function(r){ return r.json(); }); return j&&j.routes&&j.routes[0]?j.routes[0].distance/1609.344:0; }
  /* Re-estimate patchy journeys. Sparse = straight line start->end is longer than the tracked miles, a big share of the miles
     was bridged across GPS gaps, or very few points for the time taken. */
  async function fix(t){
    if(!isJ(t)||t.distChecked||t.mpgEdited&&t.est) return false;
    var a=t.startLat!=null?[+t.startLat,+t.startLon]:null, b=t.endLat!=null?[+t.endLat,+t.endLon]:null, pts=Array.isArray(t.pts)?t.pts:[];
    if(!a&&pts.length) a=[pts[0][0],pts[0][1]]; if(!b&&pts.length>1) b=[pts[pts.length-1][0],pts[pts.length-1][1]];
    if(!a) a=await geocode(t.from); if(!b) b=await geocode(t.to);
    var mins=(endOf(t)-t.when)/60000, miles=+t.miles||0, line=a&&b?hav(a,b):0;
    var sparse=(line>0.3&&miles<line*1.1)||(+t.gapMi>0&&+t.gapMi>miles*0.3)||(mins>10&&miles<0.2*mins/2&&line>0.5);
    t.distChecked=1;
    if(!sparse||!a||!b) return true;
    var via=[a]; if(pts.length>2){ var step=Math.max(1,Math.ceil(pts.length/20)); for(var i=step;i<pts.length-1;i+=step) via.push([pts[i][0],pts[i][1]]); } via.push(b);
    var r=0; try{ r=await road(via); }catch(e){ try{ r=await road([a,b]); }catch(e2){} }
    if(r>miles){ t.trackedMiles=miles; t.miles=+r.toFixed(2); t.est=true; t.cost=cost(t); }
    else delete t.distChecked; // offline: try again next time
    return true; }
  var busy=null;
  async function run(){ if(busy) return busy; busy=(async function(){
    var m=merge(rd()), list=m.list, changed=m.changed;
    list.forEach(function(t){ if(isJ(t)&&!t.mpg&&t.mikwh==null){ var c=carMpg(t); if(c){ t.mpg=c; t.cost=cost(t); changed=true; } } });
    if(changed) wr(list);
    var todo=list.filter(function(t){ return isJ(t)&&!t.distChecked; }).slice(0,8), any=false;
    for(var i=0;i<todo.length;i++){ if(await fix(todo[i])) any=true; }
    if(any){ var cur=merge(rd()).list, by={}; todo.forEach(function(t){ by[t.id]=t; }); wr(cur.map(function(t){ return by[t.id]?Object.assign(t,by[t.id]):t; })); }
    if(changed||any) try{ window.dispatchEvent(new Event("t3journeys")); }catch(e){}
    return changed||any; })().finally(function(){ busy=null; }); return busy; }
  window.D3JFix={merge:merge,fix:fix,run:run,cost:cost,carMpg:carMpg};
  setTimeout(run,300);
})();
