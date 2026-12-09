/* Official UK rates, bundled (one file, update when GOV.UK changes them). Contains public sector information licensed under the Open Government Licence v3.0.
   AFR: HMRC reviews 1 Mar, 1 Jun, 1 Sep, 1 Dec. AMAP: each tax year (6 Apr). VAT fuel scale: each 1 May. VED: each 1 Apr. Logged in /workspace/driv3/ops/tracker.md. */
(function(root){
  root.T3Rates={
    checked:"2026-12-09",
    amap:{from:"2026-04-06",to:"2027-04-05",src:"https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances",
      car:{first:0.55,after:0.25,limit:10000},motorcycle:0.24,bicycle:0.20,passenger:0.05},
    afr:{from:"2026-12-01",next:"2027-03-01",src:"https://www.gov.uk/guidance/advisory-fuel-rates",
      petrol:[[1400,0.16],[2000,0.19],[99999,0.29]],diesel:[[1600,0.16],[2000,0.18],[99999,0.25]],lpg:[[1400,0.11],[2000,0.13],[99999,0.20]],
      electricHome:0.07,electricPublic:0.15},
    scale:{from:"2026-05-01",to:"2027-04-30",src:"https://www.gov.uk/guidance/vat-road-fuel-scale-charges-from-1-may-2026-to-30-april-2027",
      rows:[[120,657,163,54],[125,983,246,81],[130,1051,261,86],[135,1114,278,92],[140,1182,294,98],[145,1245,311,103],[150,1314,328,109],[155,1377,344,114],[160,1445,361,119],[165,1508,377,125],[170,1576,393,130],[175,1640,409,136],[180,1708,426,142],[185,1771,442,146],[190,1839,459,152],[195,1902,475,158],[200,1971,492,163],[205,2034,509,169],[210,2102,524,174],[215,2165,541,180],[220,2233,557,185],[225,2297,574,190]]},
    ved:{from:"2026-04-01",src:"https://www.gov.uk/vehicle-tax-rate-tables",
      srcBands:"https://www.gov.uk/vehicle-tax-rate-tables/rates-for-cars-registered-on-or-after-1-march-2001",
      srcPre2001:"https://www.gov.uk/vehicle-tax-rate-tables/rates-for-cars-and-light-goods-vehicles-registered-before-1-march-2001",
      bandsFrom:"2001-03-01",kBefore:"2006-03-23",kMaxCo2:225,
      srcOther:"https://www.gov.uk/vehicle-tax-rate-tables/other-vehicle-tax-rates",srcPost2017:"https://www.gov.uk/vehicle-tax-rate-tables",
      srcHistoric:"https://www.gov.uk/historic-vehicles/vehicles-exempt-from-vehicle-tax",
      /* band letter, upper CO2 (g/km), 12-month rate. K covers 201-225 and, for cars registered before 23 Mar 2006, anything over 225. */
      co2Bands:[["A",100,20],["B",110,20],["C",120,35],["D",130,170],["E",140,200],["F",150,225],["G",165,275],["H",175,325],["I",185,360],["J",200,410],["K",225,445],["L",255,760],["M",99999,790]],
      /* First tax payment on cars registered from 1 Apr 2017 (covers 12 months): [upper CO2, rate]. Petrol, alternative fuel, zero emission and diesel that meets RDE2 / all other diesel. */
      firstYear:[[0,10,10],[50,115,135],[75,135,280],[90,280,365],[100,365,405],[110,405,455],[130,455,560],[150,560,1410],[170,1410,2270],[190,2270,3420],[225,3420,4850],[255,4850,5690],[99999,5690,5690]],
      moto:[[150,27],[400,59],[600,90],[99999,125]],motoZero:27,hgv:177,historicYears:40,
      std2017:200,expensive2017:440,evFirst:10,evExpensiveFrom:"2025-04-01",expensiveLimit:40000,evExpensiveLimit:50000,
      co2_2001:[[110,20],[120,35],[130,170],[140,200],[150,225],[165,275],[175,325],[185,360],[200,410],[225,445],[255,760],[99999,790]],
      pre2001:{small:230,large:375,cc:1549},van:360,vanEuro:140}
  };
  var R=root.T3Rates;
  var VAN=/\b(transit|vivaro|sprinter|crafter|movano|trafic|boxer|ducato|relay|jumper|master|daily|vito|citan|proace|nv200|nv300|nv400|e-nv200|hilux|navara|l200|amarok|d-max|\branger\b|transporter|hiace|crafter|e-transit|id\.?\s*buzz cargo|townstar|kangoo van|combo cargo|doblo cargo|partner van|berlingo van|caddy van|caddy cargo)\b/;
  var BIKE=/\b(motorcycle|motorbike|\bbike\b|scooter|moped)\b/;
  R.band=function(t,v){for(var i=0;i<t.length;i++) if(v<=t[i][0]) return t[i][1]; return t[t.length-1][1];};
  R.fmtDate=function(s){var d=new Date(s+"T12:00:00");return d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});};
  R.fmtPlate=function(p){p=String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"");return p.length>=7?p.slice(0,4)+" "+p.slice(4):p;};
  R.plateYear=function(p){
    var k=String(p||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
    if(/^[A-Z]{2}\d{2}[A-Z]{3}$/.test(k)){ var n=parseInt(k.slice(2,4),10); if(n>=1&&n<=49)return 2000+n; if(n>=50&&n<=99)return 2000+(n-50); }
    return null;
  };
  R.fuelKey=function(f){f=String(f||"").toLowerCase();
    if(/elec/.test(f)&&!/hybrid|phev/.test(f)) return "electric";
    if(/diesel/.test(f)) return "diesel";
    if(/lpg/.test(f)) return "lpg";
    if(/hybrid|phev/.test(f)) return /diesel/.test(f)?"diesel":"petrol";
    if(/petrol|gasoline/.test(f)) return "petrol";
    return "";
  };
  R.isEv=function(f){f=String(f||"").toLowerCase();return /elec/.test(f)&&!/hybrid|phev/.test(f);};
  R.firstDate=function(c){return String((c&&(c.firstUsedDate||c.regDate||c.firstUsed))||"").slice(0,10);};
  R.yearOf=function(c){
    var d=R.firstDate(c); if(d) return +d.slice(0,4);
    if(c&&c.year) return +c.year;
    return (c&&c.plate&&(R.plateYear(c.plate)||(root.plateYear&&root.plateYear(c.plate))))||0;
  };
  R.from2017=function(c){ var d=R.firstDate(c); return d?d>="2017-04-01":R.yearOf(c)>=2017; };
  R.bodyOf=function(c){
    if(c&&c.body) return c.body;
    var h=String((c&&(c.model||""))+" "+(c&&(c.name||c.nick||""))+" "+(c&&(c.make||""))).toLowerCase();
    if(BIKE.test(h)) return "motorcycle";
    if(VAN.test(h)) return "van";
    return "car";
  };
  /* Tax-free mileage for one tax year. body: car|van|motorcycle|bicycle */
  R.amapClaim=function(miles,body){
    var m=Math.max(0,+miles||0);
    if(body==="motorcycle") return m*R.amap.motorcycle;
    if(body==="bicycle") return m*R.amap.bicycle;
    var c=R.amap.car; return Math.min(m,c.limit)*c.first+Math.max(0,m-c.limit)*c.after;
  };
  R.amapRateText=function(body){
    if(body==="motorcycle") return "24p a mile, motorcycle";
    if(body==="bicycle") return "20p a mile, bicycle";
    return "55p then 25p, car or van";
  };
  /* Company car advisory fuel rate per mile. Hybrids follow petrol or diesel. pub true for public charging. */
  R.afrRate=function(fuel,cc,pub){
    var k=R.fuelKey(fuel);
    if(k==="electric") return pub?R.afr.electricPublic:R.afr.electricHome;
    var t=k==="diesel"?R.afr.diesel:(k==="lpg"?R.afr.lpg:R.afr.petrol);
    return R.band(t,+cc||1600);
  };
  /* VAT fuel scale charge for a car. period 12|3|1 months. Null if van. */
  R.scaleCharge=function(co2,period){var r=R.scale.rows,c=Math.floor((+co2||0)/5)*5,i=period==1?3:(period==3?2:1),row=r[0];
    for(var j=0;j<r.length;j++){ if(c>=r[j][0]) row=r[j]; } if(c<=120) row=r[0]; return row[i];};
  /* Clean air zone check (ULEZ, and the Class D clean air zones that charge cars) from DVLA euroStatus + fuel.
     Petrol needs Euro 4, diesel Euro 6. Without euroStatus it falls back on first-use date and sets est:true (an estimate). */
  R.caz=function(c){
    var f=String(c&&c.fuel||"").toLowerCase(), d=R.firstDate(c)||(R.yearOf(c)?R.yearOf(c)+"-06-01":"");
    var e=parseInt(String(c&&(c.euro||c.euroStatus)||"").replace(/[^0-9]/g,"").slice(0,1),10);
    var OK={ok:true,est:false,lab:"Meets ULEZ and CAZ"}, NO={ok:false,est:false,lab:"Charged in ULEZ and CAZ D"};
    function mk(o,why,est){ return {ok:o.ok,est:!!est,lab:o.lab,why:why}; }
    if(R.bodyOf(c)==="motorcycle"){
      if(e) return e>=3?mk(OK,"Euro "+e+" (bikes need Euro 3 for ULEZ)"):mk(NO,"Euro "+e+" (bikes need Euro 3 for ULEZ)");
      if(d) return d>="2007-07-01"?{ok:true,est:true,lab:"Likely meets ULEZ",why:"Bike from July 2007 (Euro 3)"}:{ok:null,est:true,lab:"May be charged in ULEZ",why:"Bikes before July 2007 may be below Euro 3"};
      return {ok:null,est:true,lab:"Clean air zones not checked",why:"No first-use date"};
    }
    if(R.isEv(f)) return mk(OK,"Electric, no exhaust emissions");
    var diesel=/diesel/.test(f), need=diesel?6:4;
    if(e) return e>=need?mk(OK,"Euro "+e+(diesel?" diesel":" petrol")):mk(NO,"Euro "+e+(diesel?" diesel":" petrol")+" (needs Euro "+need+")");
    if(!d) return {ok:null,est:true,lab:"Clean air zones not checked",why:"No first-use date"};
    if(diesel){
      if(d>="2015-09-01") return {ok:true,est:true,lab:"Likely meets ULEZ and CAZ",why:"Estimate: diesel from Sept 2015 is Euro 6"};
      if(d>="2014-01-01") return {ok:null,est:true,lab:"May be charged in ULEZ",why:"Estimate: some 2014–15 diesels are Euro 6. Check the V5C"};
      return {ok:false,est:true,lab:"Charged in ULEZ and CAZ D",why:"Estimate: diesel before Euro 6 (Sept 2015)"};
    }
    if(d>="2006-01-01") return {ok:true,est:true,lab:"Likely meets ULEZ and CAZ",why:"Estimate: petrol from 2006 is Euro 4"};
    if(d>="2001-01-01") return {ok:null,est:true,lab:"May be charged in ULEZ",why:"Estimate: many 2001–05 petrols are Euro 4. Check the V5C"};
    return {ok:false,est:true,lab:"Charged in ULEZ and CAZ D",why:"Estimate: petrol before 2001"};
  };
  if(!root.plateYear) root.plateYear=R.plateYear;
})(typeof window!=="undefined"?window:globalThis);
