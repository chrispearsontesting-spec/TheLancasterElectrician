/* UK VED (road tax) for a vehicle already on the road, yearly 12-month rate. Rates from gov-rates.js (GOV.UK vehicle tax rate tables, from 1 Apr 2026: https://www.gov.uk/vehicle-tax-rate-tables).
   Three regimes by FIRST REGISTRATION date: before 1 Mar 2001 = engine size; 1 Mar 2001 to 31 Mar 2017 = CO2 bands A-M (cars over 225 g/km first registered before 23 Mar 2006 are band K, not L or M);
   1 Apr 2017 on = flat rate (+ expensive car supplement). car.firstUsedApprox=true means the date only has a month (day 01 was filled in).
   vedAnnual(car, now?) -> {ok, amount, label, note, short, exact, free}
   car: {fuel, co2, engine, firstUsedDate | year | plate, body|model|name}. Electric cars pay VED from 1 Apr 2025. */
window.vedAnnual=function(car,now){
  var R=window.T3Rates, V=(R&&R.ved)||{kBefore:"2006-03-23",bandsFrom:"2001-03-01",kMaxCo2:225,std2017:200,expensive2017:440,evExpensiveFrom:"2025-04-01",expensiveLimit:40000,evExpensiveLimit:50000,co2_2001:[[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[99999,790]],pre2001:{small:230,large:375,cc:1549},van:360};
  var body=R&&R.bodyOf?R.bodyOf(car):"car";
  var year=R&&R.yearOf?R.yearOf(car):+(car&&car.year||0);
  var BANDS_FROM=V.bandsFrom||"2001-03-01", K_BEFORE=V.kBefore||"2006-03-23";
  var from2017=R&&R.from2017?R.from2017(car):(year>=2017);
  var co2=car&&car.co2!=null&&car.co2!==""?+car.co2:null;
  var ev=R&&R.isEv?R.isEv(car&&car.fuel):false;
  var n=now?new Date(now):new Date(), fd=R&&R.firstDate?R.firstDate(car):"", approx=!!(car&&car.firstUsedApprox);
  if(co2===0&&!ev) co2=null; /* 0 on a petrol or diesel means "not known", not zero emission */
  if(body==="motorcycle"){
    return {ok:false, amount:null, label:"Motorcycle band", note:"Motorcycle tax depends on engine size (£27 to £125 a year).", short:"", exact:false};
  }
  if(body==="van"&&(from2017||year>=2001)){
    return {ok:true, amount:V.van, label:"£"+V.van+" / year", note:"Light goods (van) rate from March 2001. Some Euro 4 or 5 vans from 2003–06 or 2009–10 pay £140.", short:"", exact:false};
  }
  if(from2017){
    /* The extra rate is paid for 5 years, from the second tax payment (years 2 to 6). Electric: only cars first registered from 1 April 2025. */
    var lim=ev?V.evExpensiveLimit:V.expensiveLimit, extra=V.expensive2017, short="";
    var age=fd?(n-new Date(fd+"T12:00:00"))/(365.25*864e5):(year?n.getFullYear()-year:0);
    var evOk=!ev||(fd?fd>=V.evExpensiveFrom:year>=2025);
    if(evOk&&age<6) short="+£"+extra+" a year if list price was over £"+lim.toLocaleString("en-GB");
    var note="Standard rate from year 2 (from April 2026)"+(ev?", including electric cars.":".");
    if(short) note+=" Extra £"+extra+"/year for 5 years if the list price was over £"+lim.toLocaleString("en-GB")+".";
    return {ok:true, amount:V.std2017, label:"£"+V.std2017+" / year", note:note, short:short, exact:true};
  }
  /* From 1 March 2001 the date decides (year alone: 2001 is treated as banded, but is only a guess). */
  var banded=fd?fd>=BANDS_FROM:year>=2001;
  if(banded){
    /* Zero emission cars from 2001 to March 2017 now pay band A (from April 2025). */
    if(co2==null&&ev) co2=0;
    if(co2==null) return {ok:false, amount:null, label:"CO₂ band", note:"Vehicles registered March 2001–March 2017 are taxed on CO₂: £20 to £790 a year.", short:"", exact:false};
    var t=V.co2_2001,amt=t[t.length-1][1],i;
    for(i=0;i<t.length;i++) if(co2<=t[i][0]){amt=t[i][1];break;}
    var exact=!!fd||year>2001, note="2001–March 2017 CO₂ band"+(ev?", electric cars pay from April 2025":"")+" (rates from April 2026).";
    /* Over 225 g/km but first registered before 23 March 2006: band K, not L or M. */
    var kMax=V.kMaxCo2||225;
    if(co2>kMax){
      var kAmt=445; for(i=0;i<t.length;i++) if(t[i][0]===kMax) kAmt=t[i][1];
      var before=fd?fd<K_BEFORE:year<2006, unsure=fd?(approx&&fd.slice(0,7)===K_BEFORE.slice(0,7)):year===2006;
      if(unsure){ exact=false; note="First registered in 2006. Before 23 March 2006 it is band K (£"+kAmt+"), from then £"+amt+". Check the date on your V5C."; }
      else if(before){ amt=kAmt; exact=true; note="Band K: "+co2+" g/km, but first registered before 23 March 2006, so the lower band K rate applies (rates from April 2026)."; }
    }
    return {ok:true, amount:amt, label:"£"+amt+" / year", note:note, short:"", exact:exact};
  }
  if(year>0){
    if(year<=1985) return {ok:true, amount:0, label:"Free (historic)", note:"Built before 1 January 1986: free from 1 April 2026 if you apply for the historic tax class.", short:"", exact:false, free:true};
    var cc=+(car&&(car.engine||car.cc)||0), P=V.pre2001;
    if(cc) { var a=cc<=P.cc?P.small:P.large; return {ok:true, amount:a, label:"£"+a+" / year", note:"Before March 2001: taxed on engine size.", short:"", exact:true}; }
    return {ok:false, amount:null, label:"Engine-size band", note:"Before March 2001: £"+P.small+" (up to 1549cc) or £"+P.large+" a year. Add engine size.", short:"", exact:false};
  }
  return {ok:false, amount:null, label:"Need year", note:"Add the plate or first registration date and we can estimate tax.", short:"", exact:false};
};
