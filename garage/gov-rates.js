/* Official UK rates, bundled (one file, update when GOV.UK changes them). Contains public sector information licensed under the Open Government Licence v3.0.
   AFR: HMRC reviews 1 Mar, 1 Jun, 1 Sep, 1 Dec. AMAP: each tax year (6 Apr). VAT fuel scale: each 1 May. VED: each 1 Apr. Logged in /workspace/driv3/ops/tracker.md. */
(function(root){
  root.T3Rates={
    checked:"2026-11-28",
    amap:{from:"2026-04-06",to:"2027-04-05",src:"https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances",
      car:{first:0.55,after:0.25,limit:10000},motorcycle:0.24,bicycle:0.20,passenger:0.05},
    afr:{from:"2026-12-01",next:"2027-03-01",src:"https://www.gov.uk/guidance/advisory-fuel-rates",
      petrol:[[1400,0.16],[2000,0.19],[99999,0.29]],diesel:[[1600,0.16],[2000,0.18],[99999,0.25]],lpg:[[1400,0.11],[2000,0.13],[99999,0.20]],
      electricHome:0.07,electricPublic:0.15},
    scale:{from:"2026-05-01",to:"2027-04-30",src:"https://www.gov.uk/guidance/vat-road-fuel-scale-charges-from-1-may-2026-to-30-april-2027",
      /* CO2 g/km (rounded down to 5) -> VAT-inclusive charge [12 month, 3 month, 1 month]. Cars only, not vans. */
      rows:[[120,657,163,54],[125,983,246,81],[130,1051,261,86],[135,1114,278,92],[140,1182,294,98],[145,1245,311,103],[150,1314,328,109],[155,1377,344,114],[160,1445,361,119],[165,1508,377,125],[170,1576,393,130],[175,1640,409,136],[180,1708,426,142],[185,1771,442,146],[190,1839,459,152],[195,1902,475,158],[200,1971,492,163],[205,2034,509,169],[210,2102,524,174],[215,2165,541,180],[220,2233,557,185],[225,2297,574,190]]},
    ved:{from:"2026-04-01",src:"https://www.gov.uk/vehicle-tax-rate-tables",
      std2017:200,expensive2017:440,
      co2_2001:[[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[99999,790]],
      pre2001:{small:230,large:375,cc:1549},van:360}
  };
  var R=root.T3Rates;
  R.band=function(t,v){for(var i=0;i<t.length;i++) if(v<=t[i][0]) return t[i][1]; return t[t.length-1][1];};
  /* Tax-free mileage (own car or van) for business miles in one tax year. */
  R.amapClaim=function(miles){var c=R.amap.car,m=Math.max(0,+miles||0);return Math.min(m,c.limit)*c.first+Math.max(0,m-c.limit)*c.after;};
  /* Company car advisory fuel rate per mile. fuel: petrol|diesel|lpg|electric; cc engine size; pub true for public charging. */
  R.afrRate=function(fuel,cc,pub){fuel=String(fuel||"").toLowerCase();
    if(/elec/.test(fuel)&&!/hybrid/.test(fuel)) return pub?R.afr.electricPublic:R.afr.electricHome;
    var t=/diesel/.test(fuel)?R.afr.diesel:(/lpg/.test(fuel)?R.afr.lpg:R.afr.petrol); return R.band(t,+cc||1600);};
  /* VAT fuel scale charge for a car. period 12|3|1 months. */
  R.scaleCharge=function(co2,period){var r=R.scale.rows,c=Math.floor((+co2||0)/5)*5,i=period==1?3:(period==3?2:1),row=r[0];
    for(var j=0;j<r.length;j++){ if(c>=r[j][0]) row=r[j]; } if(c<=120) row=r[0]; return row[i];};
  R.fmtDate=function(s){var d=new Date(s+"T12:00:00");return d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});};
})(typeof window!=="undefined"?window:globalThis);
