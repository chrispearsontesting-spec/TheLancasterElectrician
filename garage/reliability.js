/* Trac3 reliability extras for the buying guide (T3Rel). Pure functions, all on the phone.
   Data (lazy-loaded by buy-compare.js):
   - data/mot-rel.js      DVSA anonymised MOT data 2018-2025 (OGL v3.0): pass rate, component fails, rust, smoke/emissions, oil leaks by model/fuel/age (+ mileage adjust, model-year trend)
   - data/survival-uk.js  DfT/DVLA df_VEH0124 (OGL v3.0): share of each model/year still registered vs all cars
   - data/safetygate-cars.js  EU Safety Gate weekly reports, Motor vehicles (CC0 1.0)
   - data/nhtsa-notes.js  NHTSA complaints, recalls, service bulletins for US twins (public domain). Text only, never scored.
   - data/eea-cars.js     (optional) EEA CO2 monitoring: kerb weight, power, CO2 (CC BY 4.0)
   Per car (from the MOT history we already fetch): defect text scan, mileage checks, MOT expiry.
   Hidden slots (off): DVLA VES via the Worker (needs Chris's key), HPI / carVertical link-out (affiliate ids blank). */
(function(root){
  "use strict";
  var FLAGS=root.T3_FLAGS||(root.T3_FLAGS={ves:false,checkLink:false});
  var AFF=root.T3_AFF||(root.T3_AFF={hpi:"",carvertical:""});

  function up(s){return String(s||"").toUpperCase().replace(/\s+/g," ").trim();}
  function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n));}
  var MAKEFIX={"MERCEDES":"MERCEDES-BENZ","MERCEDES BENZ":"MERCEDES-BENZ","VW":"VOLKSWAGEN","CITROËN":"CITROEN","SKODA AUTO":"SKODA"};
  function normMake(m){m=up(m);return MAKEFIX[m]||m;}
  function fuelCode(f){f=String(f||"").toLowerCase();if(/hybrid|phev/.test(f))return "H";if(/elec/.test(f))return "E";if(/diesel/.test(f))return "D";if(/petrol|gasoline/.test(f))return "P";return "O";}
  function modelKey(model){var t=up(model).split(" ");if(/^\d+$/.test(t[0])&&t[1])return t[0]+" "+t[1];return t[0]||"";}
  function pct(x,d){return x==null?"—":(Math.round(x*(d?1000:100))/(d?10:1))+"%";}
  function gbp(n){return "£"+Math.round(n).toLocaleString("en-GB");}

  /* ---------- MOT reliability tables ---------- */
  var BAND=[[6,"a"],[9,"b"],[12,"c"],[15,"d"],[20,"e"],[999,"f"]];
  var BANDTXT={a:"3–5",b:"6–8",c:"9–11",d:"12–14",e:"15–19",f:"20+"};
  function bandOf(age){if(age==null)return null;for(var i=0;i<BAND.length;i++)if(age<BAND[i][0])return BAND[i][1];return "f";}
  function mbOf(m){if(!m||m<=0)return -1;return m<30000?0:m<60000?1:m<90000?2:m<120000?3:m<150000?4:5;}
  var MBTXT=["under 30k","30–60k","60–90k","90–120k","120–150k","150k+"];
  /* Typical independent-garage cost to fix a fail in each MOT area (rough UK ranges, our estimate, not DVSA data). */
  var COST={B:[120,350],U:[150,450],S:[150,500],L:[20,150],T:[80,250],C:[150,900],E:[100,700],V:[20,250],R:[60,300]};
  var GNAME={B:"Brakes",U:"Suspension",S:"Steering",L:"Lamps and electrics",T:"Tyres and wheels",C:"Body and rust",E:"Exhaust and emissions",V:"Wipers and visibility",R:"Belts and airbags"};
  var GORDER=["B","U","S","L","T","C","E","V","R"];
  function cellObj(row){
    if(!row) return null;
    var o={n:row[0],pass:row[1]/1000,prs:row[2]/1000,miles:row[3],g:{}};
    GORDER.forEach(function(k,i){o.g[k]=row[4+i]/1000;});
    o.rust=row[13]/1000;o.rustFail=row[14]/1000;o.emis=row[15]/1000;o.oil=row[16]/1000;o.danger=row[17]/1000;
    return o;
  }
  function relKeys(make,model,fuel){
    var mk=normMake(make), md=up(model), fu=fuelCode(fuel), k=modelKey(model), first=md.split(" ")[0];
    var out=[mk+"|"+md+"|"+fu];
    if(k&&k!==md) out.push(mk+"|"+k+"|"+fu);
    if(first&&first!==k&&first!==md) out.push(mk+"|"+first+"|"+fu);
    return out;
  }
  function findModel(make,model,fuel){
    var R=root.T3_MOTREL; if(!R) return null;
    var ks=relKeys(make,model,fuel);
    for(var i=0;i<ks.length;i++) if(R.model[ks[i]]) return {key:ks[i],t:R.model[ks[i]]};
    return null;
  }
  function motRel(make,model,fuel,age,miles,perYear){
    var R=root.T3_MOTREL; if(!R||age==null) return null;
    var b=bandOf(Math.max(3,age)), mb=mbOf(miles), mk=normMake(make), fu=fuelCode(fuel);
    var uk=cellObj(R.uk[b]), ukm=mb>=0&&R.ukMiles[b]?cellObj(R.ukMiles[b][String(mb)]):null;
    var m=findModel(make,model,fuel), cell=null, level="uk", key="UK";
    if(m&&m.t[b]){cell=cellObj(m.t[b]);level="model";key=m.key;}
    if(!cell||cell.n<300){var mm=R.make[mk+"|"+fu];if(mm&&mm[b]){cell=cellObj(mm[b]);level="make";key=mk+"|"+fu;}}
    if(!cell){cell=uk;level="uk";}
    /* mileage: shift the model's figures by how the UK changes at this mileage for this age */
    var adj=function(v,ukv,ukmv){return ukm&&ukv>0?clamp(v*(ukmv/ukv),0,1):v;};
    var pass=ukm?clamp(cell.pass+(ukm.pass-uk.pass),0,1):cell.pass, ukPass=ukm?ukm.pass:uk.pass;
    /* next MOT: one year on, at this car's yearly miles */
    var nb=bandOf(Math.max(3,age+1)), nmb=mbOf((miles||0)+(perYear||0)), nCell=null;
    if(level==="model"&&m.t[nb]) nCell=cellObj(m.t[nb]); else if(level==="make"&&R.make[key][nb]) nCell=cellObj(R.make[key][nb]); else nCell=cellObj(R.uk[nb]);
    var nUk=cellObj(R.uk[nb]), nUkm=nmb>=0&&R.ukMiles[nb]?cellObj(R.ukMiles[nb][String(nmb)]):null;
    var comps=GORDER.map(function(k){
      var p=nUkm?adj(nCell.g[k],nUk.g[k],nUkm.g[k]):nCell.g[k], u=nUkm?nUkm.g[k]:nUk.g[k];
      return {g:k,name:GNAME[k],p:p,uk:u,lo:COST[k][0],hi:COST[k][1]};
    });
    var exp=0, ukExp=0; comps.forEach(function(c){var mid=(c.lo+c.hi)/2;exp+=c.p*mid;ukExp+=c.uk*mid;});
    comps.sort(function(x,y){return (y.p-y.uk*0.5)-(x.p-x.uk*0.5);});
    var curve=["a","b","c","d","e","f"].map(function(x){
      var src=level==="model"?m.t[x]:level==="make"?R.make[key][x]:R.uk[x], c=cellObj(src), u=cellObj(R.uk[x]);
      return {b:x,label:BANDTXT[x],rust:c?c.rust:null,uk:u?u.rust:null,n:c?c.n:0};
    });
    var nAll=0; if(level==="model") Object.keys(m.t).forEach(function(x){nAll+=m.t[x][0];}); else nAll=cell.n;
    /* model-year trend: index vs UK at the same age (100 = average) */
    var trend=null;
    if(level==="model"&&R.trend[key]){var T=R.trend[key];trend={years:T};}
    var midAge={a:4,b:7,c:10,d:13,e:17,f:22}[b];
    var typ=cell.miles&&midAge?Math.round(cell.miles/midAge):null;
    var conf=level==="model"?(cell.n>=1000?"High":"Medium"):level==="make"?"Medium":"Low";
    return {level:level,key:key,n:cell.n,nAll:nAll,band:BANDTXT[b],mband:mb>=0?MBTXT[mb]:"",pass:pass,ukPass:ukPass,prs:cell.prs,
      comps:comps,nextCost:exp,ukNextCost:ukExp,rust:cell.rust,ukRust:uk.rust,rustFail:cell.rustFail,ukRustFail:uk.rustFail,
      emis:cell.emis,ukEmis:uk.emis,oil:cell.oil,ukOil:uk.oil,danger:cell.danger,ukDanger:uk.danger,curve:curve,trend:trend,
      typMiles:typ,avgMiles:cell.miles,conf:conf,years:R.years,tests:R.tests};
  }
  function trendFor(rel,year){
    if(!rel||!rel.trend||!year) return null;
    var T=rel.trend.years, v=T[String(year)];
    if(v==null){for(var d=1;d<=1;d++){if(T[String(year-d)]!=null){v=T[String(year-d)];break;}if(T[String(year+d)]!=null){v=T[String(year+d)];break;}}}
    if(v==null) return null;
    var ys=Object.keys(T).map(Number).sort(), lo=ys[0], hi=ys[ys.length-1];
    return {idx:v,year:year,from:lo,to:hi};
  }

  /* ---------- this car's MOT text ---------- */
  function defects(t){return (t&&(t.defects||t.rfrAndComments||t.rfrAndComment))||[];}
  function dateOf(t){return String((t&&(t.completedDate||t.completeddate||t.testDate))||"").slice(0,10);}
  function chrono(tests){return (tests||[]).slice().filter(function(t){return dateOf(t);}).sort(function(a,b){return dateOf(a)<dateOf(b)?-1:1;});}
  var SCAN=[
    {k:"rustS",lab:"Structural rust",re:/(corro|rust)/i,and:/(sill|sub ?frame|chassis|floor|structur|jacking|load bearing|mounting|crossmember|cross member|body ?shell|inner wing|wheel arch|suspension component)/i},
    {k:"rust",lab:"Rust",re:/(corro|rust)/i},
    {k:"oil",lab:"Oil leak",re:/(oil leak|leaking oil|oil (seep|weep|mist)|leak[^.]{0,30}oil|oil[^.]{0,30}leak)/i},
    {k:"smoke",lab:"Smoke",re:/smoke/i},
    {k:"dpf",lab:"DPF",re:/(particulate|\bdpf\b)/i},
    {k:"mil",lab:"Engine warning light",re:/(malfunction indicator|engine (management |warning )?(light|lamp)|\bmil\b)/i},
    {k:"emis",lab:"Emissions",re:/(emission|lambda|catalyst|\bco content|\bhc content|nox)/i},
    {k:"turbo",lab:"Turbo",re:/turbo/i},
    {k:"timing",lab:"Timing belt/chain",re:/(timing (belt|chain)|cam ?belt)/i},
    {k:"coolant",lab:"Coolant leak",re:/((coolant|antifreeze|radiator)[^.]{0,30}leak|leak[^.]{0,30}(coolant|radiator))/i},
    {k:"gear",lab:"Gearbox / clutch",re:/(gearbox|clutch|transmission|drive ?shaft gaiter)/i}
  ];
  function isFailType(x){var ty=String(x.type||x.rfrType||"").toUpperCase();return /FAIL|MAJOR|DANGEROUS|PRS/.test(ty)||x.dangerous===true;}
  function textScan(tests){
    var T=chrono(tests), hits={}, n=T.length;
    T.forEach(function(t){
      var seen={};
      defects(t).forEach(function(x){
        var tx=String(x.text||x.comment||x.description||"");
        SCAN.forEach(function(s){
          if(!s.re.test(tx)) return;
          if(s.and&&!s.and.test(tx)) return;
          if(s.k==="rust"&&hits.rustS&&seen.rustS) return;
          var h=hits[s.k]||(hits[s.k]={k:s.k,lab:s.lab,tests:0,fails:0,first:"",last:"",lastFail:"",advBeforeFail:false,anyAdv:false});
          if(!seen[s.k]){h.tests++;seen[s.k]=1;if(!h.first)h.first=dateOf(t);h.last=dateOf(t);}
          if(isFailType(x)){h.fails++;h.lastFail=dateOf(t);if(h.anyAdv)h.advBeforeFail=true;}else h.anyAdv=true;
        });
      });
    });
    var list=Object.keys(hits).map(function(k){var h=hits[k];h.repeat=h.tests>=2;h.latest=n&&h.last===dateOf(T[n-1]);return h;});
    if(hits.rustS&&hits.rust) list=list.filter(function(h){return h.k!=="rust"||h.tests>hits.rustS.tests;});
    var pen=0;
    list.forEach(function(h){
      if(h.k==="rustS") pen+=h.fails||h.repeat?10:4;
      else if(h.k==="rust") pen+=h.fails?6:h.repeat?4:1;
      else if(h.k==="oil") pen+=h.fails?5:h.repeat?4:1;
      else if(h.k==="smoke"||h.k==="dpf"||h.k==="mil"||h.k==="emis") pen+=h.fails?6:h.repeat?3:1;
      else if(h.k==="turbo"||h.k==="timing") pen+=4;
      else if(h.k==="coolant"||h.k==="gear") pen+=h.repeat?3:1;
    });
    return {tests:n,hits:list,penalty:Math.min(24,pen)};
  }

  /* ---------- mileage / clocking checks ---------- */
  function milesOf(t){var v=parseInt(String((t&&(t.odometerValue||t.odometerReading))||"").replace(/[^0-9]/g,""),10);if(!v)return 0;return /km/i.test(String(t.odometerUnit||""))?Math.round(v*0.621371):v;}
  function readType(t){return String((t&&t.odometerResultType)||"").toUpperCase();}
  function ukMonth(d){var x=new Date(d+"T12:00:00");return isNaN(x)?d:x.toLocaleDateString("en-GB",{month:"short",year:"numeric"});}
  function clocking(tests,typPerYear){
    var T=chrono(tests), flags=[], pts=[], unread=0, maxSoFar=0, maxDate="";
    T.forEach(function(t){
      var rt=readType(t), m=milesOf(t);
      if(/UNREAD|NO_ODO|NOT ?READ/.test(rt)||(!m&&rt)){unread++;return;}
      if(!m) return;
      pts.push({d:dateOf(t),m:m});
    });
    for(var i=1;i<pts.length;i++){
      var a=pts[i-1], b=pts[i];
      if(a.m>maxSoFar){maxSoFar=a.m;maxDate=a.d;}
      if(b.m<maxSoFar-500){flags.push({lvl:"red",k:"rollback",t:"Mileage went down",d:maxSoFar.toLocaleString("en-GB")+" mi ("+ukMonth(maxDate)+") then "+b.m.toLocaleString("en-GB")+" mi ("+ukMonth(b.d)+"). Could be a typing error at the MOT, or clocking. Ask for service history that shows the miles."});break;}
    }
    for(i=1;i<pts.length;i++){
      var p=pts[i-1], q=pts[i], yrs=(new Date(q.d)-new Date(p.d))/3.15576e10, dm=q.m-p.m;
      if(yrs<=0) continue;
      var cap=Math.max(40000,3*(typPerYear||10000));
      if(dm>30000&&dm/yrs>cap){flags.push({lvl:"amber",k:"jump",t:"Very big mileage jump",d:"+"+dm.toLocaleString("en-GB")+" mi in "+(Math.round(yrs*10)/10)+" years ("+ukMonth(p.d)+" to "+ukMonth(q.d)+"). Check the earlier reading wasn't too low."});break;}
    }
    for(i=1;i<T.length;i++){
      var g=(new Date(dateOf(T[i]))-new Date(dateOf(T[i-1])))/864e5;
      if(g>760){flags.push({lvl:"amber",k:"gap",t:"No MOT for "+Math.round(g/365*10)/10+" years",d:ukMonth(dateOf(T[i-1]))+" to "+ukMonth(dateOf(T[i]))+". Ask where it was (off the road, SORN, abroad)."});break;}
    }
    if(unread) flags.push({lvl:unread>=2?"amber":"info",k:"unread",t:"Odometer not read at "+unread+" MOT"+(unread===1?"":"s"),d:"The tester couldn't read the miles. Ask why (dash fault, swapped cluster)."});
    var last=pts.length?pts[pts.length-1]:null, first=pts.length?pts[0]:null, perYear=null, ratio=null;
    if(last&&first&&pts.length>=2){var y=(new Date(last.d)-new Date(first.d))/3.15576e10;if(y>0.8)perYear=Math.round((last.m-first.m)/y);}
    var rolled=flags.some(function(f){return f.k==="rollback";}); if(rolled) perYear=null;
    if(perYear!=null&&typPerYear){ratio=perYear/typPerYear;
      if(ratio>=1.8) flags.push({lvl:"info",k:"high",t:"Heavy use",d:"About "+Math.round(perYear/1000)+"k miles a year, "+Math.round(ratio*10)/10+"× what these cars usually do."});
      else if(ratio<=0.35&&perYear<4000) flags.push({lvl:"info",k:"low",t:"Very low use",d:"About "+Math.round(perYear/100)/10+"k miles a year. Fine if true; check the history backs it up."});
    }
    var conf=pts.length>=3?"High":pts.length===2?"Medium":"Low";
    return {flags:flags,points:pts.length,perYear:perYear,ratio:ratio,unread:unread,conf:conf};
  }
  function motExpired(tests,now){
    var T=chrono(tests); if(!T.length) return null;
    var e=null; T.forEach(function(t){var x=String(t.expiryDate||t.expirydate||"").slice(0,10);if(x&&(!e||x>e))e=x;});
    if(!e) return null; return new Date(e+"T23:59:59")<(now||new Date())?e:null;
  }
  function lastDanger(tests){var T=chrono(tests);if(!T.length)return null;var t=T[T.length-1];var d=defects(t).filter(function(x){return x.dangerous===true||/DANGEROUS/i.test(String(x.type||""));});return d.length?{date:dateOf(t),n:d.length,text:String(d[0].text||"")}:null;}

  /* ---------- survival (DfT VEH0124) ---------- */
  var SURVMAKE={"MERCEDES-BENZ":"MERCEDES"};
  function survival(make,model,year){
    var S=root.T3_SURVIVAL; if(!S||!year) return null;
    var mk=normMake(make), smk=SURVMAKE[mk]||mk, md=up(model), k=modelKey(model), first=md.split(" ")[0], cands=[md,k,first];
    var strip=md.indexOf(smk.split(" ")[0])===0?md.slice(smk.split(" ")[0].length).trim():""; if(strip) cands.push(strip, strip.split(" ")[0]);
    var mm=md.match(/^([A-Z]{1,3})\s?\d/); if(mm) cands.push(mm[1]+" CLASS");
    if(/^MAZDA\d/.test(md)) cands.push(md.replace("MAZDA",""));
    for(var i=0;i<cands.length;i++){
      var r=S.model[smk+"|"+cands[i]]; if(!r) continue;
      var j=year-r[0]; if(j<0||j>=r[1].length||!r[1][j]) continue;
      var peak=r[3][j]*100;
      return {idx:r[1][j],pct:r[2][j],base:S.base[String(year)]||null,peak:peak,year:year,latest:S.latest,model:cands[i],conf:peak>=2000?"Medium":"Low"};
    }
    return null;
  }

  /* ---------- recalls: severity ---------- */
  var HIGH=/(fire|burn|airbag|air bag|brak|steer|seat ?belt|wheel[^.]{0,20}(detach|loose|come off|separat)|suspension[^.]{0,20}(fail|fract|break)|loss of control|crash|fuel (leak|leakage)|stall|loss of (drive|power|propulsion)|road wheel|tow ?bar|bonnet[^.]{0,20}open)/i;
  var MED=/(engine|gear|transmission|electric|battery|axle|drive ?shaft|clutch|cool|turbo|injector|software|lamp|light|wiper)/i;
  function severity(r){var t=(r.group||"")+" "+(r.concern||"");return HIGH.test(t)?3:MED.test(t)?2:1;}
  function recallWeight(list){var w=0,hi=0;(list||[]).forEach(function(r){var s=severity(r);r.sev=s;w+=s;if(s===3)hi++;});return {w:w,high:hi};}

  /* ---------- EU Safety Gate (CC0) ---------- */
  function safetyGate(make,model,year){
    var G=root.T3_SAFETYGATE; if(!G||!year) return [];
    var mk=normMake(make).replace("MERCEDES-BENZ","MERCEDES"), k=modelKey(model), out=[];
    G.forEach(function(r){
      var b=up(r[0]).replace("MERCEDES-BENZ","MERCEDES").replace("VW","VOLKSWAGEN");
      var nm=" "+up(r[1]).replace(/[^A-Z0-9 ]/g," ")+" ";
      if(b){if(b!==mk&&b.indexOf(mk)!==0) return;}
      else if(nm.indexOf(" "+mk.split(/[ -]/)[0]+" ")<0) return;
      if(nm.indexOf(" "+k+" ")<0) return;
      if(r[2]&&(year<r[2]-1||year>(r[3]||r[2])+1)) return;
      if(!r[2]) return;
      out.push({risk:r[4],danger:r[5],year:r[6],case:r[7],serious:r[8]==="S"});
    });
    return out;
  }

  /* ---------- NHTSA US twin notes (Low confidence, not scored) ---------- */
  function nhtsa(make,model,year,fuel){
    var N=root.T3_NHTSA; if(!N||!year) return null;
    var mk=normMake(make), md=up(model), k=modelKey(model), first=md.split(" ")[0], fu=fuelCode(fuel);
    for(var i=0;i<N.models.length;i++){
      var e=N.models[i]; if(e.mk!==mk) continue;
      if(e.keys.indexOf(md)<0&&e.keys.indexOf(k)<0&&e.keys.indexOf(first)<0) continue;
      if(fu!=="O"&&e.fu.indexOf(fu)<0) return null;
      var y=e.y[String(year)]; if(!y||!(y.c||y.r)) return null;
      return {us:e.us,why:e.why,year:year,complaints:y.c,cTop:y.cTop,recalls:y.r,rTop:y.rTop,tsbs:y.t,warranty:y.w,tTop:y.tTop};
    }
    return null;
  }
  function nhtsaText(n){
    if(!n) return "";
    var bits=[];
    bits.push(n.complaints+" owner complaint"+(n.complaints===1?"":"s")+(n.cTop&&n.cTop.length?" (most: "+n.cTop.map(function(x){return x[0].toLowerCase()+" "+x[1];}).join(", ")+")":""));
    bits.push(n.recalls+" recall"+(n.recalls===1?"":"s"));
    if(n.tsbs) bits.push(n.tsbs+" service bulletin"+(n.tsbs===1?"":"s")+(n.warranty?", "+n.warranty+" warranty extension"+(n.warranty===1?"":"s"):""));
    return n.year+" "+n.us+": "+bits.join(" · ")+".";
  }

  /* ---------- clean air zones (rules from GOV.UK, TfL, Bristol and Birmingham councils) ---------- */
  var ZONES={london:{lab:"London ULEZ",day:12.5},birmingham:{lab:"Birmingham CAZ",day:8},bristol:{lab:"Bristol CAZ",day:9}};
  function caz(fuelKey,firstUsed,year,euro){
    var f=String(fuelKey||"").toLowerCase(), d=String(firstUsed||"").slice(0,10)||(year?year+"-06-01":"");
    var e=parseInt(String(euro||"").replace(/[^0-9]/g,""),10);
    if(/elec/.test(f)&&!/hybrid/.test(f)) return {ok:true,lab:"Meets ULEZ and CAZ",conf:"High",why:"Electric"};
    var diesel=/diesel/.test(f);
    if(e) return e>=(diesel?6:4)?{ok:true,lab:"Meets ULEZ and CAZ",conf:"High",why:"Euro "+e}:{ok:false,lab:"Charged in ULEZ and CAZ D",conf:"High",why:"Euro "+e};
    if(!d) return {ok:null,lab:"Clean air zones not checked",conf:"Low",why:"No first-use date"};
    if(diesel){
      if(d>="2015-09-01") return {ok:true,lab:"Likely meets ULEZ",conf:"Medium",why:"Diesel from Sept 2015 (Euro 6)"};
      if(d>="2014-01-01") return {ok:null,lab:"May be charged in ULEZ",conf:"Low",why:"Some 2014–15 diesels are Euro 6. Check the V5C"};
      return {ok:false,lab:"Charged in ULEZ and CAZ D",conf:"Medium",why:"Diesel before Euro 6 (2015)"};
    }
    if(d>="2006-01-01") return {ok:true,lab:"Likely meets ULEZ",conf:"Medium",why:"Petrol from 2006 (Euro 4)"};
    if(d>="2001-01-01") return {ok:null,lab:"May be charged in ULEZ",conf:"Low",why:"Many 2001–05 petrols are Euro 4. Check the V5C"};
    return {ok:false,lab:"Charged in ULEZ and CAZ D",conf:"Medium",why:"Petrol before 2001"};
  }

  /* ---------- tax band from official mpg (NEDC, 2001-Mar 2017 cars) ---------- */
  function co2FromMpg(mpg,fuelKey,scheme){
    if(!mpg||mpg<10||String(scheme||"").toUpperCase()!=="NEDC") return null;
    var l=282.480936/mpg; return Math.round(l*(/diesel/.test(String(fuelKey))?26.5:23.2));
  }

  /* ---------- EEA kerb weight / power (CC BY 4.0), when the table is present ---------- */
  function eea(make,model,year,fuel,cc){
    var E=root.T3_EEA; if(!E||!year) return null;
    var mk=normMake(make), fu=fuelCode(fuel), ks=[up(model),modelKey(model),up(model).split(" ")[0]], best=null;
    ks.forEach(function(k){(E.rows[mk+"|"+k]||[]).forEach(function(r){
      if(Math.abs(r[0]-year)>1) return; if(fu!=="O"&&r[1]&&r[1]!==fu) return; if(cc&&r[2]&&Math.abs(r[2]-cc)>80) return;
      if(!best||r[6]>best[6]) best=r;});});
    return best?{kg:best[3],kw:best[4],co2:best[5],n:best[6]}:null;
  }

  /* ---------- hidden slots ---------- */
  function fetchVes(plate){
    if(!FLAGS.ves||!root.T3_WORKER) return Promise.resolve(null);
    return fetch(root.T3_WORKER.replace(/\/$/,"")+"/ves?plate="+encodeURIComponent(String(plate||"").replace(/\s+/g,""))).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});
  }
  function checkLinks(plate){
    if(!FLAGS.checkLink) return [];
    var p=encodeURIComponent(String(plate||"").replace(/\s+/g,"").toUpperCase()), out=[];
    if(AFF.hpi) out.push({name:"HPI Check",price:"from £19.99",url:"https://www.hpicheck.com/?vrm="+p+"&"+AFF.hpi});
    if(AFF.carvertical) out.push({name:"carVertical",price:"from £39.99",url:"https://www.carvertical.com/gb/landing/v3?a="+encodeURIComponent(AFF.carvertical)+"&vrm="+p});
    return out;
  }

  root.T3Rel={motRel:motRel,trendFor:trendFor,textScan:textScan,clocking:clocking,motExpired:motExpired,lastDanger:lastDanger,survival:survival,
    severity:severity,recallWeight:recallWeight,safetyGate:safetyGate,nhtsa:nhtsa,nhtsaText:nhtsaText,caz:caz,ZONES:ZONES,co2FromMpg:co2FromMpg,eea:eea,
    fetchVes:fetchVes,checkLinks:checkLinks,GNAME:GNAME,COST:COST,BANDTXT:BANDTXT,pct:pct,gbp:gbp,milesOf:milesOf,chrono:chrono,FLAGS:FLAGS,AFF:AFF};
})(typeof window!=="undefined"?window:globalThis);
