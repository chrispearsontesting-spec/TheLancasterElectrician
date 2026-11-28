/* UK VED for a car already on the road. Rates from gov-rates.js (GOV.UK vehicle tax rate tables, from 1 Apr 2026). */
window.vedAnnual=function(car){
  var V=(window.T3Rates&&T3Rates.ved)||{std2017:200,expensive2017:440,co2_2001:[[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[99999,790]],pre2001:{small:230,large:375,cc:1549}};
  var year=+(car&&car.year||0);
  var co2=car&&car.co2!=null?+car.co2:null;
  if(!year && car && car.plate && window.plateYear) year=window.plateYear(car.plate)||0;
  if(year>=2017){
    return {ok:true, amount:V.std2017, label:"£"+V.std2017+" / year", note:"Standard rate from year 2 (from April 2026). Extra £"+V.expensive2017+"/year for 5 years if the list price was over £40k (£50k for EVs)."};
  }
  if(year>=2001){
    if(co2==null) return {ok:false, amount:null, label:"CO₂ band", note:"Cars registered 2001–2017 are taxed on CO₂: £20 to £790 a year. Typical family cars are about £200–£325."};
    var t=V.co2_2001,amt=t[t.length-1][1],i;
    for(i=0;i<t.length;i++) if(co2<=t[i][0]){amt=t[i][1];break;}
    return {ok:true, amount:amt, label:"£"+amt+" / year", note:"2001–2017 CO₂ band (rates from April 2026)."};
  }
  if(year>0){
    var cc=+(car&&(car.engine||car.cc)||0), P=V.pre2001;
    if(cc) { var a=cc<=P.cc?P.small:P.large; return {ok:true, amount:a, label:"£"+a+" / year", note:"Before March 2001: taxed on engine size."}; }
    return {ok:false, amount:null, label:"Engine-size band", note:"Before March 2001: £"+P.small+" (up to 1549cc) or £"+P.large+" a year."};
  }
  return {ok:false, amount:null, label:"Need year", note:"Add the plate or year and we can estimate tax."};
};
