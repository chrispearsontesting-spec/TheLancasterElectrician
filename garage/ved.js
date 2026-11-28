/* UK VED for a vehicle already on the road. Rates from gov-rates.js (GOV.UK vehicle tax rate tables, from 1 Apr 2026). */
window.vedAnnual=function(car){
  var R=window.T3Rates, V=(R&&R.ved)||{std2017:200,expensive2017:440,co2_2001:[[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[99999,790]],pre2001:{small:230,large:375,cc:1549},van:360};
  var body=R&&R.bodyOf?R.bodyOf(car):"car";
  var year=R&&R.yearOf?R.yearOf(car):+(car&&car.year||0);
  var from2017=R&&R.from2017?R.from2017(car):(year>=2017);
  var co2=car&&car.co2!=null&&car.co2!==""?+car.co2:null;
  var ev=R&&R.isEv?R.isEv(car&&car.fuel):false;
  if(body==="motorcycle"){
    return {ok:false, amount:null, label:"Motorcycle band", note:"Motorcycle tax depends on engine size (£27 to £125 a year)."};
  }
  if(body==="van"&&(from2017||year>=2001)){
    return {ok:true, amount:V.van, label:"£"+V.van+" / year", note:"Light goods (van) rate from March 2001. Some Euro 4 or 5 vans from 2003–06 or 2009–10 pay £140."};
  }
  if(from2017){
    var note="Standard rate from year 2 (from April 2026), including electric cars.";
    if(ev) note+=" The extra £"+(V.expensive2017||440)+" rate for cars over £50,000 only applies if first registered on or after 1 April 2025.";
    else note+=" Extra £"+(V.expensive2017||440)+"/year for 5 years if the list price was over £40,000.";
    return {ok:true, amount:V.std2017, label:"£"+V.std2017+" / year", note:note};
  }
  if(year>=2001){
    if(co2==null) return {ok:false, amount:null, label:"CO₂ band", note:"Vehicles registered March 2001–March 2017 are taxed on CO₂: £20 to £790 a year."};
    var t=V.co2_2001,amt=t[t.length-1][1],i;
    for(i=0;i<t.length;i++) if(co2<=t[i][0]){amt=t[i][1];break;}
    return {ok:true, amount:amt, label:"£"+amt+" / year", note:"2001–March 2017 CO₂ band (rates from April 2026)."};
  }
  if(year>0){
    var cc=+(car&&(car.engine||car.cc)||0), P=V.pre2001;
    if(cc) { var a=cc<=P.cc?P.small:P.large; return {ok:true, amount:a, label:"£"+a+" / year", note:"Before March 2001: taxed on engine size."}; }
    return {ok:false, amount:null, label:"Engine-size band", note:"Before March 2001: £"+P.small+" (up to 1549cc) or £"+P.large+" a year. Add engine size."};
  }
  return {ok:false, amount:null, label:"Need year", note:"Add the plate or first registration date and we can estimate tax."};
};
