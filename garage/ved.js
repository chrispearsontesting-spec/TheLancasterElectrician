/* UK VED (road tax) for a vehicle already on the road, yearly 12-month rate. Rates are in gov-rates.js (GOV.UK, from 1 Apr 2026):
   https://www.gov.uk/vehicle-tax-rate-tables  (cars from Apr 2017, cars Mar 2001-Mar 2017, before Mar 2001, motorhomes, other rates)
   https://www.gov.uk/historic-vehicles/vehicles-exempt-from-vehicle-tax
   vedAnnual(car, now?) -> {ok, amount, alt, altWhen, headline, band, why, extra, label, note, short, exact, free, check, needs, askPrice, kind}
     kind: "exact" (sure), "about" (best estimate), "either" (amount or alt), "free", "check" (do not guess: see GOV.UK), "needs" (a detail is missing)
   car: {fuel, co2, engine, firstUsedDate (+firstUsedApprox when only the month is known) | year | plate, body, typeApproval, wheelplan, revenueWeight,
         euro, rde, listPrice, exempt, taxStatus}
   Regimes by FIRST REGISTRATION: before 1 Mar 2001 engine size; 1 Mar 2001 to 31 Mar 2017 CO2 bands A-M (over 225 g/km registered before 23 Mar 2006 = band K);
   1 Apr 2017 on: first payment by CO2, then a flat rate (+ extra for list price over 40k petrol/diesel/hybrid, 50k electric, years 2 to 6).
   Vans (N1) £360 (£140 Euro 4 2003-06, Euro 5 2009-10); motorcycles by cc; historic: built before 1 Jan (this tax year - 40); disabled exemption is marked by the owner.
   Anything not certain says "about" or "check on GOV.UK", never a confident wrong figure. */
