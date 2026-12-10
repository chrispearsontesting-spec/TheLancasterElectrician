/* Trac3 Buying guide: side-by-side car comparison (T3Compare). Estimate only, same rules for every car.
   Weights: reliability 40 (MOT 25 + beyond MOT 15), running cost 25, age/miles/wear 20 (15 when performance counts),
   asking price 10 (only when both typed), safety 5 (Euro NCAP, when both match), performance 5 (only when both have data).
   Missing parts drop out and the rest are rescaled to 100.
   Data (all on the phone, no accounts): DVSA MOT history (live lookup) incl. hasOutstandingRecall; data/mot-norms.js
   (DVSA anonymised MOT data, OGL v3.0); data/recalls-uk.js (DVSA recalls CSV, OGL v3.0); data/specs-uk.js (cardata.wiki, CC BY 4.0);
   Performance mode runs (IndexedDB driv3-runs); work done (gt.diy).
   New keys: gt.buyCompare.v1 {miles, cars:{VRN:{price,ins,bhp,s060,kg}}}, gt.faultLog.v1 [{id,plate,name,cat,date,miles,cost,note,fixed,added}].
   Anonymous fault sharing is OFF (not approved). */
(function(root){
  "use strict";
  var W={mot:25,beyond:15,run:25,wear:20,price:10,safety:5,perf:5};
  var CATS=["Engine","Gearbox","Electrics","Battery / EV","Software","Turbo","DPF","Timing chain","Other"];
  var BANDS=[[6,"a","3–5"],[9,"b","6–8"],[12,"c","9–11"],[15,"d","12–14"],[20,"e","15–19"],[999,"f","20+"]];
  var KEY="gt.buyCompare.v1", LOG="gt.faultLog.v1";

  function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n));}
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function vrn(p){return String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"");}
  function gbp(n){return "£"+Math.round(n).toLocaleString("en-GB");}
  function kmiles(n){return n>=1000?Math.round(n/1000)+"k":String(n||0);}
  function ukDate(s){var d=new Date(String(s)+"T12:00:00");return isNaN(d)?String(s||""):d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});}
  function up(s){return String(s||"").toUpperCase().replace(/\s+/g," ").trim();}
  function title(s){return String(s||"").toLowerCase().replace(/(^|[\s\-\/])([a-z])/g,function(m,a,b){return a+b.toUpperCase();});}
  function rd(k,d){try{var v=JSON.parse(root.localStorage.getItem(k)||"null");return v==null?d:v;}catch(e){return d;}}
  function wr(k,v){try{root.localStorage.setItem(k,JSON.stringify(v));}catch(e){}}

  var MAKEFIX={"MERCEDES":"MERCEDES-BENZ","MERCEDES BENZ":"MERCEDES-BENZ","VW":"VOLKSWAGEN","CITROËN":"CITROEN","SKODA AUTO":"SKODA"};
  function normMake(m){m=up(m);return MAKEFIX[m]||m;}
  function fuelCode(f){f=String(f||"").toLowerCase();if(/hybrid|phev/.test(f))return "H";if(/elec/.test(f))return "E";if(/diesel/.test(f))return "D";if(/petrol|gasoline/.test(f))return "P";return "O";}
  function modelKey(model){var t=up(model).split(" ");if(/^\d+$/.test(t[0])&&t[1])return t[0]+" "+t[1];return t[0]||"";}
  function band(age){var i;if(age==null)return null;for(i=0;i<BANDS.length;i++)if(age<BANDS[i][0])return BANDS[i];return BANDS[BANDS.length-1];}

  /* ---------- MOT pass-rate norms (DVSA anonymised MOT data) ---------- */
  function normFor(make,model,fuel,age){
    var N=root.T3_MOTNORMS, b=band(age);
    if(!N||!b) return null;
    var mk=normMake(make), md=up(model), fu=fuelCode(fuel), uk=N.uk[b[1]], r, lvl;
    if((r=N.model[mk+"|"+md+"|"+fu+"|"+b[1]])) lvl="model";
    else if((r=N.model[mk+"|"+modelKey(model)+"|"+fu+"|"+b[1]])) lvl="model";
    else if((r=N.make[mk+"|"+fu+"|"+b[1]])) lvl="make";
    if(!r) return uk?{level:"uk",n:uk[0],rate:uk[1],uk:uk[1],band:b[2],year:N.year}:null;
    return {level:lvl,n:r[0],rate:r[1],prs:r[2],uk:uk?uk[1]:r[1],band:b[2],year:N.year};
  }
  function faultAreas(make,model){
    var N=root.T3_MOTNORMS; if(!N||!N.faults) return [];
    var l=N.faults[normMake(make)+"|"+up(model)]||N.faults[normMake(make)+"|"+modelKey(model)]||[];
    return l.map(function(x){return {name:x[0],share:x[1],uk:(N.ukFaults||{})[x[0]]||null};});
  }

  /* ---------- UK recalls (DVSA campaigns: which models, not whether this car was fixed) ---------- */
  /* Recall model names start with the model word; some suffixes are a different car (Yaris Cross, Focus C-Max). */
  var OTHER=/^(CROSS|VERSO|GR|C MAX|CMAX|PLUS|SV|CC|GT|GRAN|ACTIVE|SPORTSVAN|COUNTRYMAN|CLUBMAN|PACEMAN|COUPE|CABRIO\w*|CONVERTIBLE|ROADSTER)\b/;
  function recallsFor(make,model,year,fuel){
    var R=root.T3_RECALLS; if(!R||!year) return [];
    var mk=normMake(make), key=modelKey(model), mine=" "+up(model).replace(/[^A-Z0-9 ]/g," ")+" ", fu=fuelCode(fuel), seen={}, out=[];
    if(key.length<2) return [];
    R.forEach(function(r){
      if(r[0]!==mk||seen[r[4]]) return;
      var rm=r[1].replace(/[^A-Z0-9 ]/g," ").replace(/\s+/g," ").trim();
      if(rm!==key&&rm.indexOf(key+" ")!==0) return;
      var rest=rm.slice(key.length).trim(), m=rest.match(OTHER);
      if(m&&mine.indexOf(" "+m[0]+" ")<0) return;
      if(fuel&&/\b(ELECTRIC|EV|E)\b/.test(rest)&&fu!=="E") return;
      if(fuel&&/\b(PHEV|HEV|HV|HYBRID)\b/.test(rest)&&fu!=="H") return;
      if(year<r[2]||year>r[3]+1) return;
      seen[r[4]]=1; out.push({no:r[4],year:r[5],group:r[6],concern:r[7]});
    });
    return out.sort(function(a,b){return b.year-a.year;});
  }
  function recallStatus(raw){
    var s=String(raw&&raw.hasOutstandingRecall||"").trim().toLowerCase();
    if(s==="yes") return "Yes"; if(s==="no") return "No"; if(s==="unknown") return "Unknown"; if(s==="unavailable") return "Unavailable"; return "";
  }

  /* ---------- specs (cardata.wiki, CC BY 4.0) ---------- */
  function specsFor(make,model,year,fuel,cc){
    var S=root.T3_SPECS; if(!S||!year) return null;
    var mk=normMake(make), md=up(model), key=modelKey(model), fu=fuelCode(fuel), rows;
    function pick(eq){return S.filter(function(r){
      if(r[0]!==mk) return false;
      if(eq?(r[1]!==md&&r[1]!==key):(r[1].indexOf(key+" ")!==0)) return false;
      if(!r[3]) return false;
      var end=r[4]||r[3]+7; if(year<r[3]||year>end+1) return false;
      if(fu!=="O"&&r[5]&&r[5]!==fu&&!(fu==="H"&&r[5]==="P")) return false;
      if(cc&&r[6]&&Math.abs(r[6]-cc)>60) return false;
      return true;});}
    rows=pick(true); if(!rows.length) rows=pick(false);
    if(!rows.length) return null;
    var b=rows.map(function(r){return r[7];}).sort(function(x,y){return x-y;});
    var lo=b[0], hi=b[b.length-1], one=hi<=lo*1.1;
    function med(i){var v=rows.map(function(r){return r[i];}).filter(Boolean).sort(function(x,y){return x-y;});return v.length?v[Math.floor(v.length/2)]:null;}
    return {n:rows.length,bhpLo:lo,bhpHi:hi,bhp:one?Math.round((lo+hi)/2):null,
      nm:one?med(8):null,s060:one?med(9):null,mph:one?med(10):null,variant:rows.length===1?rows[0][2]:""};
  }

  /* ---------- owner data on this phone ---------- */
  function store(){var s=rd(KEY,{});s.miles=+s.miles||10000;s.cars=s.cars||{};return s;}
  /* Power, 0-60 and weight already on a garage car (Populate details) count as "you" here too, unless typed on this page. */
  function garageCar(plate){var k=vrn(plate),s=rd("gt.garage",null);return (s&&s.cars||[]).filter(function(x){return vrn(x.plate)===k;})[0]||null;}
  function userFor(plate){var u=store().cars[vrn(plate)]||{},g=garageCar(plate),o={},f;if(!g)return u;for(f in u)o[f]=u[f];["bhp","s060","kg"].forEach(function(k){if(!(o[k]>0)&&+g[k]>0)o[k]=+g[k];});return o;}
  function setUser(plate,field,val){var s=store(),k=vrn(plate);s.cars[k]=s.cars[k]||{};if(val>0)s.cars[k][field]=val;else delete s.cars[k][field];wr(KEY,s);}
  function setMiles(m){var s=store();s.miles=m>0?m:10000;wr(KEY,s);}
  function setZone(k,v){var s=store();if(k==="zoneDays")s.zoneDays=v>0?Math.min(31,Math.round(v)):0;else s.zone=v;wr(KEY,s);}
  function logsFor(plate){var k=vrn(plate);return (rd(LOG,[])||[]).filter(function(x){return vrn(x.plate)===k;});}
  function addLog(e){var l=rd(LOG,[])||[];e.id=e.id||("f"+Date.now().toString(36));e.added=e.added||Date.now();e.plate=vrn(e.plate);l.unshift(e);wr(LOG,l);return e;}
  function removeLog(id){wr(LOG,(rd(LOG,[])||[]).filter(function(x){return x.id!==id;}));}
  function diyTextFor(plate){var k=vrn(plate),t="";(rd("gt.diy",[])||[]).forEach(function(x){if(vrn(x.plate)===k)t+=" "+(x.text||x.title||x.job||x.name||"");});return t;}
  function measured060(plate){
    var k=vrn(plate);
    return new Promise(function(ok){
      if(!root.indexedDB||!k) return ok(null);
      var r; try{r=root.indexedDB.open("driv3-runs",1);}catch(e){return ok(null);}
      r.onupgradeneeded=function(){r.result.createObjectStore("runs",{keyPath:"id"});};
      r.onerror=function(){ok(null);};
      r.onsuccess=function(){
        try{var g=r.result.transaction("runs","readonly").objectStore("runs").getAll();
          g.onsuccess=function(){var best=null;(g.result||[]).forEach(function(x){var t=parseFloat(x.time);if(vrn(x.plate)===k&&/^0.60 mph$/.test(x.label||"")&&t>0&&(!best||t<best))best=t;});ok(best);};
          g.onerror=function(){ok(null);};
        }catch(e){ok(null);}
      };
    });
  }

  /* ---------- one car, ready to score ---------- */
  function prep(c,ctx){
    ctx=ctx||{}; var info=c.info||{}, raw=info.raw||{}, user=c.user||{};
    var year=info.year||c.year||null;
    var fu=raw.firstUsedDate||raw.registrationDate||"";
    var now=ctx.now||new Date();
    var age=fu&&/^\d{4}-\d\d/.test(fu)?(now-new Date(fu.slice(0,10)))/3.15576e10:(year?now.getFullYear()-year:null);
    if(age!=null) age=Math.max(0,Math.round(age*10)/10);
    var O=root.T3Outlook, out=O?O.score({tests:info.tests||[],year:year,age:age!=null?Math.round(age):null,make:info.make,model:info.model,name:info.name||c.name,fuel:info.fuel,engine:info.engine,doneText:diyTextFor(c.plate)}):{score:60,costLo:300,costHi:700,miles:0,up:[],down:[]};
    var norm=normFor(info.make,info.model,info.fuel,age!=null?age:0);
    var Rl=root.T3Rel, tests=info.tests||[];
    var scan=Rl?Rl.textScan(tests):{tests:0,hits:[],penalty:0};
    var rel0=Rl?Rl.motRel(info.make,info.model,info.fuel,age,out.miles,null):null;
    var clk=Rl?Rl.clocking(tests,rel0&&rel0.typMiles):{flags:[],conf:"Low",perYear:null};
    var perYear=clk.perYear||(age>0&&out.miles?Math.round(out.miles/age):(rel0&&rel0.typMiles)||8000);
    var rel=Rl?Rl.motRel(info.make,info.model,info.fuel,age,out.miles,perYear):null;
    var trend=Rl?Rl.trendFor(rel,year):null;
    /* MOT reliability = this car 50 + model norm 30 + component risk ahead 20 (parts without data drop out) */
    var ns=null, rs=null;
    if(rel&&rel.level!=="uk"){
      ns=clamp(Math.round(50+(rel.pass-rel.ukPass)*250+(trend?clamp((trend.idx-100)*0.5,-10,10):0)),0,100);
      if(rel.ukNextCost>0) rs=clamp(Math.round(50-(rel.nextCost/rel.ukNextCost-1)*100),0,100);
    }else if(!rel&&norm&&norm.level!=="uk") ns=clamp(Math.round(50+(norm.rate-norm.uk)*250),0,100);
    var mw=50, ms=out.score*50; if(ns!=null){mw+=30;ms+=ns*30;} if(rs!=null){mw+=20;ms+=rs*20;}
    var mot=Math.round(ms/mw);
    var motConf=tests.length>=3?(rel&&rel.level==="model"?rel.conf:"Medium"):tests.length?"Medium":"Low";
    if(motConf==="High"&&rel&&rel.level!=="model") motConf="Medium";
    var status=recallStatus(raw), recalls=recallsFor(info.make,info.model,year,info.fuel);
    var rw=Rl?Rl.recallWeight(recalls):{w:3*recalls.length,high:0};
    var sg=Rl?Rl.safetyGate(info.make,info.model,year):[];
    var us=Rl?Rl.nhtsa(info.make,info.model,year,info.fuel):null;
    var surv=Rl&&age!=null&&age>=4?Rl.survival(info.make,info.model,year):null;
    var pack=ctx.matchFault?ctx.matchFault(info.name||c.name,year):(root.matchFault?root.matchFault(info.name||c.name,year):null);
    var highs=((pack&&pack.faults)||[]).filter(function(f){return f.s==="high";});
    var logs=logsFor(c.plate);
    var b=70, notes=[];
    if(status==="Yes"){b-=20;notes.push({bad:1,t:"Open recall on record",d:"DVSA says a recall on this car has not been done yet. Ask for it to be fixed before you buy (free at a dealer)."});}
    else if(status==="No"){b+=5;notes.push({good:1,t:"No open recalls",d:"DVSA shows no outstanding recall on this car."});}
    if(recalls.length&&status!=="No"){b-=Math.min(15,2*rw.w);}
    else if(!recalls.length&&sg.length&&status!=="No"){b-=Math.min(3,sg.length);}
    if(highs.length){b-=Math.min(12,4*highs.length);}
    b-=scan.penalty;
    if(surv){if(surv.idx>=115)b+=6;else if(surv.idx>=105)b+=3;else if(surv.idx<=85)b-=6;else if(surv.idx<=95)b-=3;}
    if(rel&&rel.level==="model"){
      var hot=0;
      if(rel.rust>=0.08&&rel.rust>=rel.ukRust*1.5){b-=4;hot++;}
      if(rel.emis>=0.03&&rel.emis>=rel.ukEmis*1.5){b-=4;hot++;}
      if(rel.oil>=0.04&&rel.oil>=rel.ukOil*1.5){b-=3;hot++;}
      if(!hot&&rel.rust<=rel.ukRust*0.7&&rel.emis<=rel.ukEmis*0.7&&rel.oil<=rel.ukOil*0.7)b+=3;
    }
    var open=logs.filter(function(x){return !x.fixed;}), fixedBig=logs.filter(function(x){return x.fixed&&(+x.cost||0)>=300;});
    b-=Math.min(24,8*open.length); b+=Math.min(8,4*fixedBig.length);
    var beyond=clamp(b,0,100);
    var conf=(status==="Yes"||status==="No"||logs.length)?"High":(recalls.length||highs.length||status||scan.tests>=2||surv)?"Medium":"Low";
    /* liability flags: shown above the score, never averaged away */
    var flags=[];
    clk.flags.forEach(function(f){if(f.lvl!=="info")flags.push(f);});
    if(status==="Yes") flags.push({lvl:rw.high?"red":"amber",k:"recall",t:"Open recall not done",d:rw.high?"This model has safety recalls (brakes, steering, airbags or fire). Get it fixed before you buy.":"Ask for it to be fixed before you buy. Free at a dealer."});
    var expd=Rl?Rl.motExpired(tests,now):null; if(expd) flags.push({lvl:"amber",k:"mot",t:"MOT has run out",d:"Expired "+ukDate(expd)+". It can't be driven away until it passes."});
    var dang=Rl?Rl.lastDanger(tests):null; if(dang) flags.push({lvl:"amber",k:"danger",t:"Dangerous defect at last MOT",d:ukDate(dang.date)+": "+dang.text.slice(0,90)});
    var rS=scan.hits.filter(function(h){return h.k==="rustS";})[0]; if(rS&&(rS.fails||rS.repeat)) flags.push({lvl:"amber",k:"rust",t:"Structural rust on record",d:"Noted at "+rS.tests+" MOT"+(rS.tests===1?"":"s")+(rS.fails?", failed for it":"")+". Get underneath before you buy."});
    if(raw.markedForExport===true) flags.push({lvl:"red",k:"export",t:"Marked for export",d:"DVLA says this car is marked for export."});
    if(raw.markedAsScrapped===true) flags.push({lvl:"red",k:"scrap",t:"Marked as scrapped",d:"DVLA says this car was scrapped."});
    var fuelKey=c.fuel||(fuelCode(info.fuel)==="E"?"electric":fuelCode(info.fuel)==="D"?"diesel":"petrol");
    var eea=Rl?Rl.eea(info.make,info.model,year,info.fuel,info.engine):null;
    var co2=raw.co2Emissions!=null?raw.co2Emissions:null, co2Src=co2!=null?"DVLA":"";
    if(co2==null&&eea&&eea.co2&&year&&year<2017){co2=eea.co2;co2Src="EEA typical";}
    if(co2==null&&Rl&&year&&year>=2001&&year<2017){co2=Rl.co2FromMpg(c.official,fuelKey,c.scheme);if(co2!=null)co2Src="official mpg";}
    var ved=root.vedAnnual?root.vedAnnual({year:year,fuel:info.fuel||fuelKey,co2:co2,plate:c.plate,firstUsedDate:fu.slice(0,10),engine:info.engine}):null;
    var cz=Rl?Rl.caz(info.fuel||fuelKey,fu,year,raw.euroStatus):null;
    var nc=root.ncapFor?root.ncapFor(info.name||c.name,year):null;
    var spec=specsFor(info.make,info.model,year,info.fuel,info.engine);
    var m060=ctx.measured&&ctx.measured[vrn(c.plate)];
    var perf={bhp:null,bhpSrc:"",bhpTxt:"",nm:null,s060:null,s060Src:"",mph:null,kg:user.kg||null,kgSrc:user.kg?"you":""};
    if(!perf.kg&&eea&&eea.kg){perf.kg=eea.kg;perf.kgSrc="off";}
    if(user.bhp){perf.bhp=user.bhp;perf.bhpSrc="you";}
    else if(spec&&spec.bhp){perf.bhp=spec.bhp;perf.bhpSrc="off";}
    else if(spec){perf.bhpTxt=spec.bhpLo+"–"+spec.bhpHi;perf.bhpSrc="off";}
    if(spec){perf.nm=spec.nm;perf.mph=spec.mph;}
    if(m060){perf.s060=m060;perf.s060Src="meas";}
    else if(user.s060){perf.s060=user.s060;perf.s060Src="you";}
    else if(spec&&spec.s060){perf.s060=spec.s060;perf.s060Src="off";}
    var model=title(info.model||"")||String(c.name||"Car").split(" ").slice(1,2).join(" ")||"Car";
    return {plate:vrn(c.plate),name:info.name||c.name||"Car",short:model.split(" ")[0],year:year,age:age,miles:out.miles||0,
      fuelKey:fuelKey,mpg:c.mpg||null,unit:c.unit||"mpg",out:out,mot:mot,normScore:ns,norm:norm,areas:faultAreas(info.make,info.model),
      status:status,recalls:recalls,highs:highs,logs:logs,openLogs:open,beyond:beyond,conf:conf,notes:notes,
      vedLine:ved&&ved.extraLine||"",ved:ved&&ved.ok?ved.amount:null,vedSrc:ved&&ved.ok?((co2Src&&co2Src!=="DVLA"&&year<2017)||(ved.kind!=="exact"&&ved.kind!=="free")?"est":"rule"):"",co2:co2,co2Src:co2Src,ins:user.ins||null,price:user.price||null,ncap:nc&&!nc.none?nc:null,spec:spec,perf:perf,
      rel:rel,trend:trend,scan:scan,clk:clk,perYear:perYear,typMiles:rel&&rel.typMiles,surv:surv,rw:rw,sg:sg,us:us,cz:cz,flags:flags,motConf:motConf,
      official:c.official||null,mpgSrc:c.official?"Official":c.mpg?"You typed":"",testsN:tests.length};
  }

  /* ---------- the comparison ---------- */
  var CV={High:3,Medium:2,Low:1};
  function worse(x,y){return (CV[x]||1)<=(CV[y]||1)?x:y;}
  function confOf(v){return v>=2.5?"High":v>=1.7?"Medium":"Low";}
  function zoneCost(c,s){
    var Z=root.T3Rel&&root.T3Rel.ZONES, z=Z&&Z[s.zone||"london"];
    if(!z||!(s.zoneDays>0)||!c.cz||c.cz.ok!==false) return 0;
    return z.day*s.zoneDays*12;
  }
  function compare(A,B,opt){
    opt=opt||{}; var miles=opt.miles||10000, mc=opt.monthCost||function(){return null;}, st=opt.store||{zone:"london",zoneDays:0};
    var parts=[], k;
    function rel(a,b,lowerBetter){if(lowerBetter){var m=Math.min(a,b);return [m>0?100*m/a:100,m>0?100*m/b:100];}var x=Math.max(a,b);return [x>0?100*a/x:0,x>0?100*b/x:0];}
    function add(id,w,sa,sb,conf){parts.push({id:id,w:w,a:Math.round(clamp(sa,0,100)),b:Math.round(clamp(sb,0,100)),conf:conf||"Medium"});}
    add("mot",W.mot,A.mot,B.mot,worse(A.motConf||"Low",B.motConf||"Low"));
    add("beyond",W.beyond,A.beyond,B.beyond,worse(A.conf,B.conf));
    var runA=null, runB=null, zA=zoneCost(A,st), zB=zoneCost(B,st);
    if(A.mpg&&B.mpg){
      runA=mc(A.mpg,A.fuelKey)*miles/1000; runB=mc(B.mpg,B.fuelKey)*miles/1000;
      if(A.ved!=null&&B.ved!=null){runA+=A.ved;runB+=B.ved;}
      if(A.ins&&B.ins){runA+=A.ins;runB+=B.ins;}
      runA+=zA; runB+=zB;
      var rr=rel(runA,runB,true);
      var rc=(A.official&&B.official)?"High":"Medium"; if(A.vedSrc==="est"||B.vedSrc==="est"||A.ved==null||B.ved==null) rc=worse(rc,"Medium");
      add("run",W.run,rr[0],rr[1],rc);
    }
    var perfOn=!!((A.perf.bhp&&B.perf.bhp)||(A.perf.s060&&B.perf.s060));
    var wA=(A.out.costLo+A.out.costHi)/2, wB=(B.out.costLo+B.out.costHi)/2, wr2=rel(wA,wB,true);
    function wear(c,r){
      var abs=clamp(100-(c.miles||0)/2000,0,100), ms=abs;
      if(c.typMiles&&c.age>0){var exp=c.typMiles*c.age;ms=(abs+clamp(70-((c.miles||0)/exp-1)*40,0,100))/2;}
      return ((c.age!=null?clamp(100-c.age*5,0,100):60)+ms+r)/3;
    }
    add("wear",perfOn?15:W.wear,wear(A,wr2[0]),wear(B,wr2[1]),(A.testsN&&B.testsN)?"High":"Low");
    if(A.price&&B.price){var pr=rel(A.price,B.price,true);add("price",W.price,pr[0],pr[1],"High");}
    var nowY=(opt.now||new Date()).getFullYear();
    function valid(n){return !!(n&&n.tested&&nowY-n.tested<=6);}
    if(A.ncap&&B.ncap&&A.ncap.stars&&B.ncap.stars){
      /* Euro NCAP ratings are valid for six years (their rule): older tests count for less */
      var sf=function(n){var s=n.stars*20;if(n.old)s-=20;if(!valid(n))s-=30;return s;};
      add("safety",W.safety,sf(A.ncap),sf(B.ncap),valid(A.ncap)&&valid(B.ncap)?"High":"Medium");
    }
    if(perfOn){
      var sa=[],sb=[],t;
      if(A.perf.bhp&&B.perf.bhp){t=rel(A.perf.bhp,B.perf.bhp,false);sa.push(t[0]);sb.push(t[1]);}
      if(A.perf.s060&&B.perf.s060){t=rel(A.perf.s060,B.perf.s060,true);sa.push(t[0]);sb.push(t[1]);}
      var pc=(A.perf.bhpSrc==="you"||B.perf.bhpSrc==="you"||A.perf.s060Src==="you"||B.perf.s060Src==="you")?"Medium":"High";
      add("perf",W.perf,sa.reduce(function(x,y){return x+y;},0)/sa.length,sb.reduce(function(x,y){return x+y;},0)/sb.length,pc);
    }
    var tw=0,ta=0,tb=0,tc=0;
    parts.forEach(function(p){tw+=p.w;ta+=p.w*p.a;tb+=p.w*p.b;tc+=p.w*(CV[p.conf]||1);});
    var sA=Math.round(ta/tw), sB=Math.round(tb/tw);
    var res={a:A,b:B,parts:parts,weightTotal:tw,scoreA:sA,scoreB:sB,runA:runA,runB:runB,zoneA:zA,zoneB:zB,miles:miles,perfOn:perfOn,wearA:wA,wearB:wB,
      conf:confOf(tc/tw),nowYear:nowY,store:st};
    res.gapNeed={High:5,Medium:8,Low:12}[res.conf];
    res.redA=A.flags.filter(function(f){return f.lvl==="red";}); res.redB=B.flags.filter(function(f){return f.lvl==="red";});
    /* the better buy: higher score, unless it has a red flag and the other doesn't */
    var hi=sA>=sB?"a":"b", lo=hi==="a"?"b":"a";
    res.best=Math.abs(sA-sB)<=res.gapNeed?"":hi;
    if(res.best&&res["red"+hi.toUpperCase()].length&&!res["red"+lo.toUpperCase()].length) res.best=lo+"!";
    if(res.redA.length&&res.redB.length) res.best="";
    res.missing={a:missing(A),b:missing(B)};
    res.pros={a:prosCons(A,B,res,"a",1),b:prosCons(B,A,res,"b",1)};
    res.cons={a:prosCons(A,B,res,"a",-1),b:prosCons(B,A,res,"b",-1)};
    res.verdict=verdict(res);
    return res;
  }
  /* missing data never counts as good: list it */
  function missing(c){
    var m=[];
    if(!c.rel||c.rel.level==="uk") m.push("No model MOT figures");
    if(!c.testsN) m.push("No MOT history");
    if(!c.mpg) m.push("No mpg");
    if(c.ved==null) m.push("Road tax not worked out");
    if(!c.cz||c.cz.ok==null) m.push("Clean air zones not certain");
    if(!c.ncap) m.push("No Euro NCAP match");
    if(!c.surv) m.push("No survival figures");
    if(!c.status) m.push("No recall status from DVSA");
    return m;
  }
  function part(res,id){for(var i=0;i<res.parts.length;i++)if(res.parts[i].id===id)return res.parts[i];return null;}

  function prosCons(X,Y,res,side,dir){
    var L=[], o=side==="a"?"b":"a";
    function push(w,t){var k=String(t).split(" ").slice(0,3).join(" ").toLowerCase();for(var i=0;i<L.length;i++)if(String(L[i].t).split(" ").slice(0,3).join(" ").toLowerCase()===k){L[i].w=Math.max(L[i].w,w);return;}L.push({w:w,t:t});}
    function d(id){var p=part(res,id);return p?p[side]-p[o]:0;}
    var runX=side==="a"?res.runA:res.runB, runY=side==="a"?res.runB:res.runA;
    if(dir>0){
      if(X.status==="No") push(5,"No open recalls");
      if(X.norm&&X.norm.level==="model"&&X.norm.rate-X.norm.uk>=0.03) push(6,"Passes its MOT more often than most");
      if(d("mot")>=8) push(7,(X.out.up&&X.out.up[0]&&!X.out.up[0].gen)?X.out.up[0].lab:"Stronger MOT history");
      if(runX!=null&&runY-runX>=100) push(8,"About "+gbp(runY-runX)+" a year cheaper to run");
      if(Y.miles-X.miles>=15000) push(5,"Fewer miles ("+kmiles(X.miles)+" vs "+kmiles(Y.miles)+")");
      if(Y.age!=null&&X.age!=null&&Y.age-X.age>=2) push(4,"Newer, "+Math.round(X.age)+" years old");
      var wX=side==="a"?res.wearA:res.wearB, wY=side==="a"?res.wearB:res.wearA;
      if(wY-wX>=300) push(4,"Less wear and tear ahead");
      if(X.price&&Y.price&&Y.price-X.price>=250) push(6,gbp(Y.price-X.price)+" cheaper to buy");
      if(d("perf")>=8) push(3,(X.perf.s060&&Y.perf.s060&&X.perf.s060<Y.perf.s060)?"Quicker, 0–60 in "+X.perf.s060+" s":"More power");
      if(d("safety")>=10) push(3,"Better crash rating");
      if(X.surv&&Y.surv&&X.surv.idx-Y.surv.idx>=10&&X.surv.idx>=100) push(5,"More of these are still on the road");
      if(X.rel&&X.rel.level==="model"&&X.rel.rust<=X.rel.ukRust*0.6&&X.age>=6) push(4,"Rusts less than most");
      if(X.cz&&X.cz.ok===true&&Y.cz&&Y.cz.ok===false) push(6,"Meets ULEZ and clean air zones");
    }else{
      X.flags.forEach(function(f){push(f.lvl==="red"?12:8,f.t);});
      if(X.cz&&X.cz.ok===false&&Y.cz&&Y.cz.ok!==false) push(6,"Charged in ULEZ and CAZ D");
      if(X.rel&&X.rel.level==="model"&&X.rel.rust>=0.08&&X.rel.rust>=X.rel.ukRust*1.5) push(5,"Rusts more than most ("+Math.round(X.rel.rust*100)+"% get a rust note)");
      if(X.rel&&X.rel.level==="model"&&X.rel.emis>=0.03&&X.rel.emis>=X.rel.ukEmis*1.5) push(5,"Smoke or emissions faults more common");
      if(X.surv&&X.surv.idx<=85) push(4,"Fewer still on the road than most");
      var sc=X.scan.hits.filter(function(h){return h.repeat&&h.k!=="rustS";})[0]; if(sc) push(5,sc.lab+" noted at "+sc.tests+" MOTs");
      if(X.status==="Yes") push(10,"Open recall on this car");
      if(X.openLogs.length) push(9,"Open fault you logged: "+X.openLogs[0].cat);
      if(X.norm&&X.norm.level==="model"&&X.norm.uk-X.norm.rate>=0.03) push(6,"Fails its MOT more than most");
      if(d("mot")<=-8) push(7,(X.out.down&&X.out.down[0])?X.out.down[0].lab:"Weaker MOT history");
      if(X.highs.length) push(5,"Known check: "+shortFault(X.highs[0].t));
      if(X.recalls.length>=3&&X.status!=="No") push(4,X.recalls.length+" UK recall campaigns for this model");
      if(runX!=null&&runX-runY>=100) push(6,"Costs "+gbp(runX-runY)+" a year more to run");
      if(X.price&&Y.price&&X.price-Y.price>=250) push(5,"Higher asking price");
      if(X.miles-Y.miles>=25000) push(4,"Higher miles");
    }
    var seen={};
    return L.sort(function(a,b){return b.w-a.w;}).filter(function(x){if(seen[x.t])return false;seen[x.t]=1;return true;}).slice(0,3).map(function(x){return x.t;});
  }
  function shortFault(t){t=String(t||"").replace(/\s*\(.*?\)\s*/g," ").trim();var s=t.split(/[.,;:–—-]\s/)[0];return s.length>42?s.slice(0,40).replace(/\s+\S*$/,"")+"…":s;}

  var PLAIN={mot:"MOT history",beyond:"reliability beyond the MOT",run:"running cost",wear:"age, miles and wear",price:"price",safety:"safety",perf:"performance"};
  function verdict(res){
    var A=res.a,B=res.b, gap=Math.abs(res.scoreA-res.scoreB);
    var w=res.scoreA>=res.scoreB?"a":"b", l=w==="a"?"b":"a", W2=res[w], L2=res[l];
    function leads(side){var o=side==="a"?"b":"a";return res.parts.filter(function(p){return p[side]-p[o]>=6;}).sort(function(x,y){return (y[side]-y[o])*y.w-(x[side]-x[o])*x.w;}).map(function(p){return PLAIN[p.id];});}
    function list(a){return a.length>1?a.slice(0,-1).join(", ")+" and "+a[a.length-1]:a[0]||"";}
    var lw=leads(w).slice(0,2), ll=leads(l).slice(0,2);
    var run=(res.runA!=null&&Math.abs(res.runA-res.runB)>=50)?" The "+(res.runA<res.runB?A.short:B.short)+" is about "+gbp(Math.abs(res.runA-res.runB))+" a year cheaper to run.":"";
    var rw=res["red"+w.toUpperCase()], rl=res["red"+l.toUpperCase()], t;
    if(rw.length&&rl.length) t="Both cars have a red flag ("+W2.short+": "+rw[0].t.toLowerCase()+"; "+L2.short+": "+rl[0].t.toLowerCase()+"). Sort those out before comparing scores.";
    else if(rw.length) t="The "+W2.short+" scores higher on paper, but it has a red flag: "+rw[0].t.toLowerCase()+". Treat it as the riskier buy until that's cleared. The "+L2.short+" is the safer buy for now.";
    else if(gap<=res.gapNeed) t="Too close to call"+(res.conf!=="High"?" with the data we have":"")+". "+(lw.length?"The "+W2.short+" edges "+list(lw)+(ll.length?"; the "+L2.short+" is better on "+list(ll):"")+".":"They score much the same.")+run;
    else t="The "+W2.short+" looks the safer buy"+(lw.length?", mainly on "+list(lw):"")+"."+(ll.length?" The "+L2.short+" does better on "+list(ll)+".":"")+run;
    if(!rw.length&&rl.length) t+=" The "+L2.short+" has a red flag: "+rl[0].t.toLowerCase()+".";
    if(res[w].status==="Yes"||res[l].status==="Yes") t+=" Get any open recall done before you buy.";
    return t;
  }

  /* ---------- rendering ---------- */
  var BADGE={off:"<span class='t3b off'>Official</span>",meas:"<span class='t3b meas'>Measured</span>",you:"<span class='t3b you'>You typed</span>"};
  function cell(v,sub,win,extra){return "<div class='t3cell"+(win?" win":"")+"'><b>"+v+"</b>"+(sub?"<span>"+sub+"</span>":"")+(extra||"")+"</div>";}
  function row(lab,a,b){return "<div class='t3lab'>"+lab+"</div>"+a+b;}
  function confB(c){return "<span class='t3conf "+(c==="High"?"hi":c==="Medium"?"mid":"lo")+"'>"+c+"</span>";}
  function winOf(res,id){var p=part(res,id);if(!p||p.a===p.b)return "";return p.a>p.b?"a":"b";}

  function tableHtml(res){
    var A=res.a,B=res.b,h="", w;
    function both(id,fa,fb){w=winOf(res,id);return [fa(w==="a"),fb(w==="b")];}
    function ms(c){return c.testsN?"Based on "+c.testsN+" MOT"+(c.testsN===1?"":"s"):"No MOT history";}
    var r=both("mot",function(x){return cell(A.mot,ms(A),x,confB(A.motConf));},function(x){return cell(B.mot,ms(B),x,confB(B.motConf));});
    h+=row("MOT reliability",r[0],r[1]);
    r=both("beyond",function(x){return cell(A.beyond,"",x,confB(A.conf));},function(x){return cell(B.beyond,"",x,confB(B.conf));});
    h+=row("Beyond MOT",r[0],r[1]);
    function pr(c){if(c.rel)return cell(Math.round(c.rel.pass*100)+"%",c.rel.level==="model"?"First time · "+nf(c.rel.n)+" tests":c.rel.level==="make"?"Make average":"UK average",false);return c.norm?cell(Math.round(c.norm.rate*100)+"%",c.norm.level==="model"?"First time · this age":c.norm.level==="make"?"Make average":"UK average",false):cell("—","No data");}
    var ra=A.rel?A.rel.pass:A.norm&&A.norm.rate, rb=B.rel?B.rel.pass:B.norm&&B.norm.rate, lv=function(c){return c.rel?c.rel.level:c.norm?c.norm.level:"uk";};
    var na=ra!=null&&rb!=null&&lv(A)!=="uk"&&lv(B)!=="uk"?(ra>rb?"a":ra<rb?"b":""):"";
    h+=row("Model pass rate",pr(A).replace("t3cell'","t3cell"+(na==="a"?" win":"")+"'"),pr(B).replace("t3cell'","t3cell"+(na==="b"?" win":"")+"'"));
    w=winOf(res,"run");
    var sub=res.miles.toLocaleString("en-GB")+" miles";
    h+=row("Yearly running",res.runA!=null?cell(gbp(res.runA),sub,w==="a"):cell("—","Needs mpg"),res.runB!=null?cell(gbp(res.runB),sub,w==="b"):cell("—","Needs mpg"));
    function tx(c){return c.ved!=null?cell(gbp(c.ved),c.vedSrc==="est"?"Estimate from official mpg":"A year",false):cell("—","Check on GOV.UK");}
    h+=row("Road tax",tx(A),tx(B));
    function cz(c){if(!c.cz)return cell("—","Not checked");var z=c===A?res.zoneA:res.zoneB;return cell(c.cz.ok===true?"Meets":c.cz.ok===false?"Charged":"Check V5C",c.cz.ok===false&&z?gbp(z)+" a year at your days":esc(c.cz.why),c.cz.ok===true&&!(c===A?B:A).cz.ok);}
    h+=row("ULEZ / CAZ",cz(A),cz(B));
    var wa=res.wearA<res.wearB?"a":res.wearA>res.wearB?"b":"";
    h+=row("3-year wear",cell(gbp(A.out.costLo)+"–"+gbp(A.out.costHi).slice(1),"Typical jobs ahead",wa==="a"),cell(gbp(B.out.costLo)+"–"+gbp(B.out.costHi).slice(1),"Typical jobs ahead",wa==="b"));
    w=winOf(res,"wear");
    function am(c){return (c.age!=null?Math.round(c.age)+"y":"?")+" · "+kmiles(c.miles);}
    h+=row("Age &amp; miles",cell(am(A),"From the MOT",w==="a"),cell(am(B),"From the MOT",w==="b"));
    w=winOf(res,"price");
    h+=row("Asking price",A.price?cell(gbp(A.price),"You typed",w==="a"):cell("—","Type below"),B.price?cell(gbp(B.price),"You typed",w==="b"):cell("—","Type below"));
    w=winOf(res,"safety");
    function sf(c,x){if(!(c.ncap&&c.ncap.stars))return cell("—","No match");var t=c.ncap.tested, old=t&&res.nowYear-t>6;return cell(c.ncap.stars+" stars","Euro NCAP"+(t?" "+t:"")+(old?" · over 6 years old":""),x);}
    h+=row("Safety",sf(A,w==="a"),sf(B,w==="b"));
    return "<div class='t3card' id='t3Table'><div class='t3head'><h3>Side by side</h3><span class='muted'>Winner highlighted</span></div><div class='t3grid'><div class='t3h'></div><div class='t3h'>"+esc(A.short)+"</div><div class='t3h'>"+esc(B.short)+"</div>"+h+"</div>"+[A,B].filter(function(c){return c.vedLine;}).map(function(c){return "<p class='t3note'>"+esc(c.short)+": "+esc(c.vedLine)+"</p>";}).join("")+"</div>";
  }
  function perfHtml(res){
    var A=res.a,B=res.b;
    if(!A.perf.bhp&&!A.perf.bhpTxt&&!A.perf.s060&&!B.perf.bhp&&!B.perf.bhpTxt&&!B.perf.s060&&!A.perf.kg&&!B.perf.kg) return "";
    function better(x,y,low){if(!x||!y||x===y)return [false,false];return low?[x<y,y<x]:[x>y,y>x];}
    function v(c,val,unit,src){return val?cell(val+unit,"",false,src?BADGE[src]:""):cell("—","");}
    var h="", b;
    b=better(A.perf.bhp,B.perf.bhp);
    function pw(c){return c.perf.bhp?c.perf.bhp+" bhp":c.perf.bhpTxt?c.perf.bhpTxt+" bhp":"";}
    h+=row("Power",v(A,pw(A),"",A.perf.bhpSrc).replace("t3cell'","t3cell"+(b[0]?" win":"")+"'"),v(B,pw(B),"",B.perf.bhpSrc).replace("t3cell'","t3cell"+(b[1]?" win":"")+"'"));
    b=better(A.perf.nm,B.perf.nm);
    h+=row("Torque",v(A,A.perf.nm," Nm",A.perf.nm?"off":"").replace("t3cell'","t3cell"+(b[0]?" win":"")+"'"),v(B,B.perf.nm," Nm",B.perf.nm?"off":"").replace("t3cell'","t3cell"+(b[1]?" win":"")+"'"));
    b=better(A.perf.s060,B.perf.s060,true);
    h+=row("0–60",v(A,A.perf.s060," s",A.perf.s060Src).replace("t3cell'","t3cell"+(b[0]?" win":"")+"'"),v(B,B.perf.s060," s",B.perf.s060Src).replace("t3cell'","t3cell"+(b[1]?" win":"")+"'"));
    function ptw(c){return c.perf.bhp&&c.perf.kg?Math.round(c.perf.bhp/(c.perf.kg/1000)):null;}
    var pa=ptw(A),pb=ptw(B); b=better(pa,pb);
    h+=row("Power / weight",pa?cell(pa+" bhp/t",A.perf.kg.toLocaleString("en-GB")+" kg",b[0]):cell("—","Type weight"),pb?cell(pb+" bhp/t",B.perf.kg.toLocaleString("en-GB")+" kg",b[1]):cell("—","Type weight"));
    b=better(A.perf.mph,B.perf.mph);
    h+=row("Top speed",v(A,A.perf.mph," mph",A.perf.mph?"off":"").replace("t3cell'","t3cell"+(b[0]?" win":"")+"'"),v(B,B.perf.mph," mph",B.perf.mph?"off":"").replace("t3cell'","t3cell"+(b[1]?" win":"")+"'"));
    var note=res.perfOn?"Counts · both have data":"Not counted · needs both";
    var range=(A.perf.bhpTxt||B.perf.bhpTxt)?"<p class='t3note'>A range means more than one engine fits. Type the power below to pick yours.</p>":"";
    return "<div class='t3card' id='t3Perf'><div class='t3head'><h3>Performance</h3><span class='muted'>"+note+"</span></div><div class='t3grid'><div class='t3h'></div><div class='t3h'>"+esc(A.short)+"</div><div class='t3h'>"+esc(B.short)+"</div>"+h+"</div>"+range+"</div>";
  }
  function pcHtml(res){
    function col(c,pros,cons){
      var li=pros.map(function(t){return "<li class='pro'>"+esc(t)+"</li>";}).join("")+cons.map(function(t){return "<li class='con'>"+esc(t)+"</li>";}).join("");
      return "<div class='t3pc'><h4>"+esc(c.short)+"</h4><ul>"+(li||"<li class='muted'>Nothing stands out.</li>")+"</ul></div>";
    }
    return "<div class='t3pcs'>"+col(res.a,res.pros.a,res.cons.a)+col(res.b,res.pros.b,res.cons.b)+"</div>";
  }
  function beyondHtml(c){
    var h="";
    var st={Yes:"Open recall: not done yet",No:"No open recall",Unknown:"Recall status unknown",Unavailable:"Recall status unavailable"}[c.status]||"Recall status not returned";
    h+="<p class='t3line"+(c.status==="Yes"?" bad":c.status==="No"?" good":"")+"'><b>"+st+"</b><span>From the DVSA record for this car</span></p>";
    if(c.recalls.length){
      h+="<p class='t3line'><b>"+c.recalls.length+" UK recall campaign"+(c.recalls.length===1?"":"s")+" for this model and year</b><span>"+(c.status==="No"?"None open on this car.":"Ask if each was done. Free at a dealer.")+"</span></p><ul class='t3recalls'>"+
        c.recalls.slice(0,2).map(function(r){return "<li><b>"+esc(title(r.group))+"</b> · "+esc(r.concern)+" <span class='muted'>"+esc(r.no)+"</span></li>";}).join("")+(c.recalls.length>2?"<li class='muted'>+"+(c.recalls.length-2)+" more on the DVSA recall checker</li>":"")+"</ul>";
    }
    if(c.areas.length){
      h+="<p class='t3line'><b>Most common MOT fails, this model</b><span>"+c.areas.map(function(a){var pct=Math.round(a.share*100), u=a.uk!=null?Math.round(a.uk*100):null;return esc(a.name.replace(/, reflectors and electrical equipment/i," and electrics"))+" "+pct+"%"+(u!=null?(pct>u+1?" (UK "+u+"%)":pct<u-1?" (UK "+u+"%)":""):"");}).join(" · ")+"</span></p>";
    }
    c.scan.hits.forEach(function(x){
      h+="<p class='t3line"+(x.fails||x.repeat?" bad":"")+"'><b>"+esc(x.lab)+" on this car's MOTs</b><span>"+x.tests+" of "+c.scan.tests+" tests"+(x.fails?" · failed "+x.fails+(x.fails===1?" time":" times"):" · advisory")+(x.last?" · last "+esc(ukDate(x.last)):"")+modelRate(c,x.k)+"</span></p>";
    });
    c.clk.flags.filter(function(f){return f.lvl==="info";}).forEach(function(f){h+="<p class='t3line'><b>"+esc(f.t)+"</b><span>"+esc(f.d)+"</span></p>";});
    if(c.testsN>=2&&!c.clk.flags.length) h+="<p class='t3line good'><b>Mileage looks consistent</b><span>"+c.clk.points+" readings, no drops or big gaps</span></p>";
    if(c.surv) h+="<p class='t3line"+(c.surv.idx>=105?" good":c.surv.idx<=95?" bad":"")+"'><b>"+c.surv.pct+"% of "+c.surv.year+" "+esc(title(c.surv.model))+" cars still licensed</b><span>"+(c.surv.base?"All "+c.surv.year+" cars: "+c.surv.base+"%":"")+" · DfT VEH0124 · "+c.surv.conf+"</span></p>";
    if(c.sg.length) h+="<p class='t3line'><b>"+c.sg.length+" EU Safety Gate alert"+(c.sg.length===1?"":"s")+"</b><span>"+c.sg.slice(0,2).map(function(g){return esc(g.risk)+(g.year?" ("+g.year+")":"");}).join(" · ")+(c.recalls.length?" · Usually the same as the UK recalls":"")+"</span></p>";
    if(c.us&&root.T3Rel) h+="<p class='t3line us'><b>US twin notes <span class='t3conf lo'>Low · not scored</span></b><span>"+esc(root.T3Rel.nhtsaText(c.us))+" "+esc(c.us.why)+". NHTSA.</span></p>";
    if(c.highs.length) h+="<p class='t3line'><b>Known checks</b><span>"+c.highs.slice(0,3).map(function(f){return esc(shortFault(f.t));}).join(" · ")+"</span></p>";
    c.logs.forEach(function(l){
      h+="<p class='t3line"+(l.fixed?"":" bad")+"'><b>"+esc(l.cat)+(l.fixed?" · fixed":" · open")+"</b><span>"+[l.date?esc(ukDate(l.date)):"",l.miles?Number(l.miles).toLocaleString("en-GB")+" miles":"",l.cost?gbp(l.cost):"",esc(l.note||"")].filter(Boolean).join(" · ")+"</span><button type='button' class='t3x' data-del='"+esc(l.id)+"'>Remove</button></p>";
    });
    h+="<button type='button' class='btn grey t3log' data-plate='"+esc(c.plate)+"'>Log a fault</button>";
    return "<div class='t3bm'><h4>"+esc(c.short)+" "+confB(c.conf)+"</h4>"+h+"</div>";
  }
  function nf(n){return Number(n||0).toLocaleString("en-GB");}
  function modelRate(c,k){
    var r=c.rel; if(!r||r.level==="uk") return "";
    var m={rust:["rust","ukRust"],rustS:["rust","ukRust"],oil:["oil","ukOil"],smoke:["emis","ukEmis"],emis:["emis","ukEmis"],dpf:["emis","ukEmis"],mil:["emis","ukEmis"]}[k];
    if(!m) return "";
    return " · this model "+Math.round(r[m[0]]*100)+"%, UK "+Math.round(r[m[1]]*100)+"%";
  }
  function relHtml(res){
    var A=res.a,B=res.b; if(!A.rel&&!B.rel) return "";
    function pc(v){return v==null?"—":(v<0.1&&v>0?(Math.round(v*1000)/10):Math.round(v*100))+"%";}
    function cmp(c,v,u,low){if(!c.rel||v==null)return cell("—","No data");var bad=low?v>u*1.15:v<u*0.97, good=low?v<u*0.85:v>u*1.03;return "<div class='t3cell"+(good?" win":"")+(bad?" warn":"")+"'><b>"+pc(v)+"</b><span>UK "+pc(u)+"</span></div>";}
    var h="";
    h+=row("Pass first time",cmp(A,A.rel&&A.rel.pass,A.rel&&A.rel.ukPass),cmp(B,B.rel&&B.rel.pass,B.rel&&B.rel.ukPass));
    h+=row("Rust noted",cmp(A,A.rel&&A.rel.rust,A.rel&&A.rel.ukRust,1),cmp(B,B.rel&&B.rel.rust,B.rel&&B.rel.ukRust,1));
    h+=row("Smoke / emissions",cmp(A,A.rel&&A.rel.emis,A.rel&&A.rel.ukEmis,1),cmp(B,B.rel&&B.rel.emis,B.rel&&B.rel.ukEmis,1));
    h+=row("Oil leak",cmp(A,A.rel&&A.rel.oil,A.rel&&A.rel.ukOil,1),cmp(B,B.rel&&B.rel.oil,B.rel&&B.rel.ukOil,1));
    function nx(c){if(!c.rel)return cell("—","No data");return "<div class='t3cell"+(c.rel.nextCost<c.rel.ukNextCost*0.9?" win":c.rel.nextCost>c.rel.ukNextCost*1.15?" warn":"")+"'><b>"+gbp(c.rel.nextCost)+"</b><span>UK "+gbp(c.rel.ukNextCost)+"</span></div>";}
    h+=row("Next MOT repairs",nx(A),nx(B));
    function top(c){if(!c.rel)return "";var t=c.rel.comps.slice(0,3);return "<div class='t3bm'><h4>"+esc(c.short)+" "+confB(c.rel.conf)+"</h4><p class='t3line'><b>Most likely at the next MOT</b><span>"+t.map(function(x){return esc(x.name)+" "+Math.round(x.p*100)+"% (UK "+Math.round(x.uk*100)+"%), £"+x.lo+"–"+x.hi;}).join(" · ")+"</span></p>"+curve(c)+trendLine(c)+"<p class='t3sub'>"+(c.rel.level==="model"?"Based on "+nf(c.rel.nAll)+" MOTs of this model":c.rel.level==="make"?"Make average, "+nf(c.rel.n)+" MOTs":"UK average only")+" · "+esc(c.rel.band)+(c.rel.mband?" · "+esc(c.rel.mband):"")+"</p></div>";}
    function curve(c){
      var pts=c.rel.curve.filter(function(x){return x.rust!=null;}); if(pts.length<2) return "";
      var mx=Math.max.apply(null,pts.map(function(x){return Math.max(x.rust,x.uk||0);}))||1;
      return "<div class='t3curve' aria-label='Rust by age'><b>Rust by age</b><div class='t3bars'>"+pts.map(function(x){return "<div><i style='height:"+Math.round(x.rust/mx*100)+"%'></i><u style='bottom:"+Math.round((x.uk||0)/mx*100)+"%'></u><span>"+esc(x.label.replace(" years","y"))+"</span></div>";}).join("")+"</div><span class='t3sub'>Bars: this model · line: UK</span></div>";
    }
    function trendLine(c){var t=c.trend;if(!t)return "";return "<p class='t3line"+(t.idx>=105?" good":t.idx<=95?" bad":"")+"'><b>"+c.year+" cars "+(t.idx>=105?"do better":t.idx<=95?"do worse":"are about average")+" for their age</b><span>Pass rate index "+t.idx+" (UK = 100), model years "+t.from+"–"+t.to+"</span></p>";}
    return "<div class='t3card' id='t3Rel'><div class='t3head'><h3>Model MOT record</h3><span class='muted'>This age · vs UK</span></div><div class='t3grid'><div class='t3h'></div><div class='t3h'>"+esc(A.short)+"</div><div class='t3h'>"+esc(B.short)+"</div>"+h+"</div><div class='t3two'>"+top(A)+top(B)+"</div><p class='t3note'>DVSA anonymised MOT results "+yrs((A.rel||B.rel).years)+". Repair costs are typical UK ranges, not quotes.</p></div>";
  }
  function flagsHtml(res){
    function one(c){return c.flags.map(function(f){return "<div class='t3flag "+f.lvl+"'><b>"+esc(c.short)+": "+esc(f.t)+"</b><span>"+esc(f.d||"")+"</span></div>";}).join("");}
    var h=one(res.a)+one(res.b);
    return h?"<div class='t3flags'>"+h+"</div>":"";
  }
  function checkHtml(res){
    if(!root.T3Rel) return "";
    var la=root.T3Rel.checkLinks(res.a.plate), lb=root.T3Rel.checkLinks(res.b.plate);
    if(!la.length&&!lb.length) return "<div class='t3card' id='t3Check' hidden></div>";
    function c(x,l){return "<div><b class='t3sm'>"+esc(x.short)+"</b>"+l.map(function(k){return "<a class='btn grey' href='"+esc(k.url)+"' target='_blank' rel='noopener sponsored'>"+esc(k.name)+" · "+esc(k.price)+"</a>";}).join("")+"</div>";}
    return "<div class='t3card' id='t3Check'><div class='t3head'><h3>Finance and write-off check</h3><span class='muted'>Paid · opens their site</span></div><div class='t3two'>"+c(res.a,la)+c(res.b,lb)+"</div><p class='t3note'>Our free checks can't see outstanding finance, theft or insurance write-offs. We may earn a small fee if you buy a check.</p></div>";
  }
  function zoneHtml(){
    var s=store(), Z=root.T3Rel&&root.T3Rel.ZONES; if(!Z) return "";
    return "<div class='t3two'><div><label>Clean air zone</label><select class='t3zone' data-k='zone'>"+Object.keys(Z).map(function(k){return "<option value='"+k+"'"+((s.zone||"london")===k?" selected":"")+">"+esc(Z[k].lab)+" £"+Z[k].day+"</option>";}).join("")+"</select></div><div><label>Days a month in it</label><input type='number' inputmode='numeric' class='t3in' data-k='zoneDays' value='"+(s.zoneDays||"")+"' placeholder='0'/></div></div>";
  }
  function inputsHtml(res){
    function f(c){var u=userFor(c.plate);function i(k,lab,ph){return "<label>"+lab+"</label><input type='number' inputmode='decimal' class='t3in' data-plate='"+esc(c.plate)+"' data-k='"+k+"' value='"+(u[k]||"")+"' placeholder='"+ph+"'/>";}
      return "<div><b class='t3sm'>"+esc(c.short)+"</b>"+i("price","Asking price £","9495")+i("ins","Insurance £ a year","Quote")+i("bhp","Power bhp",c.spec&&c.spec.bhpLo?String(c.spec.bhpLo):"")+i("s060","0–60 s","")+i("kg","Weight kg",c.perf.kgSrc==="off"?String(c.perf.kg):"")+"</div>";}
    return "<details class='t3card t3you'><summary>Your figures <span class='muted'>price, insurance, power</span></summary><label>Miles a year</label><input type='number' inputmode='numeric' class='t3in' data-k='miles' value='"+store().miles+"'/>"+zoneHtml()+"<div class='t3two'>"+f(res.a)+f(res.b)+"</div><p class='t3note'>Saved on this phone. A Performance mode 0–60 for your own car is used first.</p></details>";
  }
  function verdictHtml(res){
    var b=res.best.replace("!",""), wa=b==="a", wb=b==="b";
    var lab=function(side){return res.best===side+"!"?"Safer buy":res.best===side?"Better buy":"";};
    return "<div class='t3verdict'><div class='t3head'><h3>Verdict</h3><button type='button' class='t3how'>How we score</button></div>"+flagsHtml(res)+"<div class='t3scores'>"+
      "<div class='t3score"+(wa?" best":"")+"'><span class='n'>"+res.scoreA+"</span><span class='l'>"+esc(res.a.short)+"</span><span class='e'>"+(lab("a")||"Estimate · out of 100")+"</span></div>"+
      "<div class='t3score"+(wb?" best":"")+"'><span class='n'>"+res.scoreB+"</span><span class='l'>"+esc(res.b.short)+"</span><span class='e'>"+(lab("b")||"Estimate · out of 100")+"</span></div></div><p>"+esc(res.verdict)+"</p>"+
      "<p class='t3sub'>Confidence "+confB(res.conf)+" · needs a "+res.gapNeed+"-point gap to call it"+(res.missing.a.length+res.missing.b.length?" · Missing: "+esc(uniq(res.missing.a.concat(res.missing.b)).slice(0,3).map(function(x,i){return i?x:x.charAt(0).toLowerCase()+x.slice(1);}).join(", ").replace(/ No /g," no ")):"")+"</p></div>";
  }
  function yrs(y){return y&&y.length?y[0]+"–"+y[y.length-1]:"2018–2025";}
  function uniq(a){var o=[];a.forEach(function(x){if(o.indexOf(x)<0)o.push(x);});return o;}
  function credits(){return "<p class='t3credit'>MOT, recalls and pass rates: DVSA, contains public sector information licensed under the Open Government Licence v3.0. Specs: data sourced from cardata.wiki, available under CC BY 4.0. Not official advice. <button type='button' class='t3src'>Sources and credits</button></p>";}
  function creditsHtml(){
    var L=[
      ["MOT history for each car","DVSA MOT History API. Contains public sector information licensed under the Open Government Licence v3.0."],
      ["Model MOT record, rust, emissions, oil leaks, trends","DVSA anonymised MOT test results and items "+yrs((root.T3_MOTREL||{}).years)+". Contains public sector information licensed under the Open Government Licence v3.0."],
      ["UK recalls","DVSA vehicle recalls data. Open Government Licence v3.0."],
      ["Cars still on the road","Department for Transport, Vehicle licensing statistics table VEH0124. Open Government Licence v3.0."],
      ["Official mpg and CO2","Vehicle Certification Agency car fuel data. Open Government Licence v3.0."],
      ["Road tax rules","GOV.UK vehicle tax rate tables. Open Government Licence v3.0."],
      ["Clean air zones","GOV.UK, Transport for London, Birmingham City Council and Bristol City Council published rules."],
      ["Specs","Data sourced from cardata.wiki, available under CC BY 4.0."],
      root.T3_EEA?["Kerb weight and power","© European Environment Agency (EEA) / DG CLIMA, CO2 emissions from new passenger cars. CC BY 4.0."]:null,
      ["EU product alerts","European Commission Safety Gate weekly reports. CC0 1.0."],
      ["US twin notes","US National Highway Traffic Safety Administration complaints, recalls and service bulletins. US government work. Low confidence, not scored."],
      ["Euro NCAP","Star ratings and test year shown as plain text. Euro NCAP is not connected with this app."]
    ].filter(Boolean);
    return "<div class='t3handle'></div><h3>Sources and credits</h3><p class='muted'>Free open data only. Nothing here is official advice.</p>"+L.map(function(x){return "<p class='t3line'><b>"+esc(x[0])+"</b><span>"+esc(x[1])+"</span></p>";}).join("")+"<button type='button' class='btn grey t3close'>Done</button>";
  }
  function html(res){
    return "<div class='t3c'>"+verdictHtml(res)+pcHtml(res)+tableHtml(res)+relHtml(res)+perfHtml(res)+inputsHtml(res)+
      "<div class='t3card' id='t3Beyond'><div class='t3head'><h3>Beyond MOT</h3><span class='muted'>Confidence shown</span></div><div class='t3two'>"+beyondHtml(res.a)+beyondHtml(res.b)+"</div><p class='t3note'>Fault logs stay on this phone. Anonymous sharing is off.</p></div>"+checkHtml(res)+credits()+"</div>";
  }

  function howHtml(res){
    var on={};(res?res.parts:[]).forEach(function(p){on[p.id]=p.w;});
    var tw=res?res.weightTotal:100;
    function r(id,lab,txt,w){var pct=res?(on[id]?Math.round(on[id]*100/tw):0):w;return "<div class='t3w"+(res&&!on[id]?" off":"")+"'><div><b>"+lab+"</b><span>"+txt+"</span><div class='t3bar'><i style='width:"+pct+"%'></i></div></div><span class='pct'>"+(res&&!on[id]?"Off":pct+"%")+"</span></div>";}
    return "<div class='t3handle'></div><h3>How we score</h3><p class='muted'>Same rules for every car. Estimate only."+(res?" Shares shown for this pair.":"")+"</p>"+
      r("mot","MOT history","Half this car's own MOTs, 30% how this model passes first time at this age and mileage, 20% the repairs likely at its next MOT (DVSA, all tests since May 2018).",25)+
      r("beyond","Beyond MOT","Open recall (safety recalls count more), rust, oil, smoke and other notes on this car's MOTs, how many of this model are still on the road, known checks, and faults you log.",15)+
      r("run","Running cost","Fuel at your yearly miles, road tax, clean air zone charges at your days, and an insurance quote if you type both.",25)+
      r("wear","Age, miles and wear","How far through a typical life it is, and typical jobs ahead. 15% when performance counts.",20)+
      r("price","Asking price","Only when you type both prices.",10)+
      r("safety","Safety","Euro NCAP stars when both match. Ratings over 6 years old count for less.",5)+
      r("perf","Performance","Only when both cars have power or 0–60. Badged Official, Measured or You typed.",5)+
      "<p class='t3note'><b>Red and amber flags</b> show above the scores and are never averaged away. A car with a red flag (mileage going backwards, an open safety recall, marked for export or scrapped) can't be the better buy.</p>"+
      "<p class='t3note'><b>Calling a winner.</b> The gap must be over 5 points when confidence is High, 8 when Medium and 12 when Low. Otherwise it's too close to call. Missing data never counts as good.</p>"+
      "<p class='t3note'><b>Confidence.</b> High: this car's own records, or a model with 1,000+ MOTs at this age. Medium: 300–999 MOTs, the make average, or model campaigns. Low: little to go on. The MOT misses engines, gearboxes, most electrics, batteries, software, turbos, DPFs and timing chains, so these come from recalls, known checks and your logs.</p>"+
      "<p class='t3note'>Missing parts drop out and the rest scale to 100. No Which? or What Car survey data.</p>"+credits()+
      "<button type='button' class='btn grey t3close'>Done</button>";
  }
  function logHtml(plate,name){
    return "<div class='t3handle'></div><h3>Log a fault</h3><p class='muted'>"+esc(title(name))+" · "+esc(plate)+" · stays on this phone</p>"+
      "<label>What was it?</label><div class='t3chips'>"+CATS.map(function(c,i){return "<button type='button' class='t3chip"+(i===0?" on":"")+"' data-cat='"+esc(c)+"'>"+esc(c)+"</button>";}).join("")+"</div>"+
      "<div class='t3two'><div><label>Date</label><input type='date' id='t3lDate' value='"+new Date().toISOString().slice(0,10)+"'/></div><div><label>Miles</label><input type='number' inputmode='numeric' id='t3lMiles' placeholder='89200'/></div></div>"+
      "<div class='t3two'><div><label>What you paid £</label><input type='number' inputmode='decimal' id='t3lCost' placeholder='0'/></div><div><label>Status</label><div class='t3seg'><button type='button' class='on' data-fixed='0'>Still open</button><button type='button' data-fixed='1'>Fixed</button></div></div></div>"+
      "<label>Note</label><input type='text' id='t3lNote' placeholder='What happened, who fixed it'/>"+
      "<div class='t3share'><div><b>Share anonymously</b><span>Off. Needs your approval first, with a privacy note. Nothing leaves the phone.</span></div><span class='t3tog' aria-disabled='true'></span></div>"+
      "<button type='button' class='btn t3save' data-ico='save' data-plate='"+esc(plate)+"'>Save on this phone</button><button type='button' class='btn grey t3close'>Cancel</button>"+
      "<p class='t3note'>An open fault lowers this car's beyond MOT score. A fixed big job (£300 or more) raises it. Your logs are not official recall data.</p>";
  }

  /* ---------- page wiring (buy.html Compare cars) ---------- */
  var loading={};
  function loadScript(src){
    if(loading[src]) return loading[src];
    loading[src]=new Promise(function(ok){var s=document.createElement("script");s.src=src;s.onload=function(){ok(true);};s.onerror=function(){ok(false);};document.head.appendChild(s);});
    return loading[src];
  }
  function sheet(inner){
    var bg=document.getElementById("t3Sheet");
    if(!bg){bg=document.createElement("div");bg.id="t3Sheet";bg.className="t3sheetBg";document.body.appendChild(bg);
      bg.addEventListener("click",function(e){if(e.target===bg||e.target.closest(".t3close"))close();});}
    bg.innerHTML="<div class='t3sheet' role='dialog' aria-modal='true'>"+inner+"</div>";
    bg.classList.add("open"); document.documentElement.classList.add("t3lock");
    return bg;
  }
  function close(){var bg=document.getElementById("t3Sheet");if(bg){bg.classList.remove("open");bg.innerHTML="";}document.documentElement.classList.remove("t3lock");}

  var last=null;
  /* reliability tables: fetched only when Compare opens, then cached by the service worker */
  var REL_DATA=["data/mot-rel.js?v=1","data/survival-uk.js?v=1","data/safetygate-cars.js?v=1","data/nhtsa-notes.js?v=1"];
  function render(el,cars,helpers){
    if(!el) return Promise.resolve(null);
    helpers=helpers||{};
    var box=document.getElementById("t3Full");
    if(!box){box=document.createElement("div");box.id="t3Full";el.appendChild(box);}
    box.innerHTML="<p class='muted'>Working out the scores…</p>";
    var relLoad=loadScript("reliability.js?v=1").then(function(){return Promise.all(REL_DATA.map(function(f){return loadScript(f);}));});
    return Promise.all([loadScript("data/recalls-uk.js?v=1"),loadScript("data/specs-uk.js?v=1"),measured060(cars.a.plate),measured060(cars.b.plate),relLoad]).then(function(r){
      var meas={}; if(r[2]) meas[vrn(cars.a.plate)]=r[2]; if(r[3]) meas[vrn(cars.b.plate)]=r[3];
      function go(){
        var ctx={measured:meas};
        var A=prep(Object.assign({},cars.a,{user:userFor(cars.a.plate)}),ctx), B=prep(Object.assign({},cars.b,{user:userFor(cars.b.plate)}),ctx);
        var st=store();
        last=compare(A,B,{miles:st.miles,monthCost:helpers.monthCost||root.monthCost,store:{zone:st.zone||"london",zoneDays:+st.zoneDays||0}});
        box.innerHTML=html(last);
        wire(box,go);
      }
      go();
      return last;
    });
  }
  function wire(box,again){
    box.querySelectorAll(".t3in").forEach(function(i){
      i.onchange=function(){var v=parseFloat(i.value)||0;if(i.getAttribute("data-k")==="miles")setMiles(v);else if(i.getAttribute("data-k")==="zoneDays")setZone("zoneDays",v);else setUser(i.getAttribute("data-plate"),i.getAttribute("data-k"),v);
        var open=box.querySelector(".t3you")&&box.querySelector(".t3you").open;again();if(open&&box.querySelector(".t3you"))box.querySelector(".t3you").open=true;};
    });
    var how=box.querySelector(".t3how"); if(how) how.onclick=function(){sheet(howHtml(last));};
    box.querySelectorAll(".t3src").forEach(function(b){b.onclick=function(){sheet(creditsHtml());};});
    var zs=box.querySelector(".t3zone"); if(zs) zs.onchange=function(){setZone("zone",zs.value);again();if(box.querySelector(".t3you"))box.querySelector(".t3you").open=true;};
    box.querySelectorAll(".t3x").forEach(function(b){b.onclick=function(){removeLog(b.getAttribute("data-del"));again();};});
    box.querySelectorAll(".t3log").forEach(function(b){b.onclick=function(){
      var p=b.getAttribute("data-plate"), c=last&&(last.a.plate===p?last.a:last.b);
      var bg=sheet(logHtml(p,c?c.name:"")), cat=CATS[0], fixed=false;
      bg.querySelectorAll(".t3chip").forEach(function(ch){ch.onclick=function(){bg.querySelectorAll(".t3chip").forEach(function(x){x.classList.remove("on");});ch.classList.add("on");cat=ch.getAttribute("data-cat");};});
      bg.querySelectorAll(".t3seg button").forEach(function(s){s.onclick=function(){bg.querySelectorAll(".t3seg button").forEach(function(x){x.classList.remove("on");});s.classList.add("on");fixed=s.getAttribute("data-fixed")==="1";};});
      bg.querySelector(".t3save").onclick=function(){
        addLog({plate:p,name:c?c.name:"",cat:cat,date:bg.querySelector("#t3lDate").value,miles:+bg.querySelector("#t3lMiles").value||0,cost:+bg.querySelector("#t3lCost").value||0,note:bg.querySelector("#t3lNote").value.trim().slice(0,200),fixed:fixed});
        close();again();
      };
    };});
  }

  root.T3Compare={W:W,CATS:CATS,normFor:normFor,faultAreas:faultAreas,recallsFor:recallsFor,recallStatus:recallStatus,specsFor:specsFor,
    prep:prep,compare:compare,verdict:verdict,html:html,howHtml:howHtml,creditsHtml:creditsHtml,setZone:setZone,logHtml:logHtml,render:render,
    addLog:addLog,logsFor:logsFor,removeLog:removeLog,userFor:userFor,setUser:setUser,setMiles:setMiles,diyTextFor:diyTextFor,showHow:function(){sheet(howHtml(last));}};
})(typeof window!=="undefined"?window:globalThis);