window.vedAnnual=function(car,now){
  car=car||{};
  var R=window.T3Rates||{}, V=R.ved;
  function gbp(x){ return "£"+Number(x).toLocaleString("en-GB"); }
  function pick(t,v){ for(var i=0;i<t.length;i++) if(v<=t[i][0]) return t[i]; return t[t.length-1]; }
  function out(o){
    var r={ok:true,amount:null,alt:null,altWhen:"",headline:"",band:"",why:"",extra:"",label:"",note:"",short:"",exact:true,free:false,check:false,needs:"",askPrice:false,extraLine:"",extraUntil:"",kind:"exact"};
    for(var k in o) r[k]=o[k];
    if(r.ok){
      r.kind=r.free?"free":(r.alt!=null?"either":(r.exact?"exact":"about"));
      if(r.free) r.headline=r.exact?"Free":"Probably free";
      else if(r.alt!=null) r.headline=gbp(r.amount)+" a year, or "+gbp(r.alt)+" if "+r.altWhen;
      else r.headline=(r.exact?"":"about ")+gbp(r.amount)+" a year";
      if(!r.label) r.label=r.free?"Free":gbp(r.amount)+" / year";
    }else{
      r.kind=r.check?"check":"needs";
      if(r.check){ r.label=r.label||"Check on GOV.UK"; r.headline="Check on GOV.UK"; }
      else r.headline=r.needs==="co2"?"Add CO₂ in Edit":r.needs==="cc"?"Add engine size in Edit":"Add the plate in Edit";
    }
    if(!r.note) r.note=r.why;
    return r;
  }
  function check(why){ return out({ok:false,check:true,why:why,exact:false}); }
  if(!V) return check("Rates are not loaded.");
  var n=now?new Date(now):new Date(), YR=365.25*864e5;
  var fd=R.firstDate?R.firstDate(car):String(car.firstUsedDate||car.regDate||"").slice(0,10), approx=!!car.firstUsedApprox;
  var year=R.yearOf?R.yearOf(car):+(car.year||0);
  var fuel=String(car.fuel||"").toLowerCase();
  var ev=R.isEv?R.isEv(car.fuel):(/elec/.test(fuel)&&!/hybrid|phev/.test(fuel));
  var zero=ev||/fuel cell|hydrogen/.test(fuel);
  var cc=+(car.engine||car.cc)||0;
  var co2=car.co2!=null&&car.co2!==""&&!isNaN(+car.co2)?+car.co2:null;
  if(co2===0&&!zero) co2=null; /* 0 on a petrol or diesel means "not known" */
  var euro=parseInt(String(car.euro||"").replace(/[^0-9]/g,"").slice(0,1),10)||0;
  var ta=String(car.typeApproval||"").toUpperCase().replace(/\s/g,""), wp=String(car.wheelplan||"").toUpperCase(), rw=+car.revenueWeight||0;
  var nameTxt=[car.model,car.name,car.nick].join(" ").toLowerCase();
  var body=car.body||(R.bodyOf?R.bodyOf(car):"car");
  var BANDS_FROM=V.bandsFrom||"2001-03-01", K_BEFORE=V.kBefore||"2006-03-23", POST17="2017-04-01";
  /* A date only tells us the month when approx. A year on its own is a guess near each cut-off year. */
  var EDGE={2000:1,2001:1,2005:1,2006:1,2016:1,2017:1,2024:1,2025:1};
  var yearGuess=!fd&&!!year&&!!EDGE[year];
  /* ---- 1. exempt ---- */
  if(car.exempt===true||car.exempt==="1"||car.exempt==="disabled") return out({amount:0,free:true,band:"Exempt",why:"You marked this vehicle as exempt (for example the disabled exemption). Keep the exemption current with DVLA.",exact:true});
  if(/exempt/i.test(String(car.taxStatus||""))) return out({amount:0,free:true,band:"Exempt",why:"DVLA shows this vehicle as exempt from vehicle tax.",exact:true});
  /* ---- 2. historic: built before 1 January (tax year start year - 40) ---- */
  var ty=n.getMonth()>=3?n.getFullYear():n.getFullYear()-1, cut=ty-(V.historicYears||40);
  if(year&&year<cut) return out({amount:0,free:true,band:"Historic",why:"Built before 1 January "+cut+". You can apply to DVLA to stop paying (not for work or hire). You must still tax it at £0.",exact:true});
  if(year&&year===cut&&fd&&fd<cut+"-01-08") return out({amount:0,free:true,band:"Historic",why:"First registered before 8 January "+cut+". If it was built before 1 January "+cut+" you can apply to stop paying.",exact:false});
  /* ---- 3. what kind of vehicle ---- */
  var moto=body==="motorcycle"||/^L/.test(ta)||/^2 ?WHEEL|MOTORCYCLE/.test(wp);
  if(/^L(2|5|6|7)/.test(ta)||/^(3|4) ?WHEEL|TRICYCLE|QUAD/.test(wp)) return check("Tricycles and quads depend on their weight.");
  if(moto){
    if(zero) return out({amount:V.motoZero||27,band:"Electric motorcycle",why:"Zero emission motorcycles pay the lowest rate.",exact:true});
    if(!cc) return out({ok:false,needs:"cc",label:"Engine-size band",why:"Motorcycle tax depends on engine size.",exact:false});
    var mb=pick(V.moto,cc);
    return out({amount:mb[1],band:cc+"cc motorcycle",why:"Motorcycle tax is by engine size: £"+V.moto.map(function(x){return x[1];}).join(", £")+" a year.",exact:true});
  }
  if(rw>3500||/^(N2|N3|M2|M3)/.test(ta)||/motorhome|motor home|motor caravan|campervan|camper van/.test(nameTxt)||/steam/.test(fuel))
    return check("Heavy vehicles, motorhomes and steam vehicles are taxed by weight or type. The GOV.UK rate tables have them.");
  var van=ta==="N1"||(!ta&&body==="van");
  var vanSure=ta==="N1";
  /* ---- 4. regime by first registration ---- */
  var oldRegime=fd?fd<BANDS_FROM:(year?year<2001:null);   /* engine size */
  var postRegime=fd?fd>=POST17:(year?year>=2017:null);
  if(oldRegime===null) return out({ok:false,needs:"year",label:"Need year",why:"Add the plate or first registration date and we can work out the tax.",exact:false});
  /* year-only edge years: use the likely regime but say "about" */
  var edge=yearGuess;
  /* ---- 5. light goods vehicle (van, N1) ---- */
  if(van){
    if(oldRegime){
      if(zero) return check("Electric vehicles registered before March 2001 are not in the rate tables.");
      if(!cc) return out({ok:false,needs:"cc",label:"Engine-size band",why:"Vans registered before 1 March 2001 are taxed on engine size.",exact:false});
      var pa=cc<=V.pre2001.cc?V.pre2001.small:V.pre2001.large;
      return out({amount:pa,band:cc<=V.pre2001.cc?"Up to "+V.pre2001.cc+"cc":"Over "+V.pre2001.cc+"cc",why:"Registered before 1 March 2001: taxed on engine size.",exact:vanSure&&!edge});
    }
    var e4=fd?(fd>="2003-03-01"&&fd<="2006-12-31"):(year>=2004&&year<=2006?true:(year===2003?null:false));
    var e5=fd?(fd>="2009-01-01"&&fd<="2010-12-31"):(year>=2009&&year<=2010);
    var reduced=(e4!==false&&euro===4)||(e5&&euro===5), maybe=(e4!==false&&!euro)||(e5&&!euro);
    var vexact=vanSure&&!edge&&!(e4===null);
    if(reduced) return out({amount:V.vanEuro,band:"Euro "+euro+" light goods",why:"Euro "+euro+" van registered "+(euro===4?"1 March 2003 to 31 December 2006":"1 January 2009 to 31 December 2010")+": reduced rate.",exact:vexact});
    if(maybe) return out({amount:V.van,alt:V.vanEuro,altWhen:"it meets Euro "+(e4!==false?"4":"5"),band:"Light goods",why:"Vans from "+(e4!==false?"2003 to 2006 (Euro 4)":"2009 to 2010 (Euro 5)")+" can pay the lower rate. Check the V5C.",exact:false});
    return out({amount:V.van,band:"Light goods",why:"Light goods vehicle registered from 1 March 2001"+(vanSure?"":". Treated as a van from its name, check the V5C")+".",exact:vexact});
  }
  /* ---- 6. cars ---- */
  if(oldRegime){
    if(zero) return check("Electric cars registered before March 2001 are not in the rate tables.");
    if(!cc) return out({ok:false,needs:"cc",label:"Engine-size band",why:"Cars registered before 1 March 2001 are taxed on engine size.",exact:false});
    var pre=cc<=V.pre2001.cc?V.pre2001.small:V.pre2001.large;
    return out({amount:pre,band:cc<=V.pre2001.cc?"Up to "+V.pre2001.cc+"cc":"Over "+V.pre2001.cc+"cc",why:"Registered before 1 March 2001: taxed on engine size.",exact:!edge});
  }
  if(!postRegime){
    /* 1 March 2001 to 31 March 2017: CO2 bands */
    if(co2==null&&zero) co2=0;
    if(co2==null) return out({ok:false,needs:"co2",label:"CO₂ band",why:"Cars registered March 2001 to March 2017 are taxed on CO₂ (£20 to £790). Add the CO₂ figure.",exact:false});
    var B=V.co2Bands||[], bi=0; for(;bi<B.length-1;bi++) if(co2<=B[bi][1]) break;
    var band=B[bi]||["",0,0], amt=band[2], letter=band[0], exact=!edge, why;
    var kMax=V.kMaxCo2||225;
    if(co2>kMax){
      var kb=null; for(var q=0;q<B.length;q++) if(B[q][1]===kMax) kb=B[q];
      var pre06=fd?fd<K_BEFORE:(year?year<2006:null);
      var unsure=fd?(approx&&fd.slice(0,7)===K_BEFORE.slice(0,7)):(year===2006||year===2005);
      if(kb&&unsure){ exact=false; why="Over "+kMax+" g/km: band K ("+gbp(kb[2])+") if first registered before 23 March 2006, otherwise band "+letter+" ("+gbp(amt)+"). Check the date on your V5C."; }
      else if(kb&&pre06){ amt=kb[2]; letter="K"; why="Band K: "+co2+" g/km, but first registered before 23 March 2006, so the lower band K rate applies."; }
    }
    if(!why) why=(zero?"Electric cars pay band A from April 2025.":"Band "+letter+" for "+co2+" g/km (cars registered March 2001 to March 2017)."+(/hybrid|phev|gas|lpg|bi-fuel|ethanol|bio/.test(fuel)?" Hybrid and alternative-fuel cars pay the same as petrol.":""));
    return out({amount:amt,band:"Band "+letter,why:why,exact:exact});
  }
  /* 1 April 2017 on: standard rate from the second payment */
  var std=V.std2017, ext=V.expensive2017, lim=zero?V.evExpensiveLimit:V.expensiveLimit;
  var amin,amax;
  if(fd){ var t=new Date(fd+"T12:00:00").getTime(); amax=(n-t)/YR; amin=approx?(n-(t+31*864e5))/YR:amax; }
  else { amax=(n-new Date(year+"-01-01T12:00:00").getTime())/YR; amin=(n-new Date((year+1)+"-01-01T12:00:00").getTime())/YR; }
  var firstYear=amax<1, firstMaybe=amin<1&&amax>=1;
  var smin=Math.max(amin,1), smax=Math.max(amax,1);          /* the next payment is year 2 at the earliest */
  var zeroOk=!zero?true:(fd?fd>=V.evExpensiveFrom:(year>=2026?true:(year===2025?null:false)));
  var win=zeroOk!==false&&smin<6;   /* could the extra rate apply */
  var sure=zeroOk===true&&smin>=1&&smax<6&&!edge&&!firstMaybe;
  var lp=+car.listPrice||0, firstTxt="", fy=null;
  if(firstYear||firstMaybe){
    var fr=co2==null?null:pick(V.firstYear,co2), diesel=R.fuelKey&&R.fuelKey(car.fuel)==="diesel";
    if(fr){ var rde2=/2/.test(String(car.rde||"")); fy=(diesel&&!rde2&&car.rde)?fr[2]:fr[1];
      firstTxt="First 12 months by CO₂: "+gbp(fy)+(diesel&&!car.rde?" (more if the diesel is not RDE2)":"")+". "; }
    else firstTxt="The first 12 months are taxed by CO₂. ";
  }
  var alt=/hybrid|phev|gas|lpg|bi-fuel|ethanol|bio/.test(fuel);
  var common=(zero?"Electric cars pay the standard rate from April 2025. ":(alt?"Hybrid and alternative-fuel cars pay the same as petrol. ":""));
  var res;
  if(!win||(lp>0&&lp<=lim)) res=out({amount:std,band:"Standard rate",why:firstTxt+common+"Standard rate from year 2.",exact:!edge&&!firstMaybe&&zeroOk!==null});
  else if(lp>lim) res=out({amount:std+ext,band:"Standard + extra",why:firstTxt+"List price over "+gbp(lim)+": extra "+gbp(ext)+" a year for years 2 to 6.",exact:sure});
  else res=out({amount:std,alt:std+ext,altWhen:"it cost over "+gbp(lim)+" new",band:"Standard rate",why:firstTxt+common+"The extra "+gbp(ext)+" a year (years 2 to 6) only applies if the new list price was over "+gbp(lim)+". Add the price in Edit.",exact:false,askPrice:true,short:"+"+gbp(ext)+" a year if list price was over "+gbp(lim)});
  /* Years 2 to 6, list price unknown: one short line with the month year 6 ends. Needs the first registration date. */
  if(res.askPrice&&fd&&!firstYear&&!firstMaybe&&amax<6){
    var MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    res.extraUntil=MN[+fd.slice(5,7)-1]+" "+(+fd.slice(0,4)+6);
    res.extraLine="If it cost over "+gbp(lim)+" new, tax is "+gbp(std+ext)+" a year until "+res.extraUntil+".";
  }
  if(firstYear||firstMaybe) res.extra=firstYear?"First-year rate applies now. Standard rate after 12 months.":"Close to 12 months old: the first-year rate may still apply.";
  return res;
};
/* The years 2 to 6 warning line for a car, or "" when it does not apply. Used by the Check tax sheet and the buying guide. */
window.vedExtraLine=function(car,now){ var v=window.vedAnnual(car,now); return v&&v.extraLine||""; };
